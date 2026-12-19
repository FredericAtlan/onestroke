// How much cash a set of invoices takes to be paid: netted together, or one by one.
// Pure, without any import: the tests run it under Node.

export interface Owed { from: string; to: string; amount: number }

export interface Comparison {
  /** Total of the invoices. */
  volume: number;
  /** Cash needed when they are netted together. */
  netting: number;
  /** Least cash needed paying them one by one; absent when too large to compute exactly. */
  oneByOne?: number;
}

/** Amounts are counted as the ledger counts them, in whole ten-millionths. */
const UNIT = 10_000_000;
/** Work the search may do before it gives up rather than approximate: about a quarter of a second. */
const BUDGET = 400_000;

/** Netting: each company only brings what it pays beyond what it receives. */
export function nettingCash(invoices: readonly Owed[]): number {
  const net = new Map<string, number>();
  for (const d of invoices) {
    const units = Math.round(d.amount * UNIT);
    net.set(d.from, (net.get(d.from) ?? 0) - units);
    net.set(d.to, (net.get(d.to) ?? 0) + units);
  }
  let needed = 0;
  for (const x of net.values()) needed += Math.max(0, -x);
  return needed / UNIT;
}

/** Companies that share no invoice, even indirectly, are counted apart: cash never passes between them. */
function groupsOf(invoices: readonly Owed[]): Owed[][] {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    const p = parent.get(k) ?? k;
    return p === k ? k : find(p);
  };
  for (const d of invoices) {
    const a = find(d.from);
    const b = find(d.to);
    if (a !== b) parent.set(a, b);
  }
  const groups = new Map<string, Owed[]>();
  for (const d of invoices) {
    const root = find(d.from);
    groups.set(root, [...(groups.get(root) ?? []), d]);
  }
  return [...groups.values()];
}

/**
 * Exact smallest total for one group, over every order of payment. Nobody holds anything at the start;
 * a company adds money only at the moment it pays and what it received does not cover the invoice.
 * A depth-first search over the invoices already paid: a position is dropped when it cannot beat the
 * best found, or when the same invoices were already paid with no more cash in anyone's hands.
 */
function leastFor(invoices: readonly Owed[], budget: { left: number }): number | undefined {
  const names = [...new Set(invoices.flatMap((d) => [d.from, d.to]))];
  const list = invoices.map((d) => ({ from: names.indexOf(d.from), to: names.indexOf(d.to), amount: Math.round(d.amount * UNIT) }));
  const all = (1 << list.length) - 1;
  const cash = new Array<number>(names.length).fill(0);
  const net = new Array<number>(names.length).fill(0);
  const seen = new Map<number, number[][]>();
  let best = Infinity;
  let spent = false;

  // No total can be under the netted one, nor under the largest invoice: its payer must hold it whole.
  const floor = Math.max(Math.round(nettingCash(invoices) * UNIT), ...list.map((d) => d.amount));

  const walk = (paid: number, put: number) => {
    if (best === floor || spent) return;
    if (paid === all) {
      best = Math.min(best, put);
      return;
    }
    // What is still missing even if the rest were netted: a lower bound.
    net.fill(0);
    for (let i = 0; i < list.length; i++) {
      if (paid & (1 << i)) continue;
      const d = list[i]!;
      net[d.from]! -= d.amount;
      net[d.to]! += d.amount;
    }
    let missing = 0;
    for (let k = 0; k < cash.length; k++) missing += Math.max(0, -net[k]! - cash[k]!);
    let cheapest = Infinity;
    let largest = 0;
    for (let i = 0; i < list.length; i++) {
      if (paid & (1 << i)) continue;
      cheapest = Math.min(cheapest, list[i]!.amount - cash[list[i]!.from]!);
      largest = Math.max(largest, list[i]!.amount);
    }
    if (Math.max(put + Math.max(missing, cheapest, 0), largest) >= best) return;

    const before = seen.get(paid);
    budget.left -= 1 + (before ? before.length >> 3 : 0);
    if (budget.left < 0) {
      spent = true;
      return;
    }
    if (before) {
      for (const held of before) if (held.every((x, k) => x <= cash[k]!)) return;
      before.push([...cash]);
    } else seen.set(paid, [[...cash]]);

    // The payments that need the least new money first; twins are tried once.
    const next: { i: number; add: number }[] = [];
    for (let i = 0; i < list.length; i++) {
      if (paid & (1 << i)) continue;
      const d = list[i]!;
      const twin = list.some((o, j) => j < i && !(paid & (1 << j)) && o.from === d.from && o.to === d.to && o.amount === d.amount);
      if (!twin) next.push({ i, add: Math.max(0, d.amount - cash[d.from]!) });
    }
    next.sort((a, b) => a.add - b.add || list[b.i]!.amount - list[a.i]!.amount);
    for (const { i, add } of next) {
      const d = list[i]!;
      const from = cash[d.from]!;
      const to = cash[d.to]!;
      cash[d.from] = from + add - d.amount;
      cash[d.to] = to + d.amount;
      walk(paid | (1 << i), put + add);
      cash[d.from] = from;
      cash[d.to] = to;
    }
  };

  walk(0, 0);
  return spent ? undefined : best / UNIT;
}

/** Least cash needed paying one by one; undefined when the exact answer is out of reach here. */
export function oneByOneCash(invoices: readonly Owed[]): number | undefined {
  const budget = { left: BUDGET };
  let total = 0;
  for (const group of groupsOf(invoices)) {
    // A set of invoices is kept in the bits of one number.
    if (group.length > 30) return;
    const least = leastFor(group, budget);
    if (least === undefined) return;
    total += least;
  }
  return Math.round(total * UNIT) / UNIT;
}

export function compare(invoices: readonly Owed[]): Comparison {
  return {
    volume: invoices.reduce((t, d) => t + Math.round(d.amount * UNIT), 0) / UNIT,
    netting: nettingCash(invoices),
    oneByOne: oneByOneCash(invoices),
  };
}

/**
 * Cost of financing the difference, from the visitor's own assumptions (rate in % a year, days).
 * Nothing until both are given.
 */
export function financingAvoided(difference: number, rate: string, days: string): number | undefined {
  const r = Number(rate);
  const j = Number(days);
  if (!rate.trim() || !days.trim() || !Number.isFinite(r) || !Number.isFinite(j) || r < 0 || j < 0) return;
  return (difference * (r / 100) * j) / 365;
}
