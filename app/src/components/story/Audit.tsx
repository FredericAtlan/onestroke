// The statement of a run: every step, who signed, the proof, the money, and a way to re-check.
import { useState } from "react";
import {
  clock, day, engine, money, recorded, short, totalOf,
  type Beat, type Report, type Run, type Scene, type Verification,
} from "../../bridge/index.ts";
import { Icon } from "../icons.tsx";
import { download } from "../ui.tsx";
import type { StoryState } from "./useStory.ts";

export function Audit({ story, code }: { story: StoryState; code: string }) {
  const [details, setDetails] = useState(false);
  const [checks, setChecks] = useState<{ for: Report; results?: Verification[]; error?: string }>();
  const { run, report, scene, source } = story;
  const current = checks && checks.for === report ? checks : undefined;

  const verify = () => {
    if (!report) return;
    setChecks({ for: report });
    engine.verify(report).then(
      (results) => setChecks({ for: report, results }),
      (e: Error) => setChecks({ for: report, error: e.message }),
    );
  };
  const count = (verdict: Verification["verdict"]) => current?.results?.filter((r) => r.verdict === verdict).length ?? 0;
  // A report that could not be read at all gets one entry that belongs to no step.
  const unread = current?.results?.length === 1 && !current.results[0]!.tx && /^the report /.test(current.results[0]!.detail)
    ? current.results[0]!.detail : undefined;
  const origin = source === "ours" ? `Recorded run, ${day(recorded.date)}` : "Your run";

  return (
    <section className="block" id="audit">
      <h2 className="section-title">Audit</h2>
      <div className="statement">
        <header className="statement-head">
          <div>
            <p className="eyebrow">{origin}</p>
            <h3>{report ? (report.status === "passed" ? (run.custom ? "Every step went through" : "Ended as expected") : report.status === "failed" ? "Did not end as expected" : "In progress") : "Not run yet"}</h3>
          </div>
          <span className={`seal seal-${report?.status ?? "none"}`}>
            <Icon name={report?.status === "passed" ? "check" : report?.status === "failed" ? "cross" : "clock"} size={26} />
          </span>
        </header>
        <dl className="expected">
          <div><dt>{run.custom ? "If all goes well" : "Expected"}</dt><dd>{run.expected}</dd></div>
          <div><dt>{run.custom && report?.status === "passed" ? "Money read at the end" : "Obtained"}</dt><dd>{run.obtained}</dd></div>
        </dl>
        <div className="statement-actions">
          <button type="button" className="button button-tinted" onClick={verify} disabled={!report || (current && !current.results && !current.error)}>
            <Icon name="shield" size={18} />
            {current && !current.results && !current.error ? "Reading the chain…" : "Verify on the chain"}
          </button>
          <button type="button" className="button button-plain" disabled={!report}
            onClick={() => download(`onestroke-${code}-${source}.json`, JSON.stringify({ origin, ...(source === "ours" ? { date: recorded.date } : {}), report, verification: current?.results }, null, 2))}>
            <Icon name="download" size={18} /> JSON
          </button>
        </div>
        {unread && <p className="verdict-line" role="status"><b>Nothing could be checked:</b> {unread}.</p>}
        {current?.results && !unread && (
          <p className="verdict-line" role="status">
            <b>{count("verified")} verified</b> · {count("mismatch")} different · {count("unverifiable")} not verifiable
          </p>
        )}
        {current?.error && <p className="verdict-line" role="status">Not verifiable right now: {current.error}</p>}

        <ol className="ledger">
          {run.beats.map((beat) => (
            <Entry key={beat.index} beat={beat} scene={scene} details={details}
              checks={unread ? undefined : current?.results?.filter((v) => report?.results[v.position]?.index === beat.index)} />
          ))}
        </ol>

        <button type="button" className="disclose" aria-expanded={details} onClick={() => setDetails(!details)}>
          {details ? "Hide proof details" : "Show proof details"}
          <Icon name="chevron" size={16} />
        </button>
        {details && <Addresses run={run} />}
      </div>
      {source === "yours" && story.ours && <Compare story={story} />}
    </section>
  );
}

