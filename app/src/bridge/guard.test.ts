import assert from "node:assert/strict";
import { test } from "node:test";
import { bandOf, canSend } from "./guard.ts";

test("a double click cannot send twice", () => {
  assert.equal(canSend({ phase: "idle" }, false), true);
  assert.equal(canSend({ phase: "idle" }, true), false);
  assert.equal(canSend({ phase: "sending" }, false), false);
  assert.equal(canSend({ phase: "waiting" }, false), false);
});

test("an unsure send blocks until it has been checked again", () => {
  const unsure = { phase: "idle" as const, problem: { kind: "network" }, hash: "ab" };
  assert.equal(canSend(unsure, false), false);
  assert.equal(bandOf(unsure, false), "unsure");
});

test("the band follows the send", () => {
  assert.equal(bandOf(undefined, false), "idle");
  assert.equal(bandOf({ phase: "idle" }, true), "sending");
  assert.equal(bandOf({ phase: "idle", hash: "ab" }, false), "done");
  assert.equal(bandOf({ phase: "idle", problem: { kind: "expired" } }, false), "expired");
});

test("a refusal leaves the story playable", () => {
  assert.equal(canSend({ phase: "idle", problem: { kind: "refused" } }, false), true);
});
