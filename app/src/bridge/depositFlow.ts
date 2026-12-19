// The Stellar side of "Deposit from another chain": USDC burned on an EVM testnet is minted to a
// guest account and finances a real work order on a private OneStroke circle whose settlement token
// is Circle's testnet USDC. Same contract code as the rest of the app, a separate deployment.
// No React and no storage here: the caller saves the run, so a closed page resumes where it stopped.
import { Address, Asset, Contract, Keypair, Operation, hash, xdr, type contract } from "@stellar/stellar-sdk";
import { Chain, PASSPHRASE, type Deployed, type Journal, type Sending } from "../../../scripts/lib/chain.ts";
import { FORWARDER, attestation, burnProblem, fromHex, readMessage, toStellar, type SourceChain } from "./depositEvm.ts";

/** Circle's USDC on Stellar testnet. */
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const usdcAsset = () => new Asset("USDC", USDC_ISSUER);

/** What the visitor's wallet signs, once. It only derives guest accounts on the test network. */
export const signInText = (evm: string) =>
  `OneStroke deposit, Stellar TESTNET only.\n\nThis signature creates your guest account on the Stellar test network. It is not a transaction, moves nothing and costs nothing.\n\nWallet: ${evm.toLowerCase()}`;

const bytesOf = (text: string) => new TextEncoder().encode(text);
const sha = (data: Uint8Array) => Uint8Array.from(hash(data as any));

/** 32 bytes, as hex: the same wallet gives the same guest accounts on any device. */
export const seedFrom = (signature: string) => Array.from(sha(fromHex(signature)), (b) => b.toString(16).padStart(2, "0")).join("");

export const ROLES = ["manager", "owner", "artisan", "foreman", "merchant", "haulier"] as const;
export type RoleKey = (typeof ROLES)[number];

export const guests = (seed: string) =>
  Object.fromEntries(ROLES.map((role) => [role, Keypair.fromRawEd25519Seed(sha(bytesOf(`${seed}:${role}`)) as any)])) as Record<RoleKey, Keypair>;

/** Everything needed to resume, public except nothing: the seed is kept apart by the caller. */
export interface Run {
  chain: SourceChain["key"];
  /** 6 decimals, as burned. */
  amount: string;
  /** The wallet was asked to burn: a transaction may exist even if its hash was never received. */
  asked?: boolean;
  burnTx?: string;
  /** 7 decimals, as minted (the fee taken off). */
  minted?: string;
  approved?: boolean;
  /** Steps gone through: their transaction and what they returned. */
  done: Record<string, { tx?: string; value?: string }>;
  journal: Record<string, Sending>;
}

export const newRun = (chain: SourceChain["key"], amount: bigint): Run => ({ chain, amount: amount.toString(), done: {}, journal: {} });

export type StepKey =
  | "account" | "burn" | "attest" | "mint" | "core" | "commerce" | "link" | "members"
  | "order" | "sign" | "debt1" | "debt2" | "declare" | "validate" | "round" | "withdraw";

export const STEPS: { key: StepKey; title: string; on: "evm" | "circle" | "stellar" }[] = [
  { key: "account", title: "Your guest account on Stellar", on: "stellar" },
  { key: "burn", title: "USDC burned by your wallet", on: "evm" },
  { key: "attest", title: "Circle attests the burn", on: "circle" },
  { key: "mint", title: "USDC minted on Stellar", on: "stellar" },
  { key: "core", title: "A private OneStroke circle in USDC", on: "stellar" },
  { key: "commerce", title: "Its worksite contract", on: "stellar" },
  { key: "link", title: "The two contracts linked", on: "stellar" },
  { key: "members", title: "Owner, builder, merchant and haulier join", on: "stellar" },
  { key: "order", title: "The builder proposes the job", on: "stellar" },
  { key: "sign", title: "The owner signs: your USDC is set aside", on: "stellar" },
  { key: "debt1", title: "The builder owes the timber merchant", on: "stellar" },
  { key: "debt2", title: "The merchant owes the haulier", on: "stellar" },
  { key: "declare", title: "The builder declares the work done", on: "stellar" },
  { key: "validate", title: "The site foreman approves: the builder is credited", on: "stellar" },
  { key: "round", title: "One stroke settles both invoices", on: "stellar" },
  { key: "withdraw", title: "The haulier takes the USDC out", on: "stellar" },
];

export interface Context {
  chain: Chain;
  wasm: { core: string; commerce: string };
  source: SourceChain;
  seed: string;
  run: Run;
  save: () => void;
  onStep?: (key: StepKey) => void;
  pause?: (ms: number) => Promise<void>;
}

const journal = (c: Context, key: string): Journal => ({
  get: () => c.run.journal[key],
  set: (record) => {
    c.run.journal[key] = record;
    c.save();
  },
});

