// Access to Stellar testnet with @stellar/stellar-sdk only: works in Node as well as in
// a browser. The network is fixed here: testnet, never mainnet.
import {
  Asset,
  Account, Address, Contract, Keypair, Networks, Operation, TransactionBuilder, authorizeEntry,
  SorobanDataBuilder, contract, rpc, scValToNative, xdr, type Transaction,
} from "@stellar/stellar-sdk";
import type { Target } from "./types.ts";

export const RPC_URL = "https://soroban-testnet.stellar.org";
/** Public fallback RPC, used if the first one stops answering. Checked before use. */
export const FALLBACK_RPC_URL = "https://soroban-rpc.testnet.stellar.gateway.fm";
export const FRIENDBOT_URL = "https://friendbot.stellar.org";
export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const PASSPHRASE = Networks.TESTNET;
const BASE_FEE = "10000";
/** Lifetime targeted by the contracts (about 120 days): below it, the caller pays the rent. */
const CODE_TARGET = 2_073_600;
/** Network maximum (about 180 days): code extended that far costs nothing for 60 days. */
const CODE_MAX = 3_110_399;
/** A transaction cannot carry more than 429 XLM of fees: rent is paid 45 days at a time. */
const CODE_STEP = 777_600;
const NULL_SOURCE = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export const sleep = (seconds: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, seconds) * 1000));
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;

/** Refusal by the contract at simulation: no transaction. */
export class ContractError extends Error {
  code: number;
  /** Which contract refused: the same number means different things in the two. */
  contract?: Target;
  constructor(code: number, detail: string) {
    super(`contract error #${code}\n${detail.slice(0, 600)}`);
    this.code = code;
  }
}
/** Network, rate limit or Friendbot: nothing is lost, resume later. */
export class NetworkError extends Error {
  /** Transaction possibly sent: whether it was executed is unknown. */
  hash?: string;
}
/** The calling account cannot pay the fees. */
export class FeeError extends Error {}

/** Trace of a transaction sent: enough to resume without ever sending twice. */
export interface Sending { hash: string; expires: number }
export interface Journal {
  get(): Sending | undefined;
  set(record: Sending): void;
}
export interface Outcome { returnValue?: xdr.ScVal; tx: string }

export interface Deployed { id: string; spec: contract.Spec }
export interface Sent { value: any; tx: string }

/** Longest wait for one answer: beyond that, the call counts as failed and is made again. */
const REQUEST_SECONDS = 30;
/** Longest life of a transaction is two minutes: beyond this, its fate is left to a later read. */
const FOLLOW_SECONDS = 300;

const HTTP_OUTAGE = /status code 5\d\d|internal server error|bad gateway|service unavailable|aborted/i;
const TRANSIENT = /queue full|retry later|429|502|503|504|timeout|timed out|network|fetch failed|failed to fetch|load failed|ECONN|socket/i;

export class Chain {
  server: rpc.Server;
  private fallback?: string;
  /** Offset between the chain clock and the machine clock, in seconds. */
  private offset = 0;
  private queues = new Map<string, Promise<unknown>>();
  private specs = new Map<string, Promise<contract.Spec>>();
  private synced?: Promise<void>;
  /** Counters of a replay. */
  transactions = 0;
  friendbotCalls = 0;

  constructor(rpcUrl: string = RPC_URL) {
    this.server = new rpc.Server(rpcUrl);
    if (rpcUrl === RPC_URL) this.fallback = FALLBACK_RPC_URL;
  }

  /** Switches to the fallback RPC, after checking it really is testnet. */
  private async switchServer() {
    const url = this.fallback;
    if (!url) return;
    this.fallback = undefined;
    try {
      const server = new rpc.Server(url);
      if ((await server.getNetwork()).passphrase === PASSPHRASE) this.server = server;
    } catch {
      // Fallback unreachable: we stay on the first one.
    }
  }

  now() {
    return Math.floor(Date.now() / 1000 + this.offset);
  }

  /** Reads the chain clock once: the clock of the machine may be wrong by hours. */
  sync(): Promise<void> {
    this.synced ??= this.rpc(() => this.server.getLatestLedger()).then(
      (ledger: any) => {
        const closed = Number(ledger.closeTime);
        if (closed) this.offset = closed - Date.now() / 1000;
      },
      (e) => {
        this.synced = undefined;
        throw e;
      },
    );
    return this.synced;
  }

  /** Time bounds of a new transaction, two minutes on the chain clock. */
  private async bounds() {
    await this.sync();
    return { minTime: 0, maxTime: this.now() + 120 };
  }

