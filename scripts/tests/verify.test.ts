// verify() against damaged or falsified reports. The chain is simulated from a published
// report: each cited transaction is rebuilt with the same contract, function and sender.
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Account, Contract, Keypair, TransactionBuilder, hash, rpc } from "@stellar/stellar-sdk";
import { verify } from "../lib/verify.ts";
import type { Report } from "../lib/session.ts";
import { PASSPHRASE, hex } from "./helpers.ts";

const published = JSON.parse(readFileSync(new URL("../../deployments/scenarios.json", import.meta.url), "utf8"));
const code = Buffer.from("the code");
const wasm = { core: Buffer.from(hash(code)).toString("hex"), commerce: Buffer.from(hash(code)).toString("hex") };
const chain = new Map<string, any>();

/** A report of F1 whose transactions exist on the simulated chain. */
function honest(): Report {
  const report: Report = structuredClone(published.scenarios.find((r: Report) => r.id === "F1"));
  let sequence = 0;
  for (const r of report.results) {
    if (!r.tx) continue;
    // Only the public address matters to the reader.
    const source = new Account(report.accounts[r.role!]!, String(sequence++));
    const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: PASSPHRASE })
      .addOperation(new Contract(report.contracts[r.contract!]!).call(r.fn!)).setTimeout(0).build();
    r.tx = hex(tx);
    chain.set(r.tx!, { status: "SUCCESS", envelopeXdr: tx.toEnvelope() });
  }
  return report;
}
const bad = async (report: any) => (await verify(report, "https://rpc.invalid", wasm)).filter((v) => v.verdict !== "verified");
const mismatch = async (report: any) => assert.ok((await bad(report)).some((v) => v.verdict === "mismatch"), "not detected");

describe("verify", () => {
  beforeEach(() => {
    mock.method(rpc.Server.prototype, "getTransaction", async (tx: string) => chain.get(tx) ?? { status: "NOT_FOUND" });
    mock.method(rpc.Server.prototype, "getContractWasmByContractId", async () => code);
    mock.method(globalThis, "fetch", async () => new Response("", { status: 404 }));
  });
  afterEach(() => mock.restoreAll());

  test("an honest report is verified", async () => assert.deepEqual(await bad(honest()), []));

  test("a damaged report is said damaged, not crashed on", async () => {
    for (const damage of [undefined, null, {}, { ...honest(), results: undefined }, { ...honest(), results: [null] }, { ...honest(), contracts: null }]) {
      await mismatch(damage);
    }
  });

  test("no call at all, or steps cut off the end", async () => {
    await mismatch({ ...honest(), results: [] });
    await mismatch({ ...honest(), id: "UNKNOWN", results: [] });
    const cut = honest();
    cut.results = cut.results.filter((r) => r.kind !== "checked").slice(0, -1);
    await mismatch(cut);
  });

  test("a call hidden behind a check entry counts as missing", async () => {
    const report = honest();
    report.results[0]!.kind = "checked";
    await mismatch(report);
  });

  test("a done call without transaction, or with something else than a hash", async () => {
    for (const tx of [undefined, "../../accounts", "A".repeat(64)]) {
      const report = honest();
      report.results[0]!.tx = tx;
      await mismatch(report);
    }
  });

  test("another function, sender, contract, step or a reused transaction", async () => {
    const edits: ((r: Report) => void)[] = [
      (r) => (r.results[0]!.fn = "execute"),
      (r) => (r.accounts[r.results[0]!.role!] = Keypair.random().publicKey()),
      (r) => (r.contracts[r.results[0]!.contract!] = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM"),
      (r) => (r.results[1]!.tx = r.results[0]!.tx),
      (r) => (r.results[0]!.contract = "token" as any),
      (r) => (r.results[0]!.kind = "refused"),
    ];
    for (const edit of edits) {
      const report = honest();
      edit(report);
      await mismatch(report);
    }
  });

  test("another code behind the contract", async () => {
    const report = honest();
    const out = await verify(report, "https://rpc.invalid", { core: "0".repeat(64), commerce: wasm.commerce });
    assert.ok(out.every((v) => v.verdict === "mismatch"));
  });

  test("testnet reset: unverifiable, never verified", async () => {
    mock.method(rpc.Server.prototype, "getContractWasmByContractId", async () => {
      throw new Error("not found");
    });
    assert.ok((await verify(honest(), "https://rpc.invalid", wasm)).every((v) => v.verdict === "unverifiable"));
  });
});
