import { money, roleName, signed, type Frame, type Run, type Scene } from "../../bridge/index.ts";
import { Avatar } from "../stage/Avatar.tsx";
import { Counter, UnitNote } from "../ui.tsx";

/** One line per person: what they have after the step, and how it changed. */
export function MoneyList({ scene, frame, before }: { scene: Scene; frame?: Frame; before?: Frame }) {
  const people = scene.actors.filter((a) => a.kind === "money");
  return (
    <section className="block">
      <h2 className="section-title">Money after this step</h2>
      <ul className="list">
        {people.map((actor) => {
          const h = frame?.holdings[actor.key];
          const delta = h && before?.holdings[actor.key] ? h.total - before.holdings[actor.key]!.total : 0;
          return (
            <li key={actor.key} className="row">
              <Avatar look={actor.look} size={32} />
              <span className="row-main">
                <b>{actor.name}</b>
                {!!h?.inCircle && <small>{money(h.inCircle)} of it inside the circle</small>}
              </span>
              <span className="row-end">
                <strong className="figure">{h ? <Counter value={h.total} /> : "—"}</strong>
                {Math.abs(delta) > 1e-6 && <small className={delta > 0 ? "up" : "down"}>({signed(delta)})</small>}
              </span>
            </li>
          );
        })}
        {!!frame?.held && <li className="row"><span className="swatch swatch-gold" /><span className="row-main"><b>Held safely</b></span><strong className="figure"><Counter value={frame.held} /></strong></li>}
        {!!frame?.fund && <li className="row"><span className="swatch" /><span className="row-main"><b>Guarantee fund</b></span><strong className="figure"><Counter value={frame.fund} /></strong></li>}
      </ul>
      {!frame && <p className="footnote">Amounts appear once the accounts have been read from the chain.</p>}
      <UnitNote />
    </section>
  );
}

/** Who owes whom, and what became of each invoice so far. */
export function DebtTable({ scene, run, played }: { scene: Scene; run: Run; played: number }) {
  const frames = [run.start, ...run.beats.slice(0, played).map((b) => b.after)].filter((f): f is Frame => !!f);
  const now = frames[frames.length - 1];
  const seen = new Map<string, { from: string; to: string; amount: number; most: number }>();
  for (const frame of frames) {
    const count = new Map<string, number>();
    for (const d of frame.debts) {
      const key = `${d.from}>${d.to}>${d.amount}`;
      const n = (count.get(key) ?? 0) + 1;
      count.set(key, n);
      seen.set(`${key}#${n}`, { ...d, most: n });
    }
  }
  if (!seen.size || !now) return null;
  const open = [...now.debts];
  const rows = [...seen.entries()].map(([key, d]) => {
    const at = open.findIndex((o) => o.from === d.from && o.to === d.to && o.amount === d.amount);
    if (at >= 0) open.splice(at, 1);
    return { key, ...d, open: at >= 0 };
  });
  const name = (k: string) => scene.actors.find((a) => a.key === k)?.name ?? roleName(k);
  return (
    <section className="block">
      <h2 className="section-title">Who owes whom</h2>
      <ul className="list">
        <li className="row row-head"><span className="row-main">Invoice</span><span>Before</span><span>Now</span></li>
        {rows.map((r) => (
          <li key={r.key} className="row">
            <span className="row-main"><b>{name(r.from)}</b><small>owes {name(r.to)}</small></span>
            <span className="figure">{money(r.amount)}</span>
            <span className={`pill ${r.open ? "pill-wait" : "pill-ok"}`}>{r.open ? "Open" : "Settled"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
