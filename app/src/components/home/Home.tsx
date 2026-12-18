import { GROUPS, medianFee, passedCount, recorded, stories, day, duration } from "../../bridge/index.ts";
import { Icon } from "../icons.tsx";
import { Disclaimer, reducedMotion } from "../ui.tsx";
import { HeroStroke } from "./HeroStroke.tsx";
import { Pilot } from "./Pilot.tsx";
import { Spark } from "./Spark.tsx";

export function Home() {
  return (
    <div className="page home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Invoices and worksite payments on Stellar</p>
          <h1>Approve once. <em>Settle in one stroke.</em></h1>
          <p className="lead">
            Work approved, the owner owes the builder, and that debt cancels against the ones behind it, all in one
            transaction. OneStroke holds worksite money safely, so far less cash has to move.
          </p>
          <div className="cta">
            <button type="button" className="button button-primary" onClick={() => document.getElementById("spark")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" })}>
              <Icon name="bolt" size={18} />See it in 30 seconds
            </button>
            <a className="button button-tinted" href="#/stories"><Icon name="play" size={18} />Explore all stories</a>
            <a className="button button-tinted" href="#/replay"><Icon name="bolt" size={18} />Replay all on Stellar</a>
            <a className="button button-tinted" href="#/faceid"><Icon name="shield" size={18} />Sign with Face ID</a>
            <a className="button button-tinted" href="#/deposit"><Icon name="link" size={18} />Test with your wallet</a>
            <a className="button button-plain" href="#/proofs">Judge in 5 minutes <Icon name="chevron" size={15} /></a>
          </div>
          <Disclaimer />
        </div>
        <HeroStroke />
      </section>

      <Spark />

      <dl className="who">
        <div><dt>Who uses it</dt><dd>Builders, their suppliers and the people who hire them.</dd></div>
        <div><dt>Why now</dt><dd>One late payment blocks every company further down the chain.</dd></div>
        <div><dt>Why Stellar</dt><dd>Many parties settle in seconds, for a median network fee of {medianFee.xlm.toFixed(3)} XLM in our test transactions, with every rule checked by the contract.</dd></div>
      </dl>

      <Pilot />

      <section className="tour" aria-labelledby="tour-title">
        <header className="section-head">
          <p className="eyebrow">Every case, not only the happy one</p>
          <h2 id="tour-title">{stories.length} stories you can watch, audit and replay</h2>
          {recorded.reports.length > 0 && (
            <p>Our run of {day(recorded.date)}: {passedCount} of {stories.length} ended as expected, {recorded.transactions} transactions in {duration(recorded.seconds)}.</p>
          )}
        </header>
        <div className="tour-grid">
          {GROUPS.map((g) => {
            const inside = stories.filter((s) => s.group === g.key);
            return (
              <a key={g.key} href={`#/stories/${g.key}`} className={`tour-card tour-${g.key}`}>
                <strong>{inside.length}</strong>
                <b>{g.label}</b>
                <span>{g.hint}</span>
              </a>
            );
          })}
          <a href="#/build" className="tour-card tour-build">
            <strong><Icon name="build" size={30} /></strong>
            <b>Build your own</b>
            <span>Your terms, your circle</span>
          </a>
        </div>
      </section>
    </div>
  );
}