  private async rpc<T>(call: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await within(REQUEST_SECONDS, call());
      } catch (e: any) {
        const text = `${e?.message} ${e?.response?.status}`;
        if (!TRANSIENT.test(text) && !HTTP_OUTAGE.test(text) && !(e?.response?.status >= 500)) throw e;
        if (attempt >= 10) throw new NetworkError(`the testnet RPC is not answering: ${e?.message}`);
        // A rate limit is respected; an outage makes us change server.
        if (attempt === 4 && !/429|queue full|retry later/i.test(text)) await this.switchServer();
        await sleep(Math.min(2 * attempt, 10));
      }
    }
  }

  /** An account signs only one transaction at a time (sequence number). */
  private queued<T>(source: string, task: () => Promise<T>): Promise<T> {
    const run = (this.queues.get(source) ?? Promise.resolve()).then(task);
    this.queues.set(source, run.catch(() => {}));
    return run;
  }

  /** Ledgers left before the installed code is archived (negative: already archived). */
  async codeLife(wasmHash: string) {
    const { entries, latestLedger } = await this.rpc(() => this.server.getLedgerEntries(codeKey(wasmHash)));
    const found = entries[0];
    if (!found) throw new Error(`the Stellar test network was reset: the contract code ${wasmHash.slice(0, 8)}… is no longer there and must be installed again (scripts/keep-alive.ts)`);
    return (found.liveUntilLedgerSeq ?? 0) - latestLedger;
  }

  /** True if the next call to a contract would have to pay the code rent. */
  async codeNeedsRent(wasmHashes: string[]) {
    const lives = await Promise.all(wasmHashes.map((h) => this.codeLife(h)));
    return lives.some((life) => life < CODE_TARGET);
  }

  /**
   * Pays the rent of the contract code in advance, so that no replay account has to
   * do it. Any account can pay it. Returns the test XLM offered at most.
   */
  async keepCode(source: Keypair, wasmHashes: string[]) {
    let spent = 0;
    for (const wasmHash of wasmHashes) {
      const life = await this.codeLife(wasmHash);
      if (life >= CODE_TARGET) continue;
      const key = codeKey(wasmHash);
      if (life < 0) spent += await this.footprint(source, Operation.restoreFootprint({}), new SorobanDataBuilder().setReadWrite([key]));
      for (let to = Math.max(life, 0) + CODE_STEP; ; to += CODE_STEP) {
        const extendTo = Math.min(to, CODE_MAX);
        spent += await this.footprint(source, Operation.extendFootprintTtl({ extendTo }), new SorobanDataBuilder().setReadOnly([key]));
        if (extendTo === CODE_MAX) break;
      }
    }
    return spent;
  }

  private footprint(source: Keypair, operation: xdr.Operation, data: SorobanDataBuilder): Promise<number> {
    return this.queued(source.publicKey(), async () => {
      const account = await this.rpc(() => this.server.getAccount(source.publicKey()));
      const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE, timebounds: await this.bounds() })
        .addOperation(operation)
        .setSorobanData(data.build())
        .build();
      const ready = rpc.assembleTransaction(tx, await this.simulate(tx)).build() as Transaction;
      ready.sign(source);
      const done = await this.submit(ready);
      if (done.status !== "SUCCESS") throw new Error(`rent: transaction ${done.status}: ${done.detail} ${done.hash}`);
      return Number(ready.fee) / 1e7;
    });
  }

  /** Close time of the ledger of a transaction, that is, the time seen by the contract. */
  async timeOf(hash: string) {
    const result = await this.rpc(() => this.server.getTransaction(hash));
    if (result.status === "NOT_FOUND") throw new NetworkError(`transaction ${hash} cannot be read back`);
    return Number(result.createdAt);
  }

  /** Interface of a contract, read from the code installed on the network. */
  spec(wasmHash: string) {
    let spec = this.specs.get(wasmHash);
    if (!spec) {
      spec = this.rpc(() => this.server.getContractWasmByHash(wasmHash, "hex")).then((w) => contract.Spec.fromWasm(w as any));
      this.specs.set(wasmHash, spec);
      // A failed read is not kept: the next call reads again.
      spec.catch(() => this.specs.delete(wasmHash));
    }
    return spec;
  }

  async fund(address: string) {
    for (let attempt = 1; ; attempt++) {
      this.friendbotCalls++;
      const r = await fetch(`${FRIENDBOT_URL}/?addr=${address}`, { signal: AbortSignal.timeout(REQUEST_SECONDS * 1000) }).catch(() => undefined);
      if (r?.ok) return;
      // An earlier request whose answer was lost: Friendbot then refuses an account that exists.
      if ((attempt > 1 || r?.status === 400) && (await this.exists(address).catch(() => false))) return;
      if (attempt >= 8) {
        throw new NetworkError(`Friendbot refused to create the test XLM (${r?.status ?? "network error"}). Wait a minute and replay: the run resumes where it stopped.`);
      }
      await sleep(Math.min(5 * attempt, 30));
    }
  }

  async exists(address: string) {
    try {
      await this.rpc(() => this.server.getAccount(address));
      return true;
    } catch (e: any) {
      if (/not found/i.test(String(e?.message))) return false;
      throw e;
    }
  }

  /** False if the contract is not on the network (any more). */
  async contractExists(id: string) {
    const { entries } = await this.rpc(() => this.server.getLedgerEntries(new Contract(id).getFootprint()));
    return entries.length > 0;
  }

  /** EURT held by a wallet (account with a trustline). */
  async walletBalance(address: string, asset: Asset): Promise<bigint> {
    const key = xdr.LedgerKey.trustline(
      new xdr.LedgerKeyTrustLine({ accountId: Keypair.fromPublicKey(address).xdrAccountId(), asset: asset.toTrustLineXdrObject() }),
    );
    const { entries } = await this.rpc(() => this.server.getLedgerEntries(key));
    const data = entries[0]?.val as any;
    return data ? BigInt(data.value.balance) : 0n;
  }

  /** EURT held by a contract. */
  async contractBalance(address: string, asset: Asset): Promise<bigint> {
    const found = await this.rpc(() => this.server.getSACBalance(address, asset, PASSPHRASE));
    return BigInt(found.balanceEntry?.amount ?? 0);
  }

  /**
   * What became of a transaction already sent: its result if it succeeded, nothing if it
   * failed or can no longer go through (it can then safely be redone).
   */
  async settled(record: Sending | undefined): Promise<Outcome | undefined> {
    if (!record) return;
    const started = Date.now();
    for (;;) {
      const result = await this.rpc(() => this.server.getTransaction(record.hash));
      if (result.status === "SUCCESS") return { returnValue: (result as any).returnValue, tx: record.hash };
      if (result.status === "FAILED") return;
      // The server only remembers a few days: an older send may have gone through.
      if (Number((result as any).oldestLedgerCloseTime) > record.expires) {
        throw new Error(`transaction ${record.hash} is too old to be read back: it is not known whether it went through, start over with a new run`);
      }
      if (this.pastDeadline(result, record.expires)) return;
      if (Date.now() - started > FOLLOW_SECONDS * 1000) throw unknownFate(record.hash);
      await sleep(3);
    }
  }

  /** True once a ledger has closed after the time bound: the transaction can no longer go through. */
  private pastDeadline(response: unknown, expires: number) {
    const closed = Number((response as any)?.latestLedgerCloseTime);
    return closed ? closed > expires + 5 : this.now() > expires + 15;
  }

  private trace(tx: Transaction, journal?: Journal) {
    const hex = txHash(tx);
    journal?.set({ hash: hex, expires: Number(tx.timeBounds!.maxTime) });
  }

  private async build(source: string, operation: xdr.Operation, account?: Account) {
    const from = account ?? (await this.rpc(() => this.server.getAccount(source)));
    return new TransactionBuilder(from, { fee: BASE_FEE, networkPassphrase: PASSPHRASE, timebounds: await this.bounds() })
      .addOperation(operation)
      .build();
  }

  private async simulate(tx: Transaction) {
    let sim = await this.rpc(() => this.server.simulateTransaction(tx));
    // A loaded server sometimes answers with a transient error instead of a result.
    for (let attempt = 1; attempt < 6 && rpc.Api.isSimulationError(sim) && TRANSIENT.test(sim.error); attempt++) {
      await sleep(2 * attempt);
      sim = await this.rpc(() => this.server.simulateTransaction(tx));
    }
    if (rpc.Api.isSimulationError(sim)) {
      const code = sim.error.match(/Error\(Contract, #(\d+)\)/);
      if (code) throw new ContractError(Number(code[1]), sim.error);
      throw new Error(`simulation failed: ${sim.error.slice(0, 900)}`);
    }
    return sim;
  }

  /** Read: simulated, never sent. */
  async view(target: Deployed, fn: string, args: object = {}): Promise<any> {
    const op = new Contract(target.id).call(fn, ...target.spec.funcArgsToScVals(fn, args));
    const sim = await this.simulate(await this.build(NULL_SOURCE, op, new Account(NULL_SOURCE, "0")));
    return target.spec.funcResToNative(fn, sim.result!.retval);
  }

  private async submit(tx: Transaction) {
    try {
      return await this.follow(tx);
    } catch (e) {
      if (e instanceof NetworkError) e.hash = txHash(tx);
      throw e;
    }
  }

  private async follow(tx: Transaction) {
    const expires = Number(tx.timeBounds!.maxTime);
    const hex = txHash(tx);
    const started = Date.now();
    // The same signed transaction, resent while the server is too busy to take it.
    let sent = await this.rpc(() => this.server.sendTransaction(tx));
    for (let attempt = 1; sent.status === "TRY_AGAIN_LATER" && !this.pastDeadline(sent, expires); attempt++) {
      if (Date.now() - started > FOLLOW_SECONDS * 1000) throw unknownFate(hex);
      await sleep(Math.min(2 * attempt, 6));
      sent = await this.rpc(() => this.server.sendTransaction(tx));
    }
    if (sent.status === "TRY_AGAIN_LATER") return { status: "EXPIRED" as const, detail: "never accepted", hash: hex };
    // A rejection can answer a repeated send: the first one, whose answer was lost, took the
    // sequence number. The hash is read before concluding that nothing happened.
    if (sent.status === "ERROR" && !(await this.known(hex))) {
      const detail = JSON.stringify(sent.errorResult, (_, v) => (typeof v === "bigint" ? String(v) : v));
      if (/insufficient.?balance/i.test(detail)) throw new FeeError("insufficient balance to pay the fee");
      return { status: "ERROR" as const, detail, hash: hex };
    }
    this.transactions++;
    // The same hash is polled until the transaction can no longer go through.
    for (;;) {
      await sleep(1.5);
      const result = await this.rpc(() => this.server.getTransaction(hex));
      if (result.status === "NOT_FOUND") {
        if (this.pastDeadline(result, expires)) return { status: "EXPIRED" as const, detail: "expired", hash: hex };
        if (Date.now() - started > FOLLOW_SECONDS * 1000) throw unknownFate(hex);
        continue;
      }
      if (result.createdAt) this.offset = Number(result.createdAt) - Date.now() / 1000;
      return {
        status: result.status === "SUCCESS" ? ("SUCCESS" as const) : ("FAILED" as const),
        detail: result.status,
        hash: hex,
        returnValue: (result as any).returnValue as xdr.ScVal | undefined,
        authError: authFailure((result as any).diagnosticEventsXdr),
      };
    }
  }

  /** True if the network has executed this transaction. */
  private async known(hash: string) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      if ((await this.rpc(() => this.server.getTransaction(hash))).status !== "NOT_FOUND") return true;
      await sleep(2);
    }
    return false;
  }

  /**
   * Sends an operation. `signers`: the accounts whose authorisation the contract may require
   * besides the source. A failure at execution (stale estimate) applies nothing: we redo it.
   */
  send(source: Keypair, operation: () => xdr.Operation, signers: Keypair[] = [], journal?: Journal): Promise<Outcome> {
    return this.queued(source.publicKey(), async () => {
      const already = await this.settled(journal?.get());
      if (already) return already;
      for (let attempt = 1; ; attempt++) {
        let tx = await this.build(source.publicKey(), operation());
        if (tx.operations[0]!.type === "invokeHostFunction") {
          let sim = await this.simulate(tx);
          const required = sim.result?.auth ?? [];
          if (signers.length && required.length) {
            const signed = await this.authorize(required, signers);
            if (signed.changed) {
              const op = tx.operations[0] as any;
              tx = await this.build(source.publicKey(), Operation.invokeHostFunction({ func: op.func, auth: signed.entries }));
              // Second simulation: it counts the cost of verifying the signatures.
              sim = await this.simulate(tx);
            }
          }
          tx = rpc.assembleTransaction(tx, sim).build();
        }
        tx.sign(source);
        this.trace(tx, journal);
        const done = await this.submit(tx);
        if (done.status === "SUCCESS") return { returnValue: done.returnValue, tx: done.hash };
        if (attempt >= 4) throw new Error(`transaction ${done.status}: ${done.detail} ${done.hash}`);
        await sleep(3 * attempt);
      }
    });
  }

  /** Signs the authorisations requested from accounts other than the source. */
  private async authorize(required: xdr.SorobanAuthorizationEntry[], signers: Keypair[]) {
    const { sequence } = await this.rpc(() => this.server.getLatestLedger());
    let changed = false;
    const entries = [];
    for (const entry of required) {
      const address = authAddress(entry);
      const signer = address && signers.find((s) => s.publicKey() === address);
      if (signer) {
        entries.push(await authorizeEntry(entry, signer, sequence + 200, PASSPHRASE));
        changed = true;
      } else entries.push(entry);
    }
    return { entries, changed };
  }

  /** Value returned by a call, in JavaScript form. */
  decode(target: Deployed, fn: string, { returnValue, tx }: Outcome): Sent {
    return { value: returnValue ? target.spec.funcResToNative(fn, returnValue) : undefined, tx };
  }

  async invoke(source: Keypair, target: Deployed, fn: string, args: object, signers: Keypair[] = [], journal?: Journal): Promise<Sent> {
    const call = () => new Contract(target.id).call(fn, ...target.spec.funcArgsToScVals(fn, args));
    return this.decode(target, fn, await this.send(source, call, signers, journal));
  }

  /**
   * Actually sends the call with the source signature only, without the one the contract
   * requires. Returns the hash of the failed transaction; throws if the call goes through, or
   * if it fails for another reason. `missing`: the account whose signature must be missing.
   */
  invokeAlone(source: Keypair, target: Deployed, fn: string, args: object, journal?: Journal, missing?: string): Promise<string> {
    return this.queued(source.publicKey(), async () => {
      const call = new Contract(target.id).call(fn, ...target.spec.funcArgsToScVals(fn, args));
      const tx = await this.build(source.publicKey(), call);
      const sim = await this.simulate(tx);
      const required = (sim.result?.auth ?? []).map(authAddress).filter((a) => a && a !== source.publicKey());
      if (!required.length) throw new Error(`${fn}: no other signature is required`);
      if (missing && !required.includes(missing)) throw new Error(`${fn}: the signature expected to be missing is not required`);
      const ready = rpc.assembleTransaction(tx, sim).build();
      ready.sign(source);
      this.trace(ready as Transaction, journal);
      const done = await this.submit(ready);
      if (done.status === "SUCCESS") throw new Error(`${fn} should have been refused without the required signature`);
      if (done.status !== "FAILED") throw new Error(`${fn}: ${done.status} ${done.detail}`);
      if (done.authError === false) throw new Error(`${fn} failed for another reason than the missing signature: ${done.hash}`);
      return done.hash;
    });
  }

  /** Several classic operations in one transaction. */
  sendMany(source: Keypair, operations: xdr.Operation[], signers: Keypair[], journal?: Journal) {
    return this.queued(source.publicKey(), async () => {
      if (await this.settled(journal?.get())) return;
      const account = await this.rpc(() => this.server.getAccount(source.publicKey()));
      const builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE, timebounds: await this.bounds() });
      for (const operation of operations) builder.addOperation(operation);
      const tx = builder.build();
      tx.sign(source, ...signers);
      this.trace(tx, journal);
      const done = await this.submit(tx);
      if (done.status !== "SUCCESS") throw new Error(`transaction ${done.status}: ${done.detail} ${done.hash}`);
    });
  }

  async deployed(source: Keypair, operation: xdr.Operation, journal?: Journal) {
    const { returnValue, tx } = await this.send(source, () => operation, [], journal);
    return { id: scValToNative(returnValue!) as string, tx };
  }
}

