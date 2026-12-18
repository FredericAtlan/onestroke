import assert from "node:assert/strict";
import { test } from "node:test";
import { bestOrderVolume } from "./sequential.ts";

test("a chain can be paid in the right order, a loop with no cash never starts", () => {
  const chain = [{ from: "b", to: "c", amount: 10 }, { from: "a", to: "b", amount: 10 }];
  assert.equal(bestOrderVolume({ a: 10 }, chain), 20);
  const loop = [{ from: "a", to: "b", amount: 5 }, { from: "b", to: "a", amount: 5 }];
  assert.equal(bestOrderVolume({}, loop), 0);
});
