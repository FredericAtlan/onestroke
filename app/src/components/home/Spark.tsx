// The product in half a minute. It plays recorded testnet runs; every figure comes from them.
// What is one transaction happens at one instant: a netting round settles all its invoices and
// moves the money together. Only distinct transactions are shown one after the other.
import { useEffect, useState } from "react";
import { day, medianFee, money, nettingCash, spark, type Lane } from "../../bridge/index.ts";
import { Icon } from "../icons.tsx";
import { reducedMotion } from "../ui.tsx";

const BEAT = 900;
/** Before the circle: the approval, the deposit of the owner, the round of the building site. */
const SITE_BEATS = 3;

function Tile({ from, to, amount, state, note }: { from: string; to: string; amount: number; state: "open" | "done" | "left" | "idle"; note?: string }) {
  return (
    <li className={`bill bill-${state}`}>
      <span className="bill-who">{from} <span className="sr-only">owes </span><Icon name="chevron" size={12} /> {to}</span>
      <b>{money(amount)}</b>
      <small>{note ?? (state === "done" ? "Cleared" : state === "left" ? "Still open" : "Unpaid")}</small>
    </li>
  );
}

/** One transaction of the recording, with its proof. */
function Tx({ done, url, children }: { done: boolean; url: string; children: React.ReactNode }) {
  return (
    <li className={done ? "spark-tx done" : "spark-tx"}>
      <Icon name="check" size={13} />
      <span>{children}</span>
      {done && <a href={url} target="_blank" rel="noreferrer">Transaction <Icon name="link" size={12} /></a>}
    </li>
  );
}