/** Runs a step once: skipped if it already succeeded, never sent twice if it was in flight. */
async function once(c: Context, key: StepKey, id: string, send: (j: Journal) => Promise<{ tx?: string; value?: unknown } | void>) {
  if (c.run.done[id]) return c.run.done[id]!;
  c.onStep?.(key);
  try {
    const sent = (await send(journal(c, id))) || {};
    const value = (sent as { value?: unknown }).value;
    c.run.done[id] = { tx: sent.tx, value: value === undefined || value === null ? undefined : String(value) };
    c.save();
    return c.run.done[id]!;
  } catch (e: any) {
    // Sent days ago and forgotten by the server: the next try reads the state again.
    if (/too old to be read back/.test(e?.message)) {
      delete c.run.journal[id];
      c.save();
    }
    throw e;
  }
}

/** Creates the guest accounts and their USDC trustlines. Done before the burn: the mint needs them. */
export async function prepare(c: Context) {
  const keys = guests(c.seed);
  const { chain } = c;
  await once(c, "account", "account", async (j) => {
    await chain.sync();
    if (await chain.exists(keys.owner.publicKey())) return;
    if (!(await chain.exists(keys.manager.publicKey()))) await chain.fund(keys.manager.publicKey());
    const asset = usdcAsset();
    const others = ROLES.filter((r) => r !== "manager");
    const operations = [
      ...others.map((r) => Operation.createAccount({ destination: keys[r].publicKey(), startingBalance: "100" })),
      ...[keys.owner, keys.haulier].map((k) => Operation.changeTrust({ asset, source: k.publicKey() })),
    ];
    // Only the two accounts that open a trustline have to sign besides the manager.
    await chain.sendMany(keys.manager, operations, [keys.owner, keys.haulier], j);
    return { tx: j.get()?.hash };
  });
}

/**
 * Waits for Circle, then submits the mint. Anyone may submit it: it can only pay the guest owner.
 * False if the visitor forgot the hash during the wait.
 */
export async function receive(c: Context): Promise<boolean> {
  const { chain, run, source } = c;
  const keys = guests(c.seed);
  const account = keys.owner.publicKey();
  if (run.done.mint) return true;
  if (!run.burnTx) throw new Error("no burn transaction to resume");
  c.onStep?.("attest");
  const pause = c.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let found = await attestation(source, run.burnTx);
  // A standard transfer from Base takes a quarter of an hour: the page may be closed meanwhile.
  for (let i = 0; !found && run.burnTx && i < 600; i++) {
    await pause(2_000);
    if (run.burnTx) found = await attestation(source, run.burnTx).catch(() => undefined);
  }
  if (!run.burnTx) return false;
  if (!found) throw new Error("Circle has not attested the burn yet. Nothing is lost: come back later and resume");
  const burn = readMessage(found.message);
  const problem = burn.sourceDomain !== source.domain ? "this burn comes from another chain: pick it above" : burnProblem(burn, account);
  if (problem) throw new Error(problem);
  run.done.attest = {};
  run.amount = burn.amount.toString();
  run.minted = toStellar(burn.amount - burn.fee).toString();
  c.save();
  await once(c, "mint", "mint", async (j) => {
    const args = [found.message, found.attestation].map((h) => xdr.ScVal.scvBytes(fromHex(h) as any));
    try {
      const sent = await chain.send(keys.manager, () => new Contract(FORWARDER).call("mint_and_forward", ...args), [], j);
      return { tx: sent.tx };
    } catch (e) {
      // Already delivered (another tab, or anyone else): the money is in the account.
      if ((await chain.walletBalance(account, usdcAsset())) >= BigInt(run.minted!)) return;
      throw new Error(`the mint did not go through. If this burn was already used by a project of yours, start a new deposit; otherwise it stays claimable, try again. ${(e as Error).message.slice(0, 200)}`);
    }
  });
  return true;
}

const reference = (n: number) => sha(bytesOf(`onestroke deposit ${n}`));
const CONVENTION = sha(bytesOf("onestroke convention"));
const unit = 10_000_000n;

interface Circle { core: Deployed; commerce: Deployed }

async function deploy(c: Context, key: StepKey, wasmHash: string, spec: contract.Spec, args: object) {
  const keys = guests(c.seed);
  const done = await once(c, key, key, async (j) => {
    const sent = await c.chain.deployed(keys.manager, Operation.createCustomContract({
      address: new Address(keys.manager.publicKey()),
      wasmHash: fromHex(wasmHash) as any,
      constructorArgs: spec.funcArgsToScVals("__constructor", args),
    }), j);
    return { tx: sent.tx, value: sent.id };
  });
  return { id: done.value!, spec };
}