function Entry({ beat, scene, details, checks }: { beat: Beat; scene: Scene; details: boolean; checks?: Verification[] }) {
  const [open, setOpen] = useState(false);
  const calls = beat.calls;
  const played = !!beat.after;
  const signers = [...new Set(calls.map((c) => c.signerName).filter(Boolean))];
  const glyph = !played ? "clock" : beat.kind === "refused" ? "cross" : beat.kind === "checked" ? "eye" : "check";
  const links = calls.filter((c) => c.url);
  return (
    <li className={`entry entry-${played ? beat.kind : "todo"}`}>
      <button type="button" className="entry-main" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="glyph"><Icon name={glyph} size={15} /></span>
        <span className="entry-text">
          <b>{beat.label}</b>
          <small>
            {signers.length ? signers.join(", ") : beat.kind === "checked" ? "Read from the chain" : "Not run yet"}
            {played && beat.after ? ` · ${clock(beat.after.at)}` : ""}
          </small>
        </span>
        <Icon name="chevron" size={15} />
      </button>
      <div className="entry-proof">
        {links.map((c, i) => (
          <a key={c.tx} href={c.url} target="_blank" rel="noreferrer">
            {beat.kind === "refused" ? "Failed transaction" : links.length > 1 ? `Proof ${i + 1}` : "Proof"} <Icon name="link" size={13} />
          </a>
        ))}
        {played && beat.kind === "refused" && !links.length && <span>Refused before being sent. Nothing moved.</span>}
        {checks?.map((v) => <span key={v.position} className={`check check-${v.verdict}`} title={v.detail}>{v.verdict === "verified" ? "✓ verified" : v.verdict === "mismatch" ? "✕ differs" : "not verifiable"}</span>)}
      </div>
      {details && calls.map((c, i) => (
        <p key={i} className="technical">
          {c.fn ? `${c.contract}.${c.fn}()` : "chain read"}{c.tx ? ` · ${short(c.tx)}` : ""}
        </p>
      ))}
      {open && (
        <div className="entry-more">
          <p>{beat.why}</p>
          {calls.map((c, i) => (c.refusal || c.detail) && <p key={i}><b>{c.refusal ? c.refusal.message : c.detail}</b></p>)}
          {beat.after && (
            <table>
              <tbody>
                {scene.actors.filter((a) => a.kind === "money").map((a) => (
                  <tr key={a.key}><th>{a.name}</th><td>{money(beat.after!.holdings[a.key]?.total ?? 0)}</td></tr>
                ))}
                <tr><th>Held safely</th><td>{money(beat.after.held)}</td></tr>
                {!!beat.after.fund && <tr><th>Guarantee fund</th><td>{money(beat.after.fund)}</td></tr>}
                <tr className="total"><th>Total in play</th><td>{money(totalOf(beat.after))}</td></tr>
              </tbody>
            </table>
          )}
        </div>
      )}
    </li>
  );
}

function Addresses({ run }: { run: Run }) {
  if (!run.accounts.length) return <p className="footnote">Contracts and accounts appear once the run exists.</p>;
  return (
    <div className="addresses">
      {[["Contracts", run.contracts.map((c) => [c.name, c.id, c.url] as const)],
        ["Accounts", run.accounts.map((a) => [a.name, a.address, a.url] as const)]].map(([title, rows]) => (
        <div key={title as string}>
          <h4>{title as string}</h4>
          {(rows as (readonly [string, string, string])[]).map(([name, id, url]) => (
            <a key={name + id} href={url} target="_blank" rel="noreferrer" title={id}>
              <span>{name}</span><code>{short(id)}</code>
            </a>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Your run next to ours, step by step: accounts differ, money should not. */
function Compare({ story }: { story: StoryState }) {
  const { ours } = story;
  if (!ours || !story.report?.results.length || story.offStory) return null;
  const amounts = (r: Report, label: string) => {
    const hit = [...r.results].reverse().find((x) => x.label === label);
    if (!hit) return undefined;
    const keys = [...new Set([...Object.keys(hit.wallets), ...Object.keys(hit.balances)])].sort();
    return JSON.stringify([keys.map((k) => [k, (hit.wallets[k] ?? 0) + (hit.balances[k] ?? 0)]), hit.locked, hit.fund]);
  };
  const labels = [...new Set(ours.results.map((r) => r.label))];
  const rows = labels.map((label) => ({ label, mine: amounts(story.report!, label), theirs: amounts(ours, label) }));
  const compared = rows.filter((r) => r.mine);
  const same = compared.filter((r) => r.mine === r.theirs).length;
  return (
    <p className="compare" role="status">
      <Icon name={same === compared.length ? "check" : "eye"} size={18} />
      <span>
        <b>Compared with our recorded run:</b> same money after {same} of {compared.length} steps played.
        {same < compared.length && " Amounts that depend on the exact second (time-paid jobs) may differ."}
      </span>
    </p>
  );
}
