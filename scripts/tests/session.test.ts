import { afterEach, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { Chain, ContractError, NetworkError, type Journal, type Sending } from "../lib/chain.ts";
import { Session, pack, unpack, type SessionState } from "../lib/session.ts";
import { Treasury } from "../lib/treasury.ts";
import { keep } from "../lib/keeper.ts";
import type { Scenario, Step } from "../lib/types.ts";
import { clock, drive } from "./helpers.ts";

/** A chain in memory that keeps the engine contract: journal before sending, result readable after. */
class FakeChain extends Chain {
  ledger = new Map<string, any>();
  log: string[] = [];
  funded = new Set<string>();
  gone = false;
  /** Every chain operation is a place where the network can drop. */
  count = 0;
  failAt = -1;
  private n = 0;

  constructor() {
    super("https://rpc.invalid");
  }
  private point() {
    if (++this.count === this.failAt) {
      const e = new NetworkError("cut");
      throw e;
    }
  }
  private async transaction(name: string, journal?: Journal, value?: unknown) {
    const already = await this.settled(journal?.get());
    if (already) return already;
    this.point(); // before sending
    const tx = String(++this.n).padStart(64, "0");
    journal?.set({ hash: tx, expires: 0 });
    this.log.push(name);
    this.ledger.set(tx, value);
    this.point(); // sent, answer lost
    return { tx, returnValue: value as any };
  }
  override async settled(record: Sending | undefined) {
    return record && this.ledger.has(record.hash) ? { tx: record.hash, returnValue: this.ledger.get(record.hash) } : undefined;
  }
  override async sync() { this.point(); }
  override async exists(a: string) { this.point(); return this.funded.has(a); }
  override async fund(a: string) {
    this.point();
    assert.ok(!this.funded.has(a), "account funded twice");
    this.funded.add(a);
    this.point();
  }
  override async contractExists() { this.point(); return !this.gone; }
  override async codeNeedsRent() { this.point(); return false; }
  override async spec() { this.point(); return { funcArgsToScVals: () => [] } as any; }
  override async sendMany(_: Keypair, ops: unknown[], __: Keypair[], journal?: Journal) {
    await this.transaction(`accounts ${ops.length}`, journal);
  }
  override async send(_: Keypair, __: any, ___?: Keypair[], journal?: Journal) {
    return this.transaction("asset", journal);
  }
  override async deployed(_: Keypair, __: any, journal?: Journal) {
    const { tx } = await this.transaction("deploy", journal);
    return { id: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM", tx };
  }
  override async invoke(_: Keypair, __: any, fn: string, ___: object, ____?: Keypair[], journal?: Journal) {
    const { tx, returnValue } = await this.transaction(fn, journal, 7n);
    return { tx, value: returnValue };
  }
  override decode(_: any, __: string, { returnValue, tx }: any) { return { value: returnValue, tx }; }
  override async view(_: any, fn: string) { this.point(); return fn === "fund" ? [0n] : []; }
  override async contractBalance() { this.point(); return 0n; }
  override async walletBalance() { this.point(); return 0n; }
}

const call = (fn: string, save?: string): Step => ({ kind: "call", by: "a", contract: "core", fn, label: fn, save, args: (r) => {
  if (save) r.saved[save] = { terms: { amount: 5n, proof: new Uint8Array([1, 2]) } };
  return {};
} });
const scenario: Scenario = {
  id: "T", group: "F", title: "", explanation: "", expected: "", commerce: true, balances: {},
  roles: [{ key: "a", label: "A", member: true, funds: 0 }],
  steps: [call("one", "o"), { kind: "group", label: "both", steps: [call("two"), call("three")] }, call("four")],
};
const deployment = { wasm: { core: "11".repeat(32), commerce: "22".repeat(32) } };
const once = (log: string[]) => {
  for (const fn of ["one", "two", "three", "four", "invite", "join", "set_commerce", "asset"]) {
    assert.equal(log.filter((x) => x === fn).length, 1, `${fn} in ${log.join(",")}`);
  }
  assert.equal(log.filter((x) => x === "deploy").length, 2);
  assert.equal(log.filter((x) => x.startsWith("accounts")).length, 2);
};

describe("session", () => {
  beforeEach(() => clock());
  afterEach(() => mock.reset());

  test("a cut at every single chain operation, then a reload: nothing is sent twice", async () => {
    const clean = new FakeChain();
    await drive(new Session(scenario, deployment, { chain: clean }).runAll());
    once(clean.log);
    for (let at = 1; at <= clean.count; at++) {
      const chain = new FakeChain();
      chain.failAt = at;
      let saved: string | undefined;
      let session = new Session(scenario, deployment, { chain, onChange: () => (saved = JSON.stringify(session.serialize())) });
      for (let attempt = 1; session.status !== "passed"; attempt++) {
        assert.ok(attempt < 5, `stuck at cut ${at}`);
        try {
          await drive(session.runAll());
        } catch (e) {
          if (!(e instanceof NetworkError)) throw new Error(`cut ${at}: ${(e as Error).stack}`);
          // The page is closed: only what was saved survives.
          const state: SessionState | undefined = saved ? JSON.parse(saved) : undefined;
          session = new Session(scenario, deployment, { chain, state: state ?? session.serialize(), onChange: () => (saved = JSON.stringify(session.serialize())) });
        }
      }
      assert.equal(session.results.length, 4, `cut ${at}`);
      once(chain.log);
    }
  });

  test("setup and next asked twice at once: one circle, one step", async () => {
    const chain = new FakeChain();
    const session = new Session(scenario, deployment, { chain });
    const [a, b] = await drive(Promise.allSettled([session.next(), session.next()]));
    assert.equal(a.status, "fulfilled");
    assert.equal(b.status, "rejected");
    await drive(Promise.all([session.setup(), session.setup()]));
    assert.equal(chain.log.filter((x) => x === "deploy").length, 2);
    assert.equal(chain.log.filter((x) => x === "one").length, 1);
    assert.equal(session.status, "running");
  });

  test("two sessions side by side keep their own accounts", async () => {
    const chain = new FakeChain();
    const two = [new Session(scenario, deployment, { chain }), new Session(scenario, deployment, { chain })];
    await drive(Promise.all(two.map((s) => s.runAll())));
    assert.deepEqual(two.map((s) => s.status), ["passed", "passed"]);
    assert.notEqual(two[0]!.address("a"), two[1]!.address("a"));
  });

  test("serialize then restore gives back every state: new, ready, failed, passed", async () => {
    const chain = new FakeChain();
    const restore = (s: Session) => new Session(scenario, deployment, { chain, state: JSON.parse(JSON.stringify(s.serialize())) });
    const fresh = new Session(scenario, deployment, { chain, stepByStep: true });
    assert.equal(restore(fresh).position, 0);
    assert.equal(restore(fresh).stepByStep, true);
    assert.equal(restore(fresh).address("a"), fresh.address("a"));
    await drive(fresh.next());
    const mid = restore(fresh);
    assert.deepEqual([mid.position, mid.results.length, mid.status], [1, 1, "running"]);
    assert.deepEqual(mid.saved, fresh.saved);
    assert.deepEqual(mid.contracts, fresh.contracts);
    fresh.status = "failed";
    assert.equal(restore(fresh).status, "running", "a failed step may be tried again after a reload");
    await drive(mid.runAll());
    const done = restore(mid);
    assert.deepEqual([done.status, done.done, await drive(done.next())], ["passed", true, []]);
    assert.deepEqual(unpack(pack({ n: -1n, b: new Uint8Array(), c: Buffer.from([3]) })), { n: -1n, b: new Uint8Array(), c: new Uint8Array([3]) });
  });

  test("a state that does not fit the scenario is refused in plain words", () => {
    const state = new Session(scenario, deployment, { chain: new FakeChain() }).serialize();
    delete state.secrets.a;
    assert.throws(() => new Session(scenario, deployment, { chain: new FakeChain(), state }), /start over/);
  });

  test("restored after a network reset: a clear message", async () => {
    const chain = new FakeChain();
    const session = new Session(scenario, deployment, { chain });
    await drive(session.next());
    chain.gone = true;
    const back = new Session(scenario, deployment, { chain, state: session.serialize() });
    await assert.rejects(drive(back.next()), /network was reset/);
    assert.equal(back.status, "failed");
  });

  test("a refusal that escapes a step names its contract", async () => {
    const chain = new FakeChain();
    const session = new Session(scenario, deployment, { chain });
    await drive(session.next());
    mock.method(chain, "invoke", async () => {
      throw new ContractError(6, "");
    });
    // Inside calls launched together too.
    await assert.rejects(drive(session.next()), (e: ContractError) => e.code === 6 && e.contract === "core");
  });

  test("an account brought from outside takes a role", () => {
    const session = new Session(scenario, deployment, { chain: new FakeChain() });
    const mine = Keypair.random();
    session.useAccount("a", mine);
    assert.equal(session.address("a"), mine.publicKey());
    assert.equal(session.serialize().secrets.a, mine.secret());
    assert.throws(() => session.useAccount("nobody", mine), /unknown role/);
  });

  test("calls launched together are all finished before the failure is reported", async () => {
    const chain = new FakeChain();
    const session = new Session(scenario, deployment, { chain });
    await drive(session.next());
    const invoke = chain.invoke.bind(chain);
    let slowDone = false;
    mock.method(chain, "invoke", async (...args: Parameters<FakeChain["invoke"]>) => {
      if (args[2] === "two") throw new NetworkError("cut");
      await new Promise((r) => setTimeout(r, 5_000));
      const out = await invoke(...args);
      slowDone = true;
      return out;
    });
    await assert.rejects(drive(session.next()), NetworkError);
    assert.ok(slowDone);
  });

  test("a setup that fails leaves nothing running behind", async () => {
    const chain = new FakeChain();
    let deployed = 0;
    const deploy = chain.deployed.bind(chain);
    mock.method(chain, "invoke", async () => {
      throw new NetworkError("cut");
    });
    mock.method(chain, "deployed", async (...args: Parameters<FakeChain["deployed"]>) => {
      // The commerce contract is slow: it is deployed while the invitations fail.
      if (deployed > 0) await new Promise((r) => setTimeout(r, 5_000));
      const out = await deploy(...args);
      deployed++;
      return out;
    });
    await assert.rejects(drive(new Session(scenario, deployment, { chain }).setup()), NetworkError);
    assert.equal(deployed, 2);
  });
});

describe("treasury", () => {
  beforeEach(() => clock());
  afterEach(() => mock.reset());

  test("funding sent but answer lost: the accounts are not asked for again", async () => {
    const chain = new FakeChain();
    const send = chain.sendMany.bind(chain);
    mock.method(chain, "sendMany", async (...args: Parameters<FakeChain["sendMany"]>) => {
      await send(...args);
      throw new NetworkError("answer lost");
    });
    const treasury = new Treasury(chain);
    await drive(treasury.fund(Keypair.random().publicKey(), 10));
  });

  test("a saved funding account wiped by a reset is replaced", async () => {
    const chain = new FakeChain();
    const lost = Keypair.random();
    const treasury = new Treasury(chain, { secret: lost.secret(), left: 9_000 });
    await drive(treasury.fund(Keypair.random().publicKey(), 10));
    assert.notEqual(treasury.serialize()!.secret, lost.secret());
  });
});

describe("keeper", () => {
  test("one number that fails does not stop the others when the caller listens", async () => {
    const chain = new FakeChain();
    mock.method(chain, "view", async (_: any, __: string, args: any) => {
      if (args.id === 1n) throw new Error("boom");
      return { state: "Proposed", terms: { offer_until: 0n }, pending: [], held: 0n };
    });
    const failed: string[] = [];
    const done = await keep(chain, Keypair.random(), {} as any, ["1", "x", "2"], undefined, (id) => failed.push(id));
    assert.deepEqual([done.map((d) => d.id), failed], [["2"], ["1", "x"]]);
    await assert.rejects(keep(chain, Keypair.random(), {} as any, ["1", "2"]), /boom/);
  });
});
