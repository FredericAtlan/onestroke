// The business value, first: what the netting round of the recorded pilot changes in cash needed.
import { money, pilotCash } from "../../bridge/index.ts";

// Nothing disputed: the figures of the recorded invoices, computed once.
const FACTS = pilotCash(new Set());

export function Changes() {
  const { round, all } = FACTS ?? {};
  if (!round || !all || round.oneByOne === undefined || all.oneByOne === undefined) return null;
  const rows = [
    { label: "With netting", value: money(round.netting), share: round.netting / round.oneByOne, ours: true },
    { label: "Paying one by one", value: `${money(round.oneByOne)}+`, share: 1, ours: false },
  ];
  return (
    <section className="changes" aria-labelledby="changes-title">
      <h2 className="eyebrow" id="changes-title">What it changes</h2>
      <p className="changes-lead">
        In our constructed example, <b>{money(round.volume)}</b> of invoices clear with <b>{money(round.netting)}</b> of
        cash, instead of at least <b>{money(round.oneByOne)}</b> paying one by one.
      </p>
      <dl className="changes-bars">
        {rows.map((r) => (
          <div key={r.label} className={r.ours ? "ours" : undefined}>
            <dt>{r.label}</dt>
            <dd><span aria-hidden="true"><i style={{ width: `${r.share * 100}%` }} /></span><b>{r.value}</b></dd>
          </div>
        ))}
      </dl>
      <p className="footnote">
        The saving comes from loops: without one there is none, and clearing all {money(all.volume)} takes{" "}
        {all.netting === all.oneByOne ? `${money(all.netting)} either way` : `${money(all.netting)} netted, ${money(all.oneByOne)} one by one`}.{" "}
        <a href="#/build/circle">Try your own invoices</a>
      </p>
    </section>
  );
}