export function Spark() {
  const [advance, setAdvance] = useState(false);
  const [cheating, setCheating] = useState(false);
  /** How many beats have been played; 0 before the approval. */
  const [step, setStep] = useState(0);
  const circle: Lane | undefined = advance ? spark?.funded : spark?.circle;
  const last = circle ? (cheating ? 1 : SITE_BEATS + circle.rounds.length) : 0;
  const playing = step > 0 && step < last;

  useEffect(() => {
    if (!playing) return;
    if (reducedMotion()) return setStep(last);
    const timer = setTimeout(() => setStep((s) => s + 1), BEAT);
    return () => clearTimeout(timer);
  }, [playing, step, last]);

  if (!spark || !circle) return null;
  const { chain, cheat, site } = spark;
  const approved = !cheating && step >= 1;
  const paidIn = !cheating && step >= 2;
  const chainDone = !cheating && step >= SITE_BEATS;
  const rounds = cheating ? 0 : Math.max(0, step - SITE_BEATS);
  const over = !cheating && step >= last;
  const refused = cheating && step >= 1;

  const stateOf = (round: number, gone: number) =>
    !approved ? "idle" : round >= 0 && round < gone ? "done" : over ? "left" : "open";
  const sumOf = (lane: Lane, gone: number) => lane.invoices.reduce((t, d) => t + (d.round >= 0 && d.round < gone ? d.amount : 0), 0);
  const chainGone = chainDone ? chain.rounds.length : 0;
  const chainCleared = sumOf(chain, chainGone);
  const circleCleared = sumOf(circle, rounds);
  // What netting requires to clear what has been cleared so far: each company's net payment.
  const chainCash = nettingCash(chain.invoices.filter((d) => d.round >= 0 && d.round < chainGone));
  const circleCash = nettingCash(circle.invoices.filter((d) => d.round >= 0 && d.round < rounds));
  const stillOpen = circle.invoices.reduce((t, d) => t + (d.round < 0 ? d.amount : 0), 0);

  const fees = cheating ? cheat.fees : chain.fees === undefined || circle.fees === undefined ? undefined : chain.fees + circle.fees;
  const transactions = cheating ? cheat.transactions : chain.transactions + circle.transactions;

  const main = () => {
    // Still focusable while it plays, so that the keyboard keeps its place.
    if (playing && !cheating) return;
    if (cheating) {
      // Back to the honest run means playing it, not an empty scene.
      setCheating(false);
    }
    setStep(1);
  };
  const toggleAdvance = () => {
    setAdvance(!advance);
    setCheating(false);
    // Already approved: only the rounds of the circle are played again.
    setStep(step > 0 && !cheating ? SITE_BEATS : 0);
  };
  const toggleCheat = () => {
    // One scene at a time: the refused attempt has no financier in it.
    if (!cheating) setAdvance(false);
    setCheating(!cheating);
    setStep(cheating ? 0 : 1);
  };

  return (
    <section className="spark" id="spark" aria-labelledby="spark-title">
      <header className="section-head">
        <p className="eyebrow">See it in 30 seconds</p>
        <h2 id="spark-title">Approve the work. The invoices behind it clear together.</h2>
        <p>
          Approved work becomes a debt, and debts that loop cancel each other in one transaction: only the differences
          take cash. A recorded debt can be settled in the next round, even before it is due.
        </p>
      </header>

      <div className="stage spark-stage">
        <div className="spark-actions">
          <button type="button" className="button button-primary spark-go" onClick={main} aria-disabled={playing && !cheating}>
            <Icon name={cheating || over ? "restart" : "check"} size={18} />
            {cheating ? "Back to the honest run" : over ? "Play it again" : "Approve the work"}
          </button>
          <div className="spark-toggles">
            <button type="button" aria-pressed={advance} onClick={toggleAdvance}>+{money(spark.advance)} advance from a financier</button>
            <button type="button" aria-pressed={cheating} onClick={toggleCheat}>Try to cheat</button>
          </div>
        </div>

        <p className="sr-only" role="status">{refused ? "Refused. Nothing moved." : over ? "Done. Invoices cleared." : ""}</p>

        <dl className="spark-counters" aria-live="polite">
          <div>
            <dt>Invoices cleared</dt>
            <dd>{money(chainCleared + circleCleared)}</dd>
            <dd className="spark-sub">{money(chainCleared)} chain + {money(circleCleared)} circle</dd>
          </div>
          <div>
            <dt>Cash needed</dt>
            <dd>{money(chainCash + circleCash)}</dd>
            <dd className="spark-sub">{money(chainCash)} chain + {money(circleCash)} circle</dd>
            {!cheating && (
              <dd className="spark-sub">
                Deposited: {money(chain.deposited + circle.deposited)}{advance ? ` + ${money(spark.advance)} advanced` : ""}
              </dd>
            )}
          </div>
          <div>
            <dt>Stellar fees paid</dt>
            <dd>{fees === undefined ? "—" : fees.toFixed(2)} <span>XLM</span></dd>
            <dd className="spark-sub">{transactions} transactions of {cheating ? "this run" : "these runs"}{spark.secondsPerStep ? `, about ${spark.secondsPerStep} s each` : ""}</dd>
            <dd className="spark-sub">Median in our tests: {medianFee.xlm.toFixed(3)}</dd>
          </div>
        </dl>

        <div className="spark-lane">
          <h3>From the building site to its suppliers</h3>
          {cheating ? (
            <ul className="bills">
              <li className={`bill bill-held ${refused ? "bill-refused" : ""}`}>
                <span className="bill-who">Held safely for the builder</span>
                <b>{money(cheat.held)}</b>
                <small>{refused ? "Refused. Nothing moved." : "A fake site manager tries to approve…"}</small>
              </li>
            </ul>
          ) : (
            <>
              <ul className="bills">
                {chain.invoices.map((d, i) => (
                  <Tile key={i} {...d} state={stateOf(d.round, chainGone)}
                    note={i === 0 && !approved ? "Work to approve: not a debt yet" : undefined} />
                ))}
              </ul>
              <ol className="spark-txs">
                <Tx done={approved} url={site.approval}>Work approved: the debt exists</Tx>
                <Tx done={paidIn} url={site.deposit}>The owner pays in {money(chain.moved)}</Tx>
                <Tx done={chainDone} url={chain.rounds[0]!.url}><b>One transaction, all at once</b>: {chain.invoices.length} invoices</Tx>
              </ol>
            </>
          )}
        </div>

        <div className={`spark-lane ${cheating ? "spark-dim" : ""}`}>
          <h3>A circle of timber firms{advance ? `, with a ${money(spark.advance)} advance` : ""}</h3>
          <ul className="bills bills-circle">
            {circle.invoices.map((d, i) => <Tile key={i} {...d} state={cheating ? "idle" : stateOf(d.round, rounds)} />)}
          </ul>
          {!cheating && (
            <ol className="spark-txs">
              {circle.rounds.map((r, n) => (
                <Tx key={r.url} done={rounds > n} url={r.url}>
                  {n > 0 ? "After the advance, " : ""}<b>{n > 0 ? "one" : "One"} transaction, all at once</b>: {circle.invoices.filter((d) => d.round === n).length} invoices
                </Tx>
              ))}
              {over && stillOpen > 0 && <li className="spark-tx-note">{money(stillOpen)} of invoices stay open: no cash covers them.</li>}
            </ol>
          )}
        </div>
      </div>

      <p className="footnote">
        Plays our recorded testnet runs of {day(spark.date)}:{" "}
        {cheating ? <><a href="#/story/D1">story D1</a>, with the refused transactions {cheat.proofs.map((url, i) => <span key={url}>{i ? ", " : ""}<a href={url} target="_blank" rel="noreferrer">{i + 1}</a></span>)}. </>
          : <><a href="#/story/L1">L1</a> and <a href={`#/story/${advance ? "B4" : "B3"}`}>{advance ? "B4" : "B3"}</a>. Open one to run it yourself. </>}
        The round of the circle also waits for its proposal window. On credit nothing is set aside by the owner:
        if they do not pay, the guarantee fund and the payment record apply, not an escrow.
        {advance && !cheating ? " The financier is repaid only from the borrowers' later surpluses, with no interest and no due date, and can lose all that was drawn." : ""}
        {" "}Fees are what these runs actually paid; the median is over {medianFee.count} test transactions, and the
        dearest of them, a settlement, cost 2.15 XLM.
      </p>
    </section>
  );
}
