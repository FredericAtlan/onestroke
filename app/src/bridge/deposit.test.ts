import { test } from "node:test";
import assert from "node:assert/strict";
import { StrKey } from "@stellar/stellar-sdk";
import { CHAINS, FORWARDER, FORWARDER_BYTES32, authorised, burnData, burnProblem, hookData, readMessage, toHex, toStellar, usdc6 } from "./depositEvm.ts";
import { newRun, receive, seedFrom, type Context } from "./depositFlow.ts";

// A wrong byte here sends a burn nowhere: every field is checked.

const account = "GA7FCFPVFF7QSN6USRPEKN2L62GIK4MMPU5326MQAOK7OWD4WYBSKMPR";

test("the forwarder constant is Circle's Stellar contract", () => {
  assert.equal(toHex(StrKey.decodeContract(FORWARDER)), FORWARDER_BYTES32);
});

test("hook data: 24 zero bytes, version 0, length, then the address", () => {
  const hook = hookData(account);
  assert.equal(hook.slice(0, 56), "0".repeat(56));
  assert.equal(hook.slice(56, 64), "00000038");
  assert.equal(Buffer.from(hook.slice(64), "hex").toString(), account);
  assert.throws(() => hookData("0x1234"));
});

test("burn call: forwarder as mint recipient and destination caller", () => {
  const data = burnData(CHAINS.arc, 5_000_000n, account, 7n);
  const words = data.slice(10).match(/.{64}/g)!;
  assert.equal(data.slice(0, 10), "0x779b432d");
  assert.equal(BigInt("0x" + words[0]), 5_000_000n);
  assert.equal(BigInt("0x" + words[1]), 27n);
  assert.equal(words[2], FORWARDER_BYTES32);
  assert.equal(words[3], CHAINS.arc.usdc.slice(2).padStart(64, "0"));
  assert.equal(words[4], FORWARDER_BYTES32);
  assert.equal(BigInt("0x" + words[5]), 7n);
  assert.equal(BigInt("0x" + words[6]), 2000n);
  assert.equal(BigInt("0x" + words[7]), 256n);
  assert.equal(BigInt("0x" + words[8]), 88n);
  assert.equal(data.slice(10 + 9 * 64, 10 + 9 * 64 + 176), hookData(account));
  assert.equal((data.length - 10) % 64, 0);
});

function message(recipient: string, mintRecipient = FORWARDER_BYTES32) {
  const word = (n: bigint, bytes = 32) => n.toString(16).padStart(bytes * 2, "0");
  const zero = "0".repeat(64);
  const header = word(1n, 4) + word(26n, 4) + word(27n, 4) + zero + zero + zero + FORWARDER_BYTES32 + word(2000n, 4) + word(2000n, 4);
  const body = word(1n, 4) + zero + mintRecipient + word(5_000_000n) + zero + word(650n) + word(650n) + zero;
  return "0x" + header + body + hookData(recipient);
}

test("an attested message is read back: amount, fee and recipient", () => {
  const burn = readMessage(message(account));
  assert.deepEqual([burn.sourceDomain, burn.destinationDomain, burn.amount, burn.fee, burn.recipient], [26, 27, 5_000_000n, 650n, account]);
  assert.equal(burnProblem(burn, account), undefined);
  assert.match(burnProblem(burn, "G" + "A".repeat(55))!, /another wallet/);
  assert.match(burnProblem(readMessage(message(account, "0".repeat(64))), account)!, /forwarder/);
  assert.throws(() => readMessage("0x00"));
});

test("6 decimals on the source chain, 7 on Stellar", () => {
  assert.equal(usdc6("5"), 5_000_000n);
  assert.equal(usdc6("0,1"), 100_000n);
  assert.equal(usdc6("1.0000001"), undefined);
  assert.equal(usdc6("abc"), undefined);
  assert.equal(toStellar(4_999_350n), 49_993_500n);
});

test("an unauthorised wallet call asks for the permission once, then retries", async () => {
  const asked: string[] = [];
  const provider = { request: async ({ method }: { method: string }) => (asked.push(method), method === "eth_requestAccounts" ? ["0xABC"] : null) };
  let calls = 0;
  const call = async () => {
    if (++calls === 1) throw Object.assign(new Error("The requested account and/or method has not been authorized by the user."), { code: 4100 });
    return "signed";
  };
  assert.equal(await authorised(provider, "0xabc", call), "signed");
  assert.deepEqual(asked, ["wallet_requestPermissions", "eth_requestAccounts"]);
});

test("a hash forgotten during the wait ends it: nothing is minted", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 404 }));
  const run = newRun("arc", 5_000_000n);
  run.burnTx = "0x" + "ab".repeat(32);
  let pauses = 0;
  const context: Context = {
    chain: {} as Context["chain"], wasm: { core: "", commerce: "" }, source: CHAINS.arc, seed: seedFrom("0x00"), run, save: () => {},
    pause: async () => {
      if (++pauses === 3) run.burnTx = undefined;
    },
  };
  assert.equal(await receive(context), false);
  assert.equal(pauses, 3);
  assert.equal(run.done.mint, undefined);
});