function unknownFate(hash: string) {
  const error = new NetworkError("the testnet does not say yet what became of a transaction: try again in a moment");
  error.hash = hash;
  return error;
}

function within<T>(seconds: number, promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout after ${seconds} s`)), seconds * 1000);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

const codeKey = (wasmHash: string) =>
  xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: Uint8Array.from(wasmHash.match(/../g)!, (h) => parseInt(h, 16)) as any }));

/** Did the transaction fail on a signature? Nothing if the server does not give the detail. */
export function authFailure(events: any[] | undefined): boolean | undefined {
  if (!events?.length) return undefined;
  return events.some((e) => /"auth":/.test(JSON.stringify(e.toJSON ? e.toJSON() : e, (_, v) => (typeof v === "bigint" ? String(v) : v))));
}

function txHash(tx: Transaction) {
  return Array.from(tx.hash(), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Address whose signature an authorisation requires; nothing if it is the source. */
function authAddress(entry: any): string | undefined {
  const credentials = entry.toXdrObject ? entry.credentials : entry.credentials();
  const inner = credentials?.address ?? credentials?.addressV2 ?? credentials?.value;
  const address = typeof inner === "function" ? inner.call(credentials) : inner;
  const raw = typeof address?.address === "function" ? address.address() : address?.address;
  return raw ? Address.fromScAddress(raw).toString() : undefined;
}
