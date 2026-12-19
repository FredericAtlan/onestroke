// The visitor's own invoices: cash needed netted together or paid one by one, and, from the
// visitor's own assumptions only, what financing the difference would have cost.
import { useDeferredValue, useMemo, useState } from "react";
import { compare, financingAvoided, methodsOf, money, problemsOf, type CircleConfig, type Comparison } from "../../bridge/index.ts";

function figuresOf(c: CircleConfig) {
  if (problemsOf(c).length) return;
  const settled = methodsOf(c)!.at(-1)!.settled;
  const debts = c.debts.map((d) => ({ from: String(d.from), to: String(d.to), amount: d.amount }));
  return { round: compare(debts.filter((_, i) => settled[i])), all: compare(debts) };
}

const difference = (x: Comparison) => (x.oneByOne === undefined ? undefined : x.oneByOne - x.netting);

export function Calculator({ config }: { config: CircleConfig }) {
  // The exact search never gets in the way of typing.
  const deferred = useDeferredValue(config);
  const figures = useMemo(() => figuresOf(deferred), [deferred]);
  const [rate, setRate] = useState("");
  const [days, setDays] = useState("");

  return (
    <section className="calc" id="calculator" aria-labelledby="calc-title">
      <header>
        <p className="eyebrow">Calculator</p>
        <h2 id="calc-title">Your invoices, your numbers</h2>
        <p>Change the invoices above and these figures follow. Computed on this device; nothing is sent.</p>
      </header>
      {!figures ? <p className="callout">Fix the terms above to see your numbers.</p> : <Figures {...figures} rate={rate} days={days} />}
      <fieldset className="calc-inputs">
        <legend>Optional: what that cash costs you</legend>
        <label>
          <span>Annual cost of money</span>
          <span className="input"><input type="number" inputMode="decimal" min={0} value={rate} onChange={(e) => setRate(e.target.value)} /><em>% a year</em></span>
        </label>
        <label>
          <span>Days it stays tied up</span>
          <span className="input"><input type="number" inputMode="numeric" min={0} value={days} onChange={(e) => setDays(e.target.value)} /><em>days</em></span>
        </label>
        {figures && <Financing {...figures} rate={rate} days={days} />}
      </fieldset>
      <p className="footnote">
        Netting settles debts; it does not create cash. A recorded debt can be settled in the next round, even before it
        is due, so only record debts you are ready to pay early.
      </p>
    </section>
  );
}

interface Both { round: Comparison; all: Comparison; rate: string; days: string }

/** A round that pays nothing, or everything, is not a set of its own. */
const partial = ({ round, all }: Pick<Both, "round" | "all">) => round.volume > 0 && round.volume < all.volume;

/** The set the sentences speak of: what one round settles if netting saves cash there, else everything. */
const focusOf = ({ round, all }: Pick<Both, "round" | "all">) =>
  partial({ round, all }) && (difference(round) ?? 0) > 0
    ? { set: round, name: "what one round settles" }
    : { set: all, name: "all the invoices" };

function Figures({ round, all }: Both) {
  const focus = focusOf({ round, all });
  const saved = difference(focus.set);
  const rows = [
    ...(partial({ round, all }) ? [{ label: "What one round settles", ...round }] : []),
    { label: "All the invoices", ...all },
  ];
  return (
    <>
      <dl className="calc-totals">
        <div><dt>Total owed</dt><dd>{money(all.volume)}</dd></div>
        <div><dt>One round settles, with the cash you entered</dt><dd>{money(round.volume)}</dd></div>
      </dl>
      <p className="calc-caption"><b>Cash needed</b>, starting from nothing, each company putting in only what it has to, when it has to.</p>
      <table className="cash-table">
        <thead><tr><th scope="col">To clear</th><th scope="col">One by one</th><th scope="col">With netting</th><th scope="col">Difference</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}<small>{money(row.volume)}</small></th>
              <td>{row.oneByOne === undefined ? "—" : money(row.oneByOne)}</td>
              <td>{money(row.netting)}</td>
              <td className="cash-diff">{difference(row) === undefined ? "—" : money(difference(row)!)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="calc-verdict" role="status">
        {saved === undefined
          ? "Paying one by one is too large to compute exactly here: fewer invoices, or rounder amounts, give the figure."
          : saved > 0
            ? `For ${focus.name}, netting needs ${money(saved)} less cash. It comes from loops: paid one by one, a loop with no cash never starts.`
            : "No difference here: paying one by one takes the same cash. The saving only comes from loops."}
      </p>
    </>
  );
}

function Financing({ round, all, rate, days }: Both) {
  const focus = focusOf({ round, all });
  const saved = difference(focus.set);
  if (saved === undefined) return null;
  const cost = financingAvoided(saved, rate, days);
  return (
    <p className="calc-cost" aria-live="polite">
      {cost === undefined ? "Enter both to see the financing cost avoided." : (
        <>
          <span>Financing cost avoided, computed on your assumptions</span>
          <b>{money(cost)}</b>
          <small>{money(saved)} × {money(Number(rate))}% × {money(Number(days))} / 365, on {focus.name}</small>
        </>
      )}
    </p>
  );
}
