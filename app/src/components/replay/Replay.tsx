// Every story on the testnet at once: tiles light up as the chain confirms them.
import { useEffect, useState } from "react";
import {
  countdown, day, duration, engine, findScenario, GROUPS, outcomeText, recorded, stepLabel, stories, useLive, type ReplayItem, type StoryCard,
} from "../../bridge/index.ts";
import { Icon } from "../icons.tsx";
import { Disclaimer, download, Sheet, useSecondsLeft } from "../ui.tsx";

const statusOf = (item?: ReplayItem) =>
  item?.report ? (item.report.status === "running" ? "unknown" : item.report.status) : item?.progress ? (item.progress.wait ? "waiting" : "running") : "idle";

const WORDS = { idle: "Not run yet", running: "Running", waiting: "Waiting for a date", passed: "Passed", failed: "Failed", unknown: "Not sure: resume to check" };

export function Replay() {
  const { replay } = useLive();
  const [opened, setOpened] = useState<StoryCard>();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!replay.active) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [replay.active]);

  const all = stories.map((s) => statusOf(replay.items[s.id]));
  const tally = (status: string) => all.filter((s) => s === status).length;
  const passed = tally("passed");
  const failed = tally("failed");
  const done = passed + failed;
  const elapsed = replay.seconds + (replay.active && replay.startedAt ? Math.max(0, Math.round((now - replay.startedAt) / 1000)) : 0);
  const reports = stories.flatMap((s) => replay.items[s.id]?.report ?? []);
  // A reload in the first minute leaves no finished story, but accounts and steps worth keeping.
  const interrupted = !replay.active && !replay.finished && engine.canResume() && passed < stories.length;
  const started = replay.active || reports.length > 0 || engine.canResume();
  const C = 2 * Math.PI * 70;

  return (
    <div className="page replay">
      <header className="page-head">
        <h1 className="large-title">Replay all</h1>
      </header>

      <section className="dashboard" aria-label="Progress">
        <div className="ring">
          <svg viewBox="0 0 160 160" aria-hidden="true">
            <circle cx="80" cy="80" r="70" className="ring-track" />
            {passed > 0 && <circle cx="80" cy="80" r="70" className="ring-pass" strokeDasharray={`${(passed / stories.length) * C} ${C}`} />}
            {failed > 0 && <circle cx="80" cy="80" r="70" className="ring-fail" strokeDasharray={`${(failed / stories.length) * C} ${C}`} strokeDashoffset={-(passed / stories.length) * C} />}
          </svg>
          <p><strong>{done}</strong><span>of {stories.length}</span></p>
        </div>
        <dl>
          <div><dt>Passed</dt><dd className="ok">{passed}</dd></div>
          <div><dt>Failed</dt><dd className={failed ? "bad" : ""}>{failed}</dd></div>
          <div><dt>Running</dt><dd>{tally("running") + tally("waiting")}</dd></div>
          <div><dt>Time</dt><dd>{started ? countdown(elapsed) : "—"}</dd></div>
          <div><dt>Transactions</dt><dd>{started ? replay.transactions : "—"}</dd></div>
        </dl>
        <div className="dashboard-actions">
          {replay.active ? (
            <button type="button" className="button button-tinted" onClick={engine.stopReplay} disabled={replay.stopping}>{replay.stopping ? "Stopping after current steps…" : "Stop"}</button>
          ) : (
            <>
              {interrupted && <button type="button" className="button button-primary" onClick={() => engine.replay(true)}>Resume</button>}
              <button type="button" className={`button ${started && !replay.finished ? "button-tinted" : "button-primary"}`} onClick={() => engine.replay(false)}>
                <Icon name="bolt" size={18} />{started ? "Start again" : `Replay all ${stories.length} on Stellar`}
              </button>
            </>
          )}
          {reports.length > 0 && (
            <button type="button" className="button button-plain" onClick={() => download("onestroke-replay.json", JSON.stringify(reports, null, 2))}><Icon name="download" size={16} />JSON</button>
          )}
        </div>
        <p className="dashboard-note" role="status">
          {replay.error?.includes("another tab") ? replay.error
            : replay.error ? `Something stopped the replay: ${replay.error}. Resume to continue where it stopped.`
            : replay.active ? "Keep this tab visible. Each story uses its own fresh test accounts."
            : interrupted ? "Interrupted. Resume continues with the same accounts, where each story stopped."
            : replay.finished ? `Measured: ${duration(replay.seconds)}, ${replay.transactions} transactions, ${replay.friendbotCalls} request(s) for test money.`
            : recorded.reports.length ? `Our own full run on ${day(recorded.date)} took ${duration(recorded.seconds)} for ${recorded.transactions} transactions. Yours takes about as long.`
            : "Runs from this browser, on the Stellar testnet."}
        </p>
      </section>

      {GROUPS.map((g) => (
        <section key={g.key} className="block">
          <h2 className="section-title">{g.label}<small>{stories.filter((s) => s.group === g.key && statusOf(replay.items[s.id]) === "passed").length} / {stories.filter((s) => s.group === g.key).length}</small></h2>
          <ul className="tiles">
            {stories.filter((s) => s.group === g.key).map((s) => {
              const item = replay.items[s.id];
              const status = statusOf(item);
              const p = item?.progress;
              const share = status === "passed" || status === "failed" ? 1 : p && p.total > 0 ? p.position / p.total : 0;
              return (
                <li key={s.id}>
                  <button type="button" className={`tile tile-${status}`} style={{ "--share": share } as React.CSSProperties}
                    aria-label={`${s.code}, ${s.title}: ${WORDS[status]}`} onClick={() => setOpened(s)}>
                    <b>{s.code}</b>
                    <span>{status === "passed" ? <Icon name="check" size={14} /> : status === "failed" ? <Icon name="cross" size={14} />
                      : status === "waiting" ? <Wait until={p!.wait!.until} /> : status === "running" && p ? `${p.position}/${p.total}` : ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <div className="replay-foot">
        {started && !replay.active && <button type="button" className="link" onClick={engine.forgetAll}>Forget all test accounts</button>}
      </div>
      <Disclaimer />

      {opened && (
        <Sheet title={`${opened.code} · ${opened.title}`} onClose={() => setOpened(undefined)}>
          <Detail story={opened} item={replay.items[opened.id]} />
        </Sheet>
      )}
    </div>
  );
}

function Wait({ until }: { until: number }) {
  return <>{countdown(useSecondsLeft(until))}</>;
}

function Detail({ story, item }: { story: StoryCard; item?: ReplayItem }) {
  const links = item?.report?.results.filter((r) => r.url) ?? [];
  const roles = findScenario(story.id)!.roles;
  return (
    <>
      <p>{story.line}</p>
      <p><span className="pill pill-wait">{WORDS[statusOf(item)]}</span></p>
      {item?.report && <p className="footnote">{outcomeText(item.report.obtained, roles).slice(0, item.report.status === "passed" ? undefined : 300)}</p>}
      {links.length > 0 && (
        <ul className="list">
          {links.map((r, i) => (
            <li key={i}><a className="row" href={r.url} target="_blank" rel="noreferrer"><span className="row-main">{stepLabel(r.label, roles.map((x) => x.key))}</span><Icon name="link" size={15} /></a></li>
          ))}
        </ul>
      )}
      <a className="button button-primary" href={`#/story/${story.id}`}>Open the story and its audit</a>
    </>
  );
}
