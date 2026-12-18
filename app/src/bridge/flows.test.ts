import assert from "node:assert/strict";
import { test } from "node:test";
import { clearedDebts, flowsBetween, SAFE } from "./flows.ts";
import type { Frame } from "./types.ts";

const frame = (holdings: Record<string, number>, held = 0, debts: Frame["debts"] = []): Frame => ({
  holdings: Object.fromEntries(Object.entries(holdings).map(([k, total]) => [k, { total, inCircle: 0 }])),
  held, fund: 0, debts, at: "",
});

test("signature: the owner and the builder's bond go into the safe", () => {
  assert.deepEqual(flowsBetween(frame({ owner: 1000, artisan: 100 }), frame({ owner: 0, artisan: 0 }, 1100)), [
    { from: "owner", to: SAFE, amount: 1000 },
    { from: "artisan", to: SAFE, amount: 100 },
  ]);
});

test("nothing moved: no flow", () => {
  assert.deepEqual(flowsBetween(frame({ a: 1 }), frame({ a: 1 })), []);
});

test("only the debts that disappeared are reported as cleared", () => {
  const d = (from: string, to: string, amount: number) => ({ from, to, amount });
  const before = frame({}, 0, [d("a", "b", 5), d("b", "c", 5), d("c", "a", 9)]);
  assert.deepEqual(clearedDebts(before, frame({}, 0, [d("c", "a", 9)])), [d("a", "b", 5), d("b", "c", 5)]);
});
