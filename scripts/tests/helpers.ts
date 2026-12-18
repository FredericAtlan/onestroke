// Simulated transport and virtual clock shared by the engine tests: no network is used.
import { mock } from "node:test";
import { Account, Keypair } from "@stellar/stellar-sdk";
import { Chain, PASSPHRASE } from "../lib/chain.ts";

export { PASSPHRASE };

/** Runs a promise while time is advanced by hand: two minutes of waiting cost milliseconds. */
export async function drive<T>(promise: Promise<T>, stepMs = 500): Promise<T> {
  let done = false;
  const settled = promise.finally(() => (done = true));
  settled.catch(() => {});
  for (let i = 0; !done; i++) {
    for (let j = 0; j < 5; j++) await new Promise((r) => setImmediate(r));
    if (done) break;
    if (i > 100_000) throw new Error("never settled");
    mock.timers.tick(stepMs);
  }
  return settled;
}

export const clock = (at = 1_800_000_000_000) => mock.timers.enable({ apis: ["setTimeout", "Date"], now: at });

export const hex = (tx: any) => Buffer.from(tx.hash()).toString("hex");

/**
 * A minimal testnet: accounts with sequence numbers, a ledger of executed transactions,
 * time bounds judged on its own clock (`skew`: how far the machine clock is from it).
 */
export function fakeRpc(options: { skew?: number } = {}) {
  const skew = options.skew ?? 0;
  const chainNow = () => Math.floor(Date.now() / 1000) - skew;
  const sequences = new Map<string, bigint>();
  const ledger = new Map<string, any>();
  const calls = { send: [] as string[], get: 0, latest: 0 };
  const server = {
    sequences,
    ledger,
    calls,
    chainNow,
    /** Replaced by a test to misbehave; `apply` is the honest behaviour. */
    onSend: undefined as undefined | ((tx: any, apply: () => any) => Promise<any>),
    onGet: undefined as undefined | ((hash: string, honest: () => any) => Promise<any>),
    async getLatestLedger() {
      calls.latest++;
      return { sequence: 1000, closeTime: String(chainNow()) };
    },
    async getAccount(address: string) {
      return new Account(address, String(sequences.get(address) ?? 0n));
    },
    apply(tx: any) {
      const hash = hex(tx);
      if (ledger.has(hash)) return { status: "ERROR", errorResult: "txBadSeq" };
      if (BigInt(tx.sequence) !== (sequences.get(tx.source) ?? 0n) + 1n) return { status: "ERROR", errorResult: "txBadSeq" };
      if (Number(tx.timeBounds.maxTime) < chainNow()) return { status: "ERROR", errorResult: "txTooLate" };
      sequences.set(tx.source, BigInt(tx.sequence));
      ledger.set(hash, { status: "SUCCESS", createdAt: chainNow() });
      return { status: "PENDING" };
    },
    async sendTransaction(tx: any) {
      calls.send.push(hex(tx));
      const apply = () => ({ latestLedgerCloseTime: chainNow(), ...server.apply(tx) });
      return server.onSend ? server.onSend(tx, apply) : apply();
    },
    async getTransaction(hash: string) {
      calls.get++;
      const honest = () => ({
        latestLedgerCloseTime: chainNow(), oldestLedgerCloseTime: chainNow() - 600_000,
        ...(ledger.get(hash) ?? { status: "NOT_FOUND" }),
      });
      return server.onGet ? server.onGet(hash, honest) : honest();
    },
  };
  return server;
}

export function fakeChain(server = fakeRpc()) {
  const chain = new Chain("https://rpc.invalid");
  chain.server = server as any;
  return { chain, server, source: Keypair.random() };
}

export const httpError = (status: number) => Object.assign(new Error(`Request failed with status code ${status}`), { response: { status } });
