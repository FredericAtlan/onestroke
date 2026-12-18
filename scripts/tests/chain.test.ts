import { afterEach, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { Keypair, Operation } from "@stellar/stellar-sdk";
import { Chain, NetworkError, type Sending } from "../lib/chain.ts";
import { clock, drive, fakeChain, fakeRpc, httpError } from "./helpers.ts";

const bump = () => Operation.bumpSequence({ bumpTo: "0" });
const journal = () => {
  let record: Sending | undefined;
  return { get: () => record, set: (r: Sending) => (record = r) };
};
/** Number of transactions of this account that were executed. */
const executed = (server: ReturnType<typeof fakeRpc>, k: Keypair) => Number(server.sequences.get(k.publicKey()) ?? 0n);

describe("transport", () => {
  beforeEach(() => clock());
  afterEach(() => mock.reset());

  test("a slow answer times out and the call is made again", async () => {
    const { chain, server, source } = fakeChain();
    let first = true;
    server.onSend = (_, apply) => (first ? ((first = false), new Promise(() => {})) : Promise.resolve(apply()));
    await drive(chain.send(source, bump), 5_000);
    assert.equal(executed(server, source), 1);
  });

  for (const status of [429, 500, 502, 503]) {
    test(`HTTP ${status} is retried`, async () => {
      const { chain, server, source } = fakeChain();
      let left = 3;
      server.onSend = async (_, apply) => {
        if (left-- > 0) throw httpError(status);
        return apply();
      };
      await drive(chain.send(source, bump));
      assert.equal(executed(server, source), 1);
    });
  }

  test("an RPC that stays down is a NetworkError, and the hash says something may be out", async () => {
    const { chain, server, source } = fakeChain();
    server.onSend = async () => {
      throw httpError(503);
    };
    await assert.rejects(drive(chain.send(source, bump), 2_000), (e) => e instanceof NetworkError && !!(e as NetworkError).hash);
  });

  test("TRY_AGAIN_LATER resends the same signed transaction", async () => {
    const { chain, server, source } = fakeChain();
    let left = 3;
    server.onSend = async (_, apply) => (left-- > 0 ? { status: "TRY_AGAIN_LATER", latestLedgerCloseTime: server.chainNow() } : apply());
    await drive(chain.send(source, bump));
    assert.equal(new Set(server.calls.send).size, 1);
    assert.equal(executed(server, source), 1);
  });

  test("TRY_AGAIN_LATER until expiry: a new transaction, only one executed", async () => {
    const { chain, server, source } = fakeChain();
    const started = server.chainNow();
    server.onSend = async (_, apply) =>
      server.chainNow() < started + 140 ? { status: "TRY_AGAIN_LATER", latestLedgerCloseTime: server.chainNow() } : apply();
    await drive(chain.send(source, bump), 2_000);
    assert.equal(new Set(server.calls.send).size, 2);
    assert.equal(executed(server, source), 1);
  });

  test("the answer to a send is lost: the refused resend is not taken for a failure", async () => {
    const { chain, server, source } = fakeChain();
    let first = true;
    server.onSend = async (_, apply) => {
      const answer = apply();
      if (first) {
        first = false;
        throw new Error("fetch failed");
      }
      return answer;
    };
    await drive(chain.send(source, bump));
    assert.equal(executed(server, source), 1);
  });

  test("cut while waiting for the result: the next call reads it, nothing is sent again", async () => {
    const { chain, server, source } = fakeChain();
    const j = journal();
    server.onGet = async () => {
      throw new Error("fetch failed");
    };
    await assert.rejects(drive(chain.send(source, bump, [], j), 2_000), NetworkError);
    server.onGet = undefined;
    const done = await drive(chain.send(source, bump, [], j));
    assert.equal(done.tx, j.get()!.hash);
    assert.equal(server.calls.send.length, 1);
    assert.equal(executed(server, source), 1);
  });

  test("a journalled transaction that expired unseen is done again, once", async () => {
    const { chain, server, source } = fakeChain();
    const record = { hash: "ab".repeat(32), expires: server.chainNow() - 60 };
    let saved: Sending = record;
    await drive(chain.send(source, bump, [], { get: () => saved, set: (r) => (saved = r) }));
    assert.equal(executed(server, source), 1);
  });

  test("a journalled transaction older than the server memory is never redone blindly", async () => {
    const { chain, server, source } = fakeChain();
    const old = { get: () => ({ hash: "cd".repeat(32), expires: server.chainNow() - 700_000 }), set: () => {} };
    await assert.rejects(drive(chain.send(source, bump, [], old)), /too old/);
    assert.equal(server.calls.send.length, 0);
  });

  test("a ledger that stops closing ends in a NetworkError instead of waiting for ever", async () => {
    const { chain, server, source } = fakeChain();
    const frozen = server.chainNow();
    server.onGet = async () => ({ status: "NOT_FOUND", latestLedgerCloseTime: frozen, oldestLedgerCloseTime: 0 });
    await assert.rejects(drive(chain.send(source, bump), 5_000), NetworkError);
    assert.equal(server.calls.send.length, 1);
  });

  for (const skew of [-10_800, -600, 600, 10_800]) {
    test(`machine clock off by ${skew} s: time bounds follow the chain`, async () => {
      const { chain, server, source } = fakeChain(fakeRpc({ skew }));
      await drive(chain.send(source, bump));
      assert.equal(executed(server, source), 1);
      assert.ok(Math.abs(chain.now() - server.chainNow()) <= 2);
    });
  }

  test("two calls of one account at once are sent one after the other", async () => {
    const { chain, server, source } = fakeChain();
    await drive(Promise.all([chain.send(source, bump), chain.send(source, bump)]));
    assert.equal(executed(server, source), 2);
    assert.equal(server.calls.send.length, 2);
  });

  test("a failed read of a contract interface is not remembered", async () => {
    const { chain, server } = fakeChain();
    let reads = 0;
    (server as any).getContractWasmByHash = async () => {
      reads++;
      throw new Error("boom");
    };
    await assert.rejects(drive(chain.spec("00")));
    await assert.rejects(drive(chain.spec("00")));
    assert.equal(reads, 2);
  });

  test("contract code gone after a network reset: the message says so", async () => {
    const { chain, server } = fakeChain();
    (server as any).getLedgerEntries = async () => ({ entries: [], latestLedger: 1 });
    await assert.rejects(drive(chain.codeNeedsRent(["ab".repeat(32)])), /network was reset/);
  });
});

describe("Friendbot", () => {
  beforeEach(() => clock());
  afterEach(() => mock.reset());
  const address = Keypair.random().publicKey();

  test("created although the answer was lost: the refusal that follows is accepted", async () => {
    const chain = new Chain("https://rpc.invalid");
    let n = 0;
    mock.method(globalThis, "fetch", async () => {
      if (n++ === 0) throw new Error("socket hang up");
      return new Response("account already funded", { status: 400 });
    });
    mock.method(chain, "exists", async () => true);
    await drive(chain.fund(address));
    assert.equal(n, 2);
  });

  test("refuses for good: a NetworkError in plain words", async () => {
    const chain = new Chain("https://rpc.invalid");
    mock.method(globalThis, "fetch", async () => new Response("slow down", { status: 429 }));
    mock.method(chain, "exists", async () => false);
    await assert.rejects(drive(chain.fund(address), 5_000), (e: Error) => e instanceof NetworkError && /Friendbot refused.*429/.test(e.message));
  });
});
