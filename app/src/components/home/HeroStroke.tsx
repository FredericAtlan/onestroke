// The signature: one payment, then one netting transaction clears every invoice of the chain at the
// same instant. Figures come from the recorded story L1.
import { useEffect, useState } from "react";
import { day, money, recorded } from "../../bridge/index.ts";
import { Avatar } from "../stage/Avatar.tsx";
import { Counter, reducedMotion } from "../ui.tsx";

const NODES = [
  { key: "owner", name: "Owner", look: "owner", x: 70, y: 172, label: 56 },
  { key: "artisan", name: "Builder", look: "artisan", x: 210, y: 84, label: -48 },
  { key: "sawmill", name: "Sawmill", look: "sawmill", x: 350, y: 172, label: 56 },
  { key: "haulier", name: "Haulier", look: "haulier", x: 210, y: 252, label: 56 },
] as const;

function facts() {
  const report = recorded.byId.get("L1");
  if (!report?.start) return;
  const debts = [...report.results].sort((a, b) => b.debts.length - a.debts.length)[0]!.debts;
  const end = report.results[report.results.length - 1]!;
  const paid = (end.balances.haulier ?? 0) - (report.start.balances.haulier ?? 0);
  const round = report.results.find((r) => r.fn === "close_round")?.url;
  return { amounts: NODES.slice(0, 3).map((n) => debts.find((d) => d.debtor === n.key)?.amount ?? 0), paid, cleared: debts.reduce((t, d) => t + d.amount, 0), count: debts.length, round };
}
const DATA = facts();

// Three distinct moments: the approval, the deposit of the owner, then the netting transaction.
const CAPTIONS = [
  "A sawmill waits for the builder. A haulier waits for the sawmill.",
  "The work is approved: the owner now owes the builder.",
  "The owner pays in once.",
  "One transaction, all at once: every invoice is cleared and the haulier is paid.",
];
const HOLD = [1600, 1700, 1400, 4200];
const LAST = CAPTIONS.length - 1;

/** The invoice between a company and the next. */
const leg = (i: number) => ({ a: NODES[i]!, b: NODES[i + 1]! });
const pathOf = (i: number) => {
  const { a, b } = leg(i);
  return `M${a.x} ${a.y} L${b.x} ${b.y}`;
};

export function HeroStroke() {
  const [phase, setPhase] = useState(() => (reducedMotion() ? LAST : 0));
  const [still, setStill] = useState(reducedMotion);

  useEffect(() => {
    if (still) return;
    const timer = setTimeout(() => setPhase((p) => (p + 1) % CAPTIONS.length), HOLD[phase]);
    return () => clearTimeout(timer);
  }, [phase, still]);

  if (!DATA) return null;
  const cleared = phase === LAST ? 3 : 0;

  return (
    <figure className="hero-stage">
      <svg viewBox="0 12 420 300" role="img" aria-label={`One transaction clears ${DATA.count} invoices worth ${money(DATA.cleared)} along a chain of four companies.`}>
        <defs>
          <radialGradient id="ball"><stop offset="0" stopColor="#fff6d1" /><stop offset=".55" stopColor="#ffcf4a" /><stop offset="1" stopColor="#f59f00" /></radialGradient>
        </defs>
        {[0, 1, 2].map((i) => {
          const done = i < cleared;
          const { a, b } = leg(i);
          const born = i > 0 || phase > 0;
          return (
            <g key={i} className={`hero-debt ${done ? "done" : ""} ${born ? "born" : ""}`}>
              <path d={pathOf(i)} pathLength={1} />
              <g transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2})`}>
                <rect x="-33" y="-13" width="66" height="26" rx="13" />
                <text textAnchor="middle" dominantBaseline="central">{done ? "✓ paid" : money(DATA.amounts[i]!)}</text>
              </g>
            </g>
          );
        })}
        {NODES.map((n, i) => {
          const lit = phase === LAST || (phase === 2 && i === 0);
          return (
            <g key={n.key} className={`hero-node ${lit ? "lit" : ""}`} transform={`translate(${n.x} ${n.y})`}>
              <circle className="hero-halo" r="39" />
              <svg x="-30" y="-30" width="60" height="60" viewBox="0 0 60 60"><Avatar look={n.look} size={60} /></svg>
              <text y={n.label} textAnchor="middle">{n.name}</text>
            </g>
          );
        })}
        {/* The money: in the hands of the owner when they pay in, of the haulier once the round is done. */}
        {phase >= 2 && (
          <g key={`coin-${phase}`} transform={`translate(${NODES[phase === LAST ? 3 : 0].x + 30} ${NODES[phase === LAST ? 3 : 0].y - 26})`}>
            <g className="hero-ball">
              <circle r="17" className="hero-glow" />
              <circle r="11" fill="url(#ball)" />
            </g>
          </g>
        )}
      </svg>
      <figcaption>
        <p className="hero-caption" key={phase}>
          {CAPTIONS[phase]}
          {phase === LAST && DATA.round && <> <a href={DATA.round} target="_blank" rel="noreferrer">See the transaction</a></>}
        </p>
        <p className="hero-score">
          <span><b><Counter value={phase >= 2 ? DATA.paid : 0} /></b> brought in</span>
          <span><b><Counter value={DATA.amounts.slice(0, cleared).reduce((t, a) => t + a, 0)} /></b> of invoices cleared</span>
        </p>
        <p className="hero-source">
          <a href="#/story/L1">Recorded testnet run L1, {day(recorded.date)}</a>
          <button type="button" onClick={() => { setStill(!still); setPhase(still ? 0 : LAST); }}>{still ? "Play animation" : "Pause"}</button>
        </p>
      </figcaption>
    </figure>
  );
}
