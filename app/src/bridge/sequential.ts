// Paying invoices one at a time, each from the cash its debtor holds at that moment: the most any
// order of payments can settle. No netting, no advance.
export interface Invoice { from: string; to: string; amount: number }

export function bestOrderVolume(cash: Readonly<Record<string, number>>, invoices: readonly Invoice[]): number {
  const held = { ...cash };
  const seen = new Set<number>();
  let best = 0;
  const walk = (paid: number, volume: number) => {
    if (seen.has(paid)) return;
    seen.add(paid);
    best = Math.max(best, volume);
    invoices.forEach((d, i) => {
      if (paid & (1 << i) || (held[d.from] ?? 0) < d.amount) return;
      held[d.from]! -= d.amount;
      held[d.to] = (held[d.to] ?? 0) + d.amount;
      walk(paid | (1 << i), volume + d.amount);
      held[d.from]! += d.amount;
      held[d.to]! -= d.amount;
    });
  };
  walk(0, 0);
  return best;
}
