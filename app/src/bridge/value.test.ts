import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Report } from "../../../scripts/lib/index.ts";
import { duelOf } from "./duel.ts";
import { bestOrderVolume } from "./sequential.ts";
import { compare, financingAvoided, nettingCash, oneByOneCash, type Owed } from "./value.ts";

const recorded: Report[] = JSON.parse(readFileSync(new URL("../../../deployments/scenarios.json", import.meta.url), "utf8")).scenarios;
const pilot = duelOf(recorded.find((r) => r.id === "B3"))!;
const invoices = pilot.invoices.map((d) => ({ from: d.debtor, to: d.creditor, amount: d.amount }));
const owed = (from: string, to: string, amount: number): Owed => ({ from, to, amount });

test("the invoices one round settles in the recorded pilot: 2,000 netted, 6,000 one by one", () => {
  const lot = pilot.exact.paid.map((i) => invoices[i]!);
  assert.deepEqual(compare(lot), { volume: 22_000, netting: 2_000, oneByOne: 6_000 });
});

test("all the pilot invoices take the same 17,000 either way", () => {
  assert.deepEqual(compare(invoices), { volume: 46_000, netting: 17_000, oneByOne: 17_000 });
  // With the 6,000 advanced in story B4 handed to the same two firms, one by one clears everything too.
  const cash = { ...pilot.cash, joinery: pilot.cash.joinery! + 1_000, wholesaler: pilot.cash.wholesaler! + 5_000 };
  assert.equal(bestOrderVolume(cash, invoices), 46_000);
});

test("a loop netted takes no cash, one by one it takes one invoice", () => {
  const loop = [owed("a", "b", 1_000), owed("b", "c", 1_000), owed("c", "a", 1_000)];
  assert.equal(nettingCash(loop), 0);
  assert.equal(oneByOneCash(loop), 1_000);
});

test("a chain saves no cash", () => {
  const chain = [owed("a", "b", 1_000), owed("b", "c", 1_000), owed("c", "d", 1_000)];
  assert.equal(nettingCash(chain), 1_000);
  assert.equal(oneByOneCash(chain), 1_000);
});

test("companies with no invoice in common are added up, and decimals stay exact", () => {
  assert.equal(oneByOneCash([owed("a", "b", 0.1), owed("c", "d", 0.2)]), 0.3);
  assert.equal(oneByOneCash([]), 0);
});

/** Every order, without any shortcut. */
function exhaustive(list: Owed[]) {
  let best = Infinity;
  const walk = (left: Owed[], cash: Record<string, number>, put: number) => {
    if (!left.length) return void (best = Math.min(best, put));
    left.forEach((d, i) => {
      const add = Math.max(0, d.amount - (cash[d.from] ?? 0));
      const next = { ...cash, [d.from]: (cash[d.from] ?? 0) + add - d.amount };
      next[d.to] = (next[d.to] ?? 0) + d.amount;
      walk([...left.slice(0, i), ...left.slice(i + 1)], next, put + add);
    });
  };
  walk(list, {}, 0);
  return best;
}

test("the search gives the same total as trying every order", () => {
  let seed = 7;
  const draw = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let k = 0; k < 300; k++) {
    const firms = 2 + draw(4);
    const list = Array.from({ length: 2 + draw(5) }, () => {
      const from = draw(firms);
      return owed(`c${from}`, `c${(from + 1 + draw(firms - 1)) % firms}`, 1 + draw(9));
    });
    assert.equal(oneByOneCash(list), exhaustive(list), JSON.stringify(list));
  }
});

test("sixteen invoices, the most the builder takes, are still answered exactly", () => {
  const list = Array.from({ length: 16 }, (_, i) => owed(`c${i % 6}`, `c${(i + 1 + (i % 4)) % 6}`, 1_000 + 137 * i));
  const least = oneByOneCash(list)!;
  assert.ok(least >= nettingCash(list));
});

test("no financing cost without both assumptions", () => {
  assert.equal(financingAvoided(4_000, "", "30"), undefined);
  assert.equal(financingAvoided(4_000, "8", " "), undefined);
  assert.equal(financingAvoided(4_000, "-1", "30"), undefined);
  assert.equal(financingAvoided(3_650, "10", "30"), 30);
});
