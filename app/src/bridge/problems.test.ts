import assert from "node:assert/strict";
import { test } from "node:test";
import { ContractError, NetworkError, type Target } from "../../../scripts/lib/index.ts";
import { ExpiredError, problemOf } from "./problems.ts";

const refusal = (code: number, contract?: Target) => Object.assign(new ContractError(code, ""), { contract });

test("the same number means something else in each contract", () => {
  assert.equal(problemOf(refusal(5, "commerce")).kind, "expired");
  assert.equal(problemOf(refusal(6, "core")).kind, "expired");
  // TooEarly on the money contract, BadTerms on the worksite one: nothing has expired.
  assert.equal(problemOf(refusal(5, "core")).kind, "failed");
  assert.equal(problemOf(refusal(6, "commerce")).kind, "failed");
  assert.equal(problemOf(refusal(5)).kind, "failed");
});

test("a date already passed is said before anything is sent", () => {
  assert.deepEqual(problemOf(new ExpiredError()), { kind: "expired", message: "The date for this action has passed." });
});

test("a network outage is not a failure", () => {
  assert.equal(problemOf(new NetworkError("cut")).kind, "network");
  assert.match(problemOf(new NetworkError("Friendbot: 400")).message, /new accounts/);
});
