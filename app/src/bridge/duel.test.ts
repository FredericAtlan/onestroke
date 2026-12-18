import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Report } from "../../../scripts/lib/index.ts";
import { duelOf, insolventOf, roundOf } from "./duel.ts";

const recorded: Report[] = JSON.parse(readFileSync(new URL("../../../deployments/scenarios.json", import.meta.url), "utf8")).scenarios;
const report = (id: string) => recorded.find((r) => r.id === id)!;

test("the exact solver beats the greedy one on the recorded timber invoices", () => {
  const duel = duelOf(report("B3"))!;
  assert.equal(duel.invoices.length, 6);
  assert.ok(duel.exact.optimal);
  assert.ok(duel.exact.score > duel.greedy.score);
  // The scenario states its own expected figures: "0, 9000, 22000 with the solver".
  assert.match(report("B3").expected, new RegExp(`${duel.greedy.volume}, ${duel.exact.volume} `));
  assert.equal(duel.bestOrder, duel.exact.volume);
});

test("the recorded insolvent proposal is insolvent here too", () => {
  const refused = insolventOf(report("B7"))!;
  assert.equal(refused.solvent, false);
  assert.deepEqual(refused.short.map((s) => s.member), ["a"]);
  assert.equal(refused.payable.volume, 100);
  assert.ok(refused.settledUrl);
});

test("the recorded duel holds two proposals, one refused comeback and one settlement", () => {
  const round = roundOf(report("B8"));
  assert.deepEqual(round.map((r) => [r.fn, r.kind]), [["propose", "done"], ["propose", "done"], ["propose", "refused"], ["finalize", "done"]]);
  assert.equal(round[2]!.refusal!.error, "NotBetter");
});
