import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE_SITE, CIRCLE_TEMPLATES, keptPct, problemsOf, SITE_TEMPLATES, summaryOf } from "./builder.ts";

test("every template can be signed", () => {
  for (const t of [...SITE_TEMPLATES, ...CIRCLE_TEMPLATES]) assert.deepEqual(problemsOf(t.config), [], t.label);
});

test("delays are whole minutes: the contract only counts whole seconds", () => {
  assert.equal(problemsOf({ ...BASE_SITE, contestMin: 0.01 }).length, 1);
  assert.equal(problemsOf({ ...BASE_SITE, deadlineMin: 2.5 }).length, 1);
});

test("without a site manager nobody can approve part of the work", () => {
  assert.equal(problemsOf({ ...BASE_SITE, foreman: false, verdict: "partial" }).length, 1);
});

test("stages whose waits would eat the next deadline are refused before signing", () => {
  const stages = [1_000, 1_000, 1_000];
  assert.equal(problemsOf({ ...BASE_SITE, stages, verdict: "silent" }).length, 1);
  assert.equal(problemsOf({ ...BASE_SITE, stages, verdict: "silent", deadlineMin: 10 }).length, 0);
  assert.equal(problemsOf({ ...BASE_SITE, stages, delivery: "late1", retentionPct: 5 }).length, 1);
  assert.equal(problemsOf({ ...BASE_SITE, stages, delivery: "never", verdict: "silent" }).length, 0);
});

test("an advance and a warranty above 100% are signable, and the preview says what is really kept", () => {
  const config = { ...BASE_SITE, advancePct: 60, retentionPct: 50, lateCapPct: 10 };
  assert.deepEqual(problemsOf(config), []);
  assert.equal(keptPct(config), 40);
  const { good } = summaryOf(config);
  assert.match(good, /600 at signature, 0 on approval, 400 when the warranty ends/);
  assert.match(good, /all that is left is kept/);
});
