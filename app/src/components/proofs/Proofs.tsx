import { useState } from "react";
import {
  day, deployment, duration, judgeItems, knownLimits, money, proofRow, recorded, recordedJson, recordingIsCurrent, short, stories,
} from "../../bridge/index.ts";
import { Icon } from "../icons.tsx";
import { Disclaimer, download, SourceLink } from "../ui.tsx";
import { Fees, Scale, Why } from "./ProofFacts.tsx";

function CopyHash({ hash }: { hash: string }) {
  const [copied, setCopied] = useState<"yes" | "no">();
  // Where the clipboard is closed to the page, the whole value is written out instead.
  const copy = () => void (navigator.clipboard?.writeText(hash) ?? Promise.reject()).then(() => setCopied("yes"), () => setCopied("no"));
  return (
    <>
      <button type="button" className="button button-tinted button-small" onClick={copy} aria-label={`Copy the full fingerprint ${hash}`}>
        {copied === "yes" ? "Copied" : "Copy"}
      </button>
      {copied === "no" && <small className="full-hash">{hash}</small>}
    </>
  );
}

export function Proofs() {
  return (
    <div className="page proofs">
      <header className="page-head"><h1 className="large-title">Proofs</h1></header>
      <SourceLink />
      {!recordingIsCurrent && <p className="callout">The recorded runs were made with other contract code, so they are not shown as proofs.</p>}

      <section className="block">
        <h2 className="section-title">Judge in 5 minutes</h2>
        <ol className="judge">
          {judgeItems.map((j, i) => {
            const row = proofRow(j.id);
            return (
              <li key={j.id}>
                <span className="judge-num">{i + 1}</span>
                <h3>{j.claim}</h3>
                <p>{j.check}</p>
                {j.live && <p className="judge-time">Live on testnet, about 1 min</p>}
                <div className="judge-actions">
                  <a className="button button-tinted button-small" href={`#/story/${j.id}${j.live ? "/run" : ""}`}>
                    <Icon name="play" size={14} />{j.live ? "Run" : "Watch"} {j.id}
                  </a>
                  {!j.live && <a className="button button-plain button-small" href={`#/story/${j.id}/run`}>Run it live</a>}
                  {row.last && <a className="button button-plain button-small" href={row.last} target="_blank" rel="noreferrer">Transaction <Icon name="link" size={13} /></a>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <Scale />
      <Why />
      <Fees />

      <section className="block">
        <h2 className="section-title">The contracts</h2>
        <SourceLink />
        <ul className="list">
          {Object.entries(deployment.wasm).map(([name, hash]) => (
            <li key={name} className="row">
              <span className="row-main"><b>{name === "core" ? "Money and debts contract" : "Worksite contract"}</b><small>Code fingerprint (wasm hash) on testnet</small></span>
              <code title={hash}>{short(hash)}</code>
              <CopyHash hash={hash} />
            </li>
          ))}
        </ul>
        <p className="footnote">Each story deploys its own private circle from this code. Contract and account addresses are listed in each story's audit, under “Show proof details”.</p>
      </section>

      <section className="block">
        <h2 className="section-title">All stories and their proofs</h2>
        {recorded.reports.length > 0 && (
          <p className="footnote">Recorded on {day(recorded.date)}: {recorded.transactions} transactions, {duration(recorded.seconds)}.</p>
        )}
        <div className="table">
          <table>
            <thead><tr><th scope="col">Story</th><th scope="col">Result</th><th scope="col">Transactions</th><th scope="col">Refused</th><th scope="col">Held at the end</th><th scope="col">Last proof</th></tr></thead>
            <tbody>
              {stories.map((s) => {
                const row = proofRow(s.id);
                return (
                  <tr key={s.id}>
                    <th scope="row"><a href={`#/story/${s.id}`}><span className={`code code-${s.group}`}>{s.code}</span> {s.title}</a></th>
                    <td data-label="Result"><span className={`pill ${s.recorded === "passed" ? "pill-ok" : "pill-wait"}`}>{s.recorded === "passed" ? "Passed" : s.recorded === "failed" ? "Failed" : "Not run yet"}</span></td>
                    <td data-label="Transactions">{row.transactions || "—"}</td>
                    <td data-label="Refused">{row.refusals || "—"}</td>
                    <td data-label="Held at the end">{row.money ? money(row.money.held) : "—"}</td>
                    <td data-label="Last proof">{row.last ? <a href={row.last} target="_blank" rel="noreferrer">Open <Icon name="link" size={13} /></a> : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button type="button" className="button button-tinted" onClick={() => download("onestroke-recorded-runs.json", recordedJson())}>
          <Icon name="download" size={18} />Download everything (JSON)
        </button>
      </section>

      <section className="block">
        <h2 className="section-title">Known limits</h2>
        <ul className="list limits">
          {knownLimits.map((limit) => <li key={limit} className="row">{limit}</li>)}
        </ul>
        <p className="footnote">Taken from the project README when this site was built.</p>
      </section>
      <Disclaimer />
    </div>
  );
}
