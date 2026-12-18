// What moved between two readings of the chain: the movements the stage animates.
import type { Frame } from "./types.ts";

export const SAFE = "@safe";
export const FUND = "@fund";

export interface Flow {
  from: string;
  to: string;
  amount: number;
}

/** Pairs what left somewhere with what arrived elsewhere, largest amounts first. */
export function flowsBetween(before: Frame, after: Frame): Flow[] {
  const delta = new Map<string, number>();
  const keys = new Set([...Object.keys(before.holdings), ...Object.keys(after.holdings)]);
  for (const k of keys) delta.set(k, (after.holdings[k]?.total ?? 0) - (before.holdings[k]?.total ?? 0));
  delta.set(SAFE, after.held - before.held);
  delta.set(FUND, after.fund - before.fund);
  const side = (sign: number) =>
    [...delta].filter(([, v]) => v * sign > 1e-6).map(([key, v]) => ({ key, left: Math.abs(v) })).sort((a, b) => b.left - a.left);
  const out = side(-1);
  const into = side(1);
  const flows: Flow[] = [];
  let i = 0;
  let j = 0;
  while (i < out.length && j < into.length) {
    const amount = Math.min(out[i]!.left, into[j]!.left);
    flows.push({ from: out[i]!.key, to: into[j]!.key, amount: Math.round(amount * 100) / 100 });
    out[i]!.left -= amount;
    into[j]!.left -= amount;
    if (out[i]!.left < 1e-6) i++;
    if (into[j]!.left < 1e-6) j++;
  }
  return flows;
}

const pair = (d: { from: string; to: string }) => `${d.from}>${d.to}`;

/** Debts of `before` that are gone or smaller in `after`. */
export function clearedDebts(before: Frame, after: Frame) {
  const left = new Map<string, number>();
  for (const d of after.debts) left.set(pair(d), (left.get(pair(d)) ?? 0) + d.amount);
  return before.debts.filter((d) => {
    const remaining = left.get(pair(d)) ?? 0;
    if (remaining >= d.amount - 1e-6) {
      left.set(pair(d), remaining - d.amount);
      return false;
    }
    return true;
  });
}
