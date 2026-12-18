// The solver duel: a simple greedy program against the exact solver, on the recorded timber invoices.
import { useMemo } from "react";
import { day, findScenario, money, plain, recorded, sceneOf } from "../../bridge/index.ts";
import { duelOf, insolventOf, roundOf, type Entry } from "../../bridge/duel.ts";
import { Icon } from "../icons.tsx";
import { Disclaimer, UnitNote } from "../ui.tsx";
import "./duel.css";

/** Names of the characters of a scenario. */
function namesOf(id: string) {
  const scenario = findScenario(id);
  const actors = scenario ? sceneOf(scenario).actors : [];
  return (key: string) => actors.find((a) => a.key === key)?.name ?? key;
}

export function Duel() {
  const duel = useMemo(() => duelOf(recorded.byId.get("B3")), []);
  if (!duel) return <div className="page"><h1 className="large-title">Matching duel</h1><p className="lead">No recorded run matches the current contracts.</p></div>;
  const name = namesOf("B3");
  const { greedy, exact, invoices, owed, bestOrder } = duel;
  const held = Object.values(duel.cash).reduce((t, v) => t + v, 0);

  return (
    <div className="page duel">
      <a className="back" href="#/story/B3"><Icon name="back" size={18} />Timber story</a>
      <p className="eyebrow">Matching duel · story B3</p>
      <h1 className="large-title">Same invoices, two matching programs</h1>
      <p className="lead">{money(owed)} of invoices, {money(held)} of cash. Both programs run now, in your browser. The contract keeps the proposal with the strictly better score.</p>
      <p className="callout">
        <b>Who is playing.</b> The contract lets any address propose a settlement while a round is open, and trusts none of them.
        No outside program competes today: we wrote both programs, and we play this duel ourselves.
      </p>

      <div className="duel-board">
        <Side title="Simple greedy" how="Takes the largest invoice first, keeps it if everyone stays solvent." entry={greedy} owed={owed} size={invoices.length} />
        <Side title="Exact search" how={exact.optimal ? "Searches the sets of invoices: its search completed, so no better set exists." : "Searches the sets of invoices, stopped by its time limit."}
          entry={exact} owed={owed} size={invoices.length} wins={exact.score > greedy.score} />
      </div>

      <ul className="list duel-invoices" aria-label="Which invoices each program pays">
        <li className="row row-head" aria-hidden="true"><span className="row-main">Invoice</span><span className="duel-col">Greedy</span><span className="duel-col">Exact</span></li>
        {invoices.map((d, i) => (
          <li key={i} className="row">
            <span className="row-main"><b className="figure">{money(d.amount)}</b><small>{name(d.debtor)} owes {name(d.creditor)}</small></span>
            <Mark who="Greedy" paid={greedy.paid.includes(i)} />
            <Mark who="Exact" paid={exact.paid.includes(i)} />
          </li>
        ))}
      </ul>
      <p className="footnote">Invoices and cash read from recorded run B3, {day(recorded.date)}. Score: each amount times its weight, 4 for a new invoice, more once it is late.</p>
      <p className="callout">
        The winning set is settled whole, in a single transaction.{" "}
        {bestOrder >= exact.volume
          ? <>To be fair: on B3, paying one invoice at a time in the right order also reaches {money(bestOrder)}. Someone then has to find that order, and each firm waits its turn.</>
          : <>Paying one invoice at a time reaches {money(bestOrder)} at most, even in the best order.</>}
      </p>

      <RecordedRound />
      <Refusal />

      <section className="block">
        <h2 className="section-title">Be the bot</h2>
        <ul className="list">
          <li>
            <a className="row" href="#/story/D4/run">
              <span className="row-main"><b>Call execute yourself</b><small>Another part of OneStroke: a construction job, not a netting round. Play it up to the release, then send the public call from a new test account.</small></span>
              <Icon name="chevron" size={15} />
            </a>
          </li>
        </ul>
      </section>

      <UnitNote />
      <Disclaimer />
    </div>
  );
}

