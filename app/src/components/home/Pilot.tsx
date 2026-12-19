// The timber pilot: click an invoice to dispute it, switch method, watch what gets settled.
import { useMemo, useState } from "react";
import { day, METHODS, money, pilot, pilotBestOrder, pilotCash, pilotFacts, recorded, solvePilot, type MethodKey } from "../../bridge/index.ts";
import { MoneyStage } from "../stage/MoneyStage.tsx";
import { Counter, Segmented } from "../ui.tsx";

export function Pilot() {
  const [method, setMethod] = useState<MethodKey>("matching");
  const [settledView, setSettledView] = useState(false);
  const [disputed, setDisputed] = useState<ReadonlySet<number>>(new Set());
  const results = useMemo(() => solvePilot(disputed), [disputed]);
  const best = useMemo(() => pilotBestOrder(disputed), [disputed]);
  const needed = useMemo(() => pilotCash(disputed), [disputed]);
  if (!pilot || !pilotFacts || !results || !needed) return null;
  const { scene, frame } = pilot;
  const facts = pilotFacts;
  const result = results[method];
  const toggle = (i: number) => {
    const next = new Set(disputed);
    if (!next.delete(i)) next.add(i);
    setDisputed(next);
    setSettledView(false);
  };
  const name = (key: string) => scene.actors.find((a) => a.key === key)?.name ?? key;

  return (
    <section className="pilot" aria-labelledby="pilot-title">
      <header className="section-head">
        <p className="eyebrow">The pilot case</p>
        <h2 id="pilot-title">{facts.firms} timber firms owe {money(facts.owed)} and bring {money(facts.cash)} in cash</h2>
        <p>Their accounts hold {money(facts.funds)} in all; only the {money(facts.cash)} they put into the circle can pay these invoices. Who should be paid first? Try three ways, and dispute any invoice to see the answer change.</p>
      </header>

      <div className="methods" role="group" aria-label="Method">
        {METHODS.map((m) => (
          <button key={m.key} type="button" aria-pressed={method === m.key} onClick={() => setMethod(m.key)}>
            <span>{m.long}</span>
            <strong><Counter value={results[m.key].volume} /></strong>
            <i style={{ "--share": results[m.key].volume / facts.owed } as React.CSSProperties} />
            <small>{results[m.key].settled.size} of {frame.debts.length} invoices</small>
          </button>
        ))}
      </div>

      <div className="pilot-why">
        <p>
          <b>{best >= results.matching.volume
            ? `To be fair: paying one at a time, in the right order, also reaches ${money(best)}.`
            : `Paying one at a time reaches ${money(best)} at most, even in the best order.`}</b>{" "}
          The difference is what it takes to get there.
        </p>
        <table>
          <thead><tr><th scope="col">Approach</th><th scope="col">What it takes</th><th scope="col">Settled</th></tr></thead>
          <tbody>
            <tr><th scope="row">One at a time, largest first</th><td>Each payment waits for money to arrive</td><td>{money(results.largest.volume)}</td></tr>
            <tr><th scope="row">One at a time, best order</th><td>Someone has to find the order, and each firm waits its turn</td><td>{money(best)}</td></tr>
            <tr><th scope="row">All or nothing</th><td>Every invoice clears together, or none does</td><td>{money(results.all.volume)}</td></tr>
            <tr className="ours"><th scope="row">OneStroke</th><td>Nobody finds an order or waits a turn: one round, checked by the contract. Loops settle with no cash at all</td><td>{money(results.matching.volume)}</td></tr>
            {disputed.size === 0 && (
              <tr className="ours"><th scope="row">OneStroke with advances</th><td>6,000 of funded advances unlock the rest (<a href="#/story/B4">story B4</a>). Lent to firms paying one at a time, the same 6,000 clears them too</td><td>{money(facts.owed)}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="cash-card">
        <p><b>Cash needed</b>, starting from nothing, each firm putting in only what it has to, when it has to.</p>
        <table className="cash-table">
          <thead><tr><th scope="col">To clear</th><th scope="col">One by one</th><th scope="col">With netting</th></tr></thead>
          <tbody>
            {[{ label: "What one round settles", ...needed.round }, { label: disputed.size ? "Every undisputed invoice" : "All the invoices", ...needed.all }].map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}<small>{money(row.volume)} of invoices</small></th>
                <td>{row.oneByOne === undefined ? "Too large to compute here" : money(row.oneByOne)}</td>
                <td>{money(row.netting)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="footnote">
          {needed.all.oneByOne === needed.all.netting
            ? `Clearing ${disputed.size ? "every undisputed invoice" : "everything"} takes the same ${money(needed.all.netting)} either way: advances are not a specific advantage. `
            : ""}
          The saving comes from loops; netting settles debts, it does not create cash. A recorded debt can be settled
          in the next round, even before it is due.
        </p>
      </div>

      <div className="pilot-grid">
        <div>
          <Segmented label="Before or after" value={settledView ? "after" : "before"} onChange={(v) => setSettledView(v === "after")}
            options={[{ key: "before", label: "Open invoices" }, { key: "after", label: "After settling" }]} />
          <MoneyStage scene={scene} frame={settledView ? result.after : frame}
            event={{ key: `${settledView}:${method}:${[...disputed]}`, forward: settledView, signers: [] }} note="Computed on this device" />
        </div>
        <ul className="list invoices" aria-label="Invoices">
          {frame.debts.map((d, i) => (
            <li key={i}>
              <button type="button" className="row" aria-pressed={disputed.has(i)} onClick={() => toggle(i)}>
                <span className="row-main"><b>{name(d.from)}</b><small>owes {name(d.to)}</small></span>
                <span className="row-end">
                  <strong className="figure">{money(d.amount)}</strong>
                  <span className={`pill ${disputed.has(i) ? "pill-bad" : result.settled.has(i) ? "pill-ok" : "pill-wait"}`}>
                    {disputed.has(i) ? "Disputed" : result.settled.has(i) ? "Would settle (computed)" : "Left pending"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="footnote">Invoices read from recorded run B3, {day(recorded.date)}. Results computed on this device. Tap an invoice to dispute it.</p>
      <p className="pilot-links">
        <a className="button button-tinted" href="#/story/B3">Watch it settle on chain</a>
        <a className="button button-plain" href="#/story/B4">Then unlock the rest with advances</a>
      </p>
    </section>
  );
}
