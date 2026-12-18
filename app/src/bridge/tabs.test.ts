import assert from "node:assert/strict";
import test from "node:test";
import { alone, progressOf } from "./tabs.ts";

test("only one holder of a run at a time, and the lock is given back", async () => {
  let release!: () => void;
  const first = alone("t", () => new Promise<void>((r) => (release = r)));
  await new Promise((r) => setTimeout(r, 10));
  let ran = false;
  const second = await alone("t", async () => void (ran = true));
  if (globalThis.navigator?.locks) {
    assert.equal(second, false);
    assert.equal(ran, false);
  }
  release();
  assert.equal(await first, true);
  assert.equal(await alone("t", async () => {}), true);
});

test("progress grows with what was sent and what was done", () => {
  assert.equal(progressOf({ journal: {}, position: 0 }), 0);
  assert.equal(progressOf({ journal: { "0": {} as never }, position: 1 }), 2);
});