function Side({ title, how, entry, owed, size, wins }: { title: string; how: string; entry: Entry; owed: number; size: number; wins?: boolean }) {
  return (
    <section className={`duel-side ${wins ? "duel-wins" : ""}`} aria-label={title}>
      <header><h2>{title}</h2>{wins && <span className="pill pill-ok">Better score</span>}</header>
      <p>{how}</p>
      <strong>{money(entry.volume)}</strong>
      <i style={{ "--share": entry.volume / owed } as React.CSSProperties} />
      <small>{entry.paid.length} of {size} invoices · score {money(entry.score)}</small>
    </section>
  );
}

function Mark({ who, paid }: { who: string; paid: boolean }) {
  return (
    <span className={`duel-col duel-mark ${paid ? "paid" : ""}`}>
      {paid ? <Icon name="check" size={15} /> : <span aria-hidden="true">–</span>}
      <span className="sr-only">{who}: {paid ? "paid" : "left open"}</span>
    </span>
  );
}

/** Story B8: the two proposals really sent to the contract. */
function RecordedRound() {
  const round = roundOf(recorded.byId.get("B8"));
  if (!round.length) return null;
  return (
    <section className="block">
      <h2 className="section-title">The same duel on testnet <small>Recorded, story B8</small></h2>
      <ol className="list">
        {round.map((r) => (
          <li key={r.index} className="row">
            <span className="row-main"><b>{plain(r.label)}</b>{r.refusal && <small>{plain(r.refusal.message)} {r.url ? "" : "Refused at simulation: no transaction."}</small>}</span>
            {r.url
              ? <a className="duel-proof" href={r.url} target="_blank" rel="noreferrer">Proof <Icon name="link" size={13} /></a>
              : <span className="pill pill-bad">Refused</span>}
          </li>
        ))}
      </ol>
      <p className="footnote">Both accounts that proposed were ours. <a href="#/story/B8">Replay it yourself</a></p>
    </section>
  );
}

/** Story B7: a proposal nobody can pay for. */
function Refusal() {
  const refused = useMemo(() => insolventOf(recorded.byId.get("B7")), []);
  if (!refused) return null;
  const name = namesOf("B7");
  return (
    <section className="block">
      <h2 className="section-title">A proposal nobody can pay <small>Story B7</small></h2>
      <ul className="list">
        {refused.invoices.map((d, i) => (
          <li key={i} className="row">
            <span className="row-main"><b className="figure">{money(d.amount)}</b><small>{name(d.debtor)} owes {name(d.creditor)}</small></span>
            <span className="pill pill-wait">Proposed</span>
          </li>
        ))}
        <li className="row">
          <span className="row-main">
            <b>{refused.solvent ? "Checked here: payable" : "Checked here: not payable"}</b>
            {refused.short.map((s) => <small key={s.member}>{name(s.member)} holds {money(refused.cash[s.member] ?? 0)} and would be {money(s.missing)} short.</small>)}
          </span>
          {!refused.solvent && <span className="pill pill-bad">Refused</span>}
        </li>
        <li className="row">
          <span className="row-main">
            <b>The contract’s answer</b>
            <small>{refused.refusal.message} {refused.refusalUrl ? "" : "Refused at simulation: no transaction, nothing moved."}</small>
          </span>
          {refused.refusalUrl && <a className="duel-proof" href={refused.refusalUrl} target="_blank" rel="noreferrer">Proof <Icon name="link" size={13} /></a>}
        </li>
        <li className="row">
          <span className="row-main"><b>What can be paid: {money(refused.payable.volume)}</b><small>Proposed instead, then settled.</small></span>
          {refused.settledUrl && <a className="duel-proof" href={refused.settledUrl} target="_blank" rel="noreferrer">Proof <Icon name="link" size={13} /></a>}
        </li>
      </ul>
      <p className="footnote"><a href="#/story/B7">Replay it yourself</a></p>
    </section>
  );
}