/** From the minted USDC to the work done: stops before the foreman, whose role the visitor plays. */
export async function build(c: Context): Promise<Circle> {
  const { chain, run, wasm } = c;
  const keys = guests(c.seed);
  const at = (role: RoleKey) => keys[role].publicKey();
  const amount = BigInt(run.minted!);
  await chain.sync();
  if (!run.done.sign && (await chain.walletBalance(at("owner"), usdcAsset())) < amount) {
    throw new Error("this deposit has already been used by an earlier project of yours: start a new one");
  }
  if (!run.done.core && (await chain.codeNeedsRent([wasm.core, wasm.commerce]))) await chain.keepCode(keys.manager, [wasm.core, wasm.commerce]);
  const [coreSpec, commerceSpec] = await Promise.all([chain.spec(wasm.core), chain.spec(wasm.commerce)]);
  const config = {
    token: usdcAsset().contractId(PASSPHRASE), convention: CONVENTION, window: 30n, min_gap: 1n, max_members: 16, max_lines: 8, quota: 8,
    ttl_rounds: 12, score_base: 4, age_cap: 12, min_amount: unit / 10n, max_amount: 100_000n * unit, grace: 40n, guarantee_cap: 5_000n * unit,
  };
  const core = await deploy(c, "core", wasm.core, coreSpec, { admin: at("manager"), config });
  const commerce = await deploy(c, "commerce", wasm.commerce, commerceSpec, { core: core.id });

  const call = (key: StepKey, id: string, by: RoleKey, target: Deployed, fn: string, args: () => object | Promise<object>) =>
    once(c, key, id, async (j) => {
      const sent = await chain.invoke(keys[by], target, fn, await args(), [], j);
      return { tx: sent.tx, value: fn === "propose_order" ? sent.value : undefined };
    });

  await call("link", "link", "manager", core, "set_commerce", () => ({ commerce: commerce.id }));
  const members: RoleKey[] = ["owner", "artisan", "merchant", "haulier"];
  for (const m of members) await call("members", `invite:${m}`, "manager", core, "invite", () => ({ member: at(m) }));
  for (const m of members) await call("members", `join:${m}`, m, core, "join", () => ({ member: at(m), convention: CONVENTION }));

  // The terms carry dates: kept with the run, so that the owner signs what the builder proposed.
  const terms = () => {
    run.done.terms ??= { value: String(chain.now() + 30 * 86_400) };
    c.save();
    const deliver = BigInt(run.done.terms.value!);
    return {
      seller: at("artisan"), buyer: at("owner"), foreman: at("foreman"), amount, bond: 0n, advance: 0n, secured: true, shares: [],
      offer_until: deliver - 5n, deliver_until: deliver, end_limit: deliver, contest_delay: 0n, block_delay: BigInt(7 * 86_400),
      payment_delay: 0n, late_period: 60n, late_bps: 0, late_cap_bps: 0, retention_bps: 0, retention_delay: 0n, reference: reference(1),
    };
  };
  const order = await call("order", "order", "artisan", commerce, "propose_order", () => ({ terms: terms() }));
  const id = () => BigInt(order.value!);
  await call("sign", "sign", "owner", commerce, "sign_order", async () => ({ id: id(), terms_hash: await chain.view(commerce, "terms_hash", { terms: terms() }) }));
  await call("debt1", "debt1", "artisan", core, "register_debt", () => ({ debtor: at("artisan"), creditor: at("merchant"), amount, reference: reference(2) }));
  await call("debt2", "debt2", "merchant", core, "register_debt", () => ({ debtor: at("merchant"), creditor: at("haulier"), amount, reference: reference(3) }));
  await call("declare", "declare", "artisan", commerce, "declare_delivery", () => ({ id: id(), proof: reference(4) }));
  return { core, commerce };
}

/** The foreman approves; the two invoices settle in one transaction; the haulier cashes out. */
export async function settle(c: Context) {
  const { chain, run } = c;
  const keys = guests(c.seed);
  const amount = BigInt(run.minted!);
  const { core, commerce } = await build(c);
  const call = (key: StepKey, by: RoleKey, target: Deployed, fn: string, args: object) =>
    once(c, key, key, async (j) => ({ tx: (await chain.invoke(keys[by], target, fn, args, [], j)).tx }));
  await call("validate", "foreman", commerce, "validate", { id: BigInt(run.done.order!.value!), amount });
  await call("round", "manager", core, "close_round", { caller: keys.manager.publicKey() });
  if (!run.done.withdraw) {
    const debts: unknown[] = await chain.view(core, "debts");
    if (debts.length) throw new Error(`${debts.length} invoice(s) are still open after the round`);
  }
  await call("withdraw", "haulier", core, "withdraw", { member: keys.haulier.publicKey(), amount });
}
