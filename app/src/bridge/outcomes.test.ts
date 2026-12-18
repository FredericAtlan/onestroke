import assert from "node:assert/strict";
import test from "node:test";
import { orderOutcome } from "./outcomes.ts";

const order = (more: object) => ({ state: "Accepted", terms: { secured: true }, held: 100n, held_until: 500n, defect_until: 0n, ...more });

test("a defect blocks what was held when it was reported, and nothing else", () => {
  assert.deepEqual(orderOutcome(order({ disputed: 0n }))?.[0], 500);
  assert.equal(orderOutcome(order({ disputed: 60n, defect_until: 300n }))?.[0], 300);
  assert.match(orderOutcome(order({ disputed: 60n, defect_until: 900n }))![1], /no defect blocks/);
  assert.equal(orderOutcome(order({ disputed: 100n, defect_until: 900n }))?.[0], 900);
});

test("an order without the disputed field has its whole retention blocked by a defect", () => {
  assert.equal(orderOutcome(order({ defect_until: 900n }))?.[0], 900);
});
