import { GROUPS, medianFee, passedCount, recorded, stories, day, duration } from "../../bridge/index.ts";
import { Icon } from "../icons.tsx";
import { Disclaimer, reducedMotion, SourceLink } from "../ui.tsx";
import { Changes } from "./Changes.tsx";
import { HeroStroke } from "./HeroStroke.tsx";
import { Pilot } from "./Pilot.tsx";
import { Spark } from "./Spark.tsx";

/** Brings the scene on screen and plays it: the button says what will be seen. */
function seeIt() {
  document.querySelector(".spark-stage")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" });
  const go = document.querySelector<HTMLButtonElement>(".spark-go");
  go?.focus({ preventScroll: true });
  go?.click();
}

const MORE = [
  { href: "#/stories", icon: "play", label: "Explore all stories" },
  { href: "#/replay", icon: "bolt", label: "Replay all on Stellar" },
  { href: "#/faceid", icon: "shield", label: "Sign with Face ID" },
  { href: "#/deposit", icon: "link", label: "Test with your wallet" },
] as const;

export function Home() {
  return (
    <div className="page home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Invoices and worksite payments on Stellar</p>
          <h1>Approve once. <em>Settle in one stroke.</em></h1>
          <Changes />
          <p className="lead">
            Work approved, the owner owes the builder, and that debt cancels against the ones behind it, all in one
            transaction. Money for a job can also be held by a contract until the work is judged: reserved, not yet
            earned.
          </p>
          <div className="ctas">
            <div className="cta">
              <button type="button" className="button button-primary" onClick={seeIt}>
                <Icon name="bolt" size={18} />See it in 30 seconds
              </button>
              <a className="button button-tinted" href="#/proofs">Judge in 5 minutes <Icon name="chevron" size={15} /></a>
            </div>
            <nav className="cta-more" aria-label="Try it">
              {MORE.map((m) => (
                <a key={m.href} className="button button-tinted" href={m.href}>
                  <Icon name={m.icon} size={18} />
                  <span>{m.label}</span>
                  <Icon name="chevron" size={15} />
                </a>
              ))}
            </nav>
          </div>
          <Disclaimer />
          <SourceLink look="button-plain button-small" />
        </div>
        <HeroStroke />
      </section>

      <Spark />

      <dl className="who">
        <div><dt>Who it is for</dt><dd>Builders, their suppliers and the people who hire them. A prototype: nobody uses it yet.</dd></div>
        <div><dt>Why now</dt><dd>One late payment can block every company further down the chain.</dd></div>
        <div><dt>Why Stellar</dt><dd>Many parties settle in seconds, with every rule checked by the contract. Network fees in our tests: a median of {medianFee.xlm.toFixed(3)} XLM a transaction, more for a settlement, up to 2.15 XLM.</dd></div>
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

      <div className="home-source"><SourceLink /></div>
    </div>
  );
}
