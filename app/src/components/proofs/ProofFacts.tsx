import { medianFee } from "../../bridge/index.ts";
import { Icon } from "../icons.tsx";
import "./facts.css";

const LIMIT = 400; // million instructions allowed per transaction

// Measured locally on the compiled contracts (contracts/*/tests, README).
const MEASURED = [
  { what: "Finalise a round", size: "64 debts · 64 members · 32 credit lines", used: 50.8, label: "≈ 50.8 M" },
  { what: "Heaviest netting call: a close that settles everything", size: "64 debts · 64 members · 32 credit lines", used: 56.4, label: "≈ 56.4 M" },
  { what: "Sign a staged worksite plan", size: "16 stages, the maximum", used: 160, label: "≈ 160 M" },
];

// The dearest of the demo story's transactions: the netting settlement (deployments/PROOFS.md).
const DEAREST = { xlm: "2.11", tx: "93fc8b52a4c0a01c6dbf140033aa5103538dc6934a288cc9c04f04c7bd906d1d" };

const SOLVED = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
const GIVEN = new Set([0, 5, 11, 14]);

function Sudoku({ solved }: { solved: boolean }) {
  return (
    <div className={`sudoku ${solved ? "is-solved" : ""}`} aria-hidden="true">
      {SOLVED.map((n, i) => (
        <span key={i} className={GIVEN.has(i) ? "given" : ""}>{solved || GIVEN.has(i) ? n : "?"}</span>
      ))}
    </div>
  );
}

export function Scale() {
  return (
    <section className="block" aria-labelledby="scale-title">
      <h2 className="section-title" id="scale-title">Scaling up<small>Worst cases</small></h2>

      <div className="sudoku-pair">
        <article className="fact-card">
          <Sudoku solved={false} />
          <div>
            <h3>Finding is hard</h3>
            <p>Like a Sudoku, the search for which debts to settle runs <b>off chain</b>, in a matching program the contract does not trust.</p>
          </div>
        </article>
        <article className="fact-card">
          <Sudoku solved />
          <div>
            <h3>Checking is quick</h3>
            <p><b>The contract</b> only verifies the filled grid: no balance below zero, each debt paid whole or not at all.</p>
          </div>
        </article>
      </div>

      <ul className="list meters">
        {MEASURED.map((m) => {
          const share = Math.round((m.used / LIMIT) * 100);
          return (
            <li key={m.what}>
              <div className="meter-head">
                <span className="row-main"><b>{m.what}</b><small>{m.size}</small></span>
                <span className="meter-value"><b>{m.label}</b><small>{share}% of the limit</small></span>
              </div>
              <div className="meter" aria-hidden="true"><i style={{ width: `${share}%` }} /></div>
            </li>
          );
        })}
      </ul>
      <p className="footnote">Instructions out of the {LIMIT} M allowed per transaction, measured locally on the compiled contracts, not on the network.</p>

      <p className="fact-note">
        <b>4,000</b>
        <span>small random networks on which the exact matching program was compared with an exhaustive search.</span>
      </p>
      <p className="footnote">A circle stops at 64 members and 64 open debts; nothing nets across circles.</p>
    </section>
  );
}

const REASONS = [
  { icon: "shield", title: "Only the contract holds the deposits", text: "No intermediary holds the money or can redirect it. The site manager judges the work and never receives it." },
  { icon: "link", title: "A public rule, open proposals", text: "Anyone can read the rule and propose a settlement; only a strictly better valid one replaces another. Today only our own matching program runs." },
  { icon: "check", title: "Settlement is all or nothing", text: "The settled invoices and the advances they draw move together, in one transaction." },
] as const;

export function Why() {
  return (
    <section className="block" aria-labelledby="why-title">
      <h2 className="section-title" id="why-title">Why no central intermediary</h2>
      <ol className="reasons">
        {REASONS.map((r) => (
          <li key={r.title} className="fact-card">
            <span className="reason-icon"><Icon name={r.icon} size={18} /></span>
            <h3>{r.title}</h3>
            <p>{r.text}</p>
          </li>
        ))}
      </ol>
      <p className="footnote">Banks already net between many parties; what differs here is who has to be trusted. The circle manager and the token issuer keep real powers, and the contracts have not been audited.</p>
    </section>
  );
}

export function Fees() {
  return (
    <section className="block" aria-labelledby="fees-title">
      <h2 className="section-title" id="fees-title">Fees actually paid<small>Testnet</small></h2>
      <div className="fees">
        <div className="fact-card">
          <small>Median</small>
          <b>≈ {medianFee.xlm.toFixed(3)} XLM</b>
          <p>Over the {medianFee.count} transactions of the demo story.</p>
        </div>
        <div className="fact-card">
          <small>Highest</small>
          <b>{DEAREST.xlm} XLM</b>
          <p>The netting settlement itself.</p>
          <a href={`https://stellar.expert/explorer/testnet/tx/${DEAREST.tx}`} target="_blank" rel="noreferrer">Transaction <Icon name="link" size={13} /></a>
        </div>
      </div>
    </section>
  );
}
