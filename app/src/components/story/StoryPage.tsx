import { useEffect, useState } from "react";
import {
  attemptsFor, countdown, day, engine, recorded, recordedRefusal, roughly, short, stories, story as storyText, storyById, txUrl,
} from "../../bridge/index.ts";
import { Icon } from "../icons.tsx";
import { MoneyStage } from "../stage/MoneyStage.tsx";
import { Avatar } from "../stage/Avatar.tsx";
import { Disclaimer, Segmented, useSecondsLeft } from "../ui.tsx";
import { DuelEntry } from "../duel/DuelEntry.tsx";
import { Audit } from "./Audit.tsx";
import { DebtTable, MoneyList } from "./Money.tsx";
import { useStory, type StoryState, type Subject } from "./useStory.ts";

export function StoryRoute({ id, run }: { id: string; run?: boolean }) {
  const card = storyById.get(id);
  if (!card) return <div className="page"><h1 className="large-title">Story not found</h1><a className="button button-tinted" href="#/stories">All stories</a></div>;
  const subject: Subject = {
    key: id, spec: { kind: "story", id }, code: card.code, title: card.title,
    sentences: storyText(id)?.sentences ?? [card.line], seconds: card.seconds,
  };
  const at = stories.findIndex((s) => s.id === id);
  return <StoryView key={id} subject={subject} startLive={run} back={{ href: "#/stories", label: "Stories" }}
    previous={stories[at - 1]} next={stories[at + 1]} />;
}

export function StoryView({ subject, back, previous, next, startLive }: {
  subject: Subject;
  back: { href: string; label: string };
  previous?: { id: string; title: string };
  next?: { id: string; title: string };
  startLive?: boolean;
}) {
  const [mode, setMode] = useState<"watch" | "try">("watch");
  // Trying to cheat starts on the recorded proof: accounts are only made when the visitor asks.
  const [armed, setArmed] = useState(false);
  const live = mode === "try" && (armed || !recorded.byId.has(subject.key) || engine.hasSaved(subject.key));
  const state = useStory(subject, live, startLive);
  const [unfolded, setUnfolded] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, select, textarea, dialog, button, a")) return;
      if (e.key === "ArrowLeft") state.goTo(Math.max(0, state.played - 1));
      if (e.key === "ArrowRight" && state.source === "ours") state.next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="page story">
      <div className="story-nav">
        <a className="back" href={back.href}><Icon name="back" size={18} />{back.label}</a>
        <span>
          {previous && <a href={`#/story/${previous.id}`} aria-label={`Previous story: ${previous.title}`} title={`Previous story: ${previous.title}`} className="round-button"><Icon name="back" size={15} /></a>}
          {next && (
            <a href={`#/story/${next.id}`} className="next-story">
              <span><b>Next story:</b> {next.title}</span><Icon name="chevron" size={15} />
            </a>
          )}
        </span>
      </div>
      <header className="story-head">
        <div>
          <p className="eyebrow">{subject.code ?? "Built by you"} · {roughly(subject.seconds)}</p>
          <h1 className="large-title">{subject.title}</h1>
          <p className={`story-text ${unfolded ? "" : "folded"}`}>{subject.sentences.join(" ")}</p>
          <button type="button" className="link unfold" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)}>
            {unfolded ? "Less" : "Read the story"}
          </button>
          {subject.key === "B3" && <div><DuelEntry /></div>}
        </div>
        <div className="switches">
          <Segmented label="Mode" value={mode} onChange={setMode} options={[{ key: "watch", label: "Watch" }, { key: "try", label: "Try to cheat" }]} />
          {mode === "watch" && state.ours && (
            <Segmented label="Which run" value={state.source} onChange={state.setSource}
              options={[{ key: "ours", label: "Our run" }, { key: "yours", label: "Your run" }]} />
          )}
        </div>
      </header>

      <div className="story-grid">
        <div className="story-scene">
          {mode === "try" && <RecordedRefusal state={state} onLive={live ? undefined : () => setArmed(true)} />}
          <MoneyStage scene={state.scene} frame={state.frame} event={state.event} fit
            start={state.run.start} opening={state.played === 0} setup={state.preparing ? setupStep(state.snap?.message) : undefined}
            rent={RENT.test(state.snap?.message ?? "")}
            note={state.source === "ours" ? `Recorded on testnet, ${day(recorded.date)}` : state.replayOnly ? "From your Replay all" : "Your run, read from the chain"} />
          <StepCard state={state} />
          <StatusBand state={state} />
          <Dock state={state} trying={mode === "try"} />
        </div>
        <aside className="story-side">
          {mode === "try" && <TryPanel state={state} onTry={() => setArmed(true)} />}
          <StepList state={state} />
          <MoneyList scene={state.scene} frame={state.frame} before={state.previousFrame} />
          <DebtTable scene={state.scene} run={state.run} played={state.played} />
          {mode === "watch" && state.source === "yours" && state.snap && (
            <p className="footnote">
              The test accounts of this run live in this tab only. <button type="button" className="link" onClick={() => engine.restart(state.snap!.key)}>Forget these test accounts</button>
            </p>
          )}
        </aside>
      </div>

      <Audit story={state} code={subject.code ?? "custom"} />
      <Disclaimer />
    </div>
  );
}

/** Which of the three real stages of a preparation the engine is in. */
const RENT = /storage rent/i;
const setupStep = (message = "") => (/^Enrolling/.test(message) ? 2 : /^Deploying/.test(message) ? 1 : 0);

const SETUP = [
  "Accounts for each character, with test money",
  "A test currency and a private circle of contracts",
  "Each member joins the circle",
];

function Preparing({ state }: { state: StoryState }) {
  const step = setupStep(state.snap?.message);
  // Only when the testnet asks for it: seen once, the line stays with its tick.
  const [rent, setRent] = useState(false);
  const paying = RENT.test(state.snap?.message ?? "");
  if (paying && !rent) setRent(true);
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="band band-sending setup">
      <b role="status">Preparing your accounts on the testnet</b>
      <span className="setup-time" aria-hidden="true">{Math.round((now - since) / 1000)} s</span>
      <ol>
        {rent && (
          <li className={paying ? "now" : "done"} aria-current={paying ? "step" : undefined}>
            {paying ? <span className="spinner" aria-hidden="true" /> : <Icon name="check" size={14} />}
            Paying the storage rent of the contracts, so they stay usable
          </li>
        )}
        {SETUP.map((text, i) => (
          <li key={text} className={i < step ? "done" : i === step && !paying ? "now" : ""} aria-current={i === step && !paying ? "step" : undefined}>
            {i < step ? <Icon name="check" size={14} /> : i === step && !paying ? <span className="spinner" aria-hidden="true" /> : <span className="dot" />}
            {text}
          </li>
        ))}
      </ol>
      <span>
        Usually one to two minutes, once. {state.queued ? "Your step starts as soon as this is done." : "You can already press the button: your step will start by itself."}
        {state.ours && <> Meanwhile, <button type="button" className="link" onClick={() => state.setSource("ours")}>watch our recorded run</button>.</>}
        {!state.ours && <> Meanwhile, <a href="#/story/D1">see a recorded refusal and its proof</a>.</>}
      </span>
    </div>
  );
}

function StepCard({ state }: { state: StoryState }) {
  const { played, total, run, shown } = state;
  const beat = shown ?? run.beats[0];
  if (!beat) return null;
  const call = shown?.calls[0];
  const who = [...new Set(beat.signers)];
  const actors = state.scene.actors.filter((a) => who.includes(a.key) || (a.key === "robots" && who.some((w) => w.startsWith("robot"))));
  return (
    <section className={`step-card ${shown?.kind === "refused" ? "step-refused" : ""} ${beat.kind === "checked" ? "step-check" : ""}`} aria-live="polite">
      <div className="step-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={played} aria-label="Steps played">
        {run.beats.map((b, i) => <span key={b.index} data-kind={b.kind} className={i < played ? (b.kind === "refused" ? "bad" : "on") : ""} />)}
      </div>
      <div className="step-body" key={`${played}-${state.source}`}>
        <p className="eyebrow">
          {beat.kind === "checked" && <Icon name="eye" size={14} />}
          {played === 0 ? `Up next · step 1 of ${total}`
            : beat.kind === "checked" ? `Check ${played} of ${total} · read from the chain, nothing moves`
            : `Step ${played} of ${total} · ${beat.kind === "refused" ? "refused" : "done"}`}
        </p>
        <h2>{beat.label}</h2>
        <p className="step-signer">
          {actors.slice(0, 3).map((a) => <Avatar key={a.key} look={a.look} size={24} />)}
          <span>{actors.length ? `${actors.map((a) => a.name).join(", ")} ${actors.length > 1 ? "sign" : "signs"}` : who.includes("manager") ? "The circle manager signs" : "Nobody signs: a read of the chain"}</span>
        </p>
        {call?.refusal && <p className="step-refusal"><b>{call.refusal.message}</b> {call.refusal.onChain ? "The failed transaction is on the chain." : "Refused before being sent. Nothing moved."}</p>}
        {shown?.calls[0]?.detail && <p className="step-refusal ok"><b>{shown.calls[0].detail}</b></p>}
        <p className="step-why">{beat.why}</p>
        {state.source === "yours" && played > 0 && state.snap?.mine?.includes(beat.index) && (
          <p className="step-refusal ok"><b>You were the bot.</b> A brand new account of yours, with no rights on this order, made the call.</p>
        )}
        {shown && shown.calls.some((c) => c.url) && (
          <p className="step-links">
            {shown.calls.filter((c) => c.url).slice(0, 5).map((c, i) => (
              <a key={c.tx} href={c.url} target="_blank" rel="noreferrer">
                {shown.kind === "refused" ? "See the failed transaction" : shown.calls.length > 1 ? `Proof ${i + 1}` : "See the proof"} <Icon name="link" size={14} />
              </a>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}

function StatusBand({ state }: { state: StoryState }) {
  const { snap, band, source } = state;
  const wait = useSecondsLeft(source === "yours" ? snap?.wait?.until : undefined);
  const deadline = useSecondsLeft(source === "yours" ? snap?.deadline?.at : undefined);
  const waits = state.scenario.steps.some((s) => s.wait);
  if (source !== "yours") return null;
  if (state.preparing && !snap?.slow) return <Preparing state={state} />;
  if (state.offStory && band !== "sending") {
    return (
      <div className="band band-off" role="status">
        <b>You left the story</b>
        <span>The new state is on the stage. {snap?.deadline ? `In ${countdown(deadline)}, if nobody does anything, ${snap.deadline.text}.` : "Other actions are still open below."} Start over to follow the story again.</span>
      </div>
    );
  }
  const sent = snap?.hash && <a href={txUrl(snap.hash)} target="_blank" rel="noreferrer">{short(snap.hash)} <Icon name="link" size={12} /></a>;
  return (
    <>
      {band === "sending" && (
        <div className="band band-sending" role="status">
          <span className="spinner" aria-hidden="true" />
          <b>{snap?.phase === "waiting" ? `This step opens in ${countdown(wait)}` : "Sending…"}</b>
          <span>{snap?.phase === "waiting" ? `Waiting on the chain: ${snap.wait?.why}. Keep this tab visible.` : "Signed with disposable test keys."} {sent}</span>
        </div>
      )}
      {snap?.slow && band === "sending" && (
        <div className="band band-unsure" role="status">
          <b>The test network is slow to answer.</b>
          <span>
            You can keep waiting, start again with fresh accounts, or{" "}
            {state.ours && <button type="button" className="link" onClick={() => state.setSource("ours")}>watch the recorded run of {day(recorded.date)}</button>}.
          </span>
          <button type="button" className="button button-tinted" onClick={state.startOver}>Retry</button>
        </div>
      )}
      {band === "done" && (state.run.beats[state.played - 1]?.kind === "refused"
        ? <div className="band band-done" role="status"><Icon name="cross" size={16} /><b>Refused, as it should be</b><span>{sent}</span></div>
        : <div className="band band-done" role="status"><Icon name="check" size={16} /><b>Done</b><span>{sent}</span></div>)}
      {band === "unsure" && (
        <div className="band band-unsure" role="alert">
          <b>{state.snap && !state.snap.report.start ? "Your accounts are not ready yet" : "Not sure it went through"}</b>
          <span>{snap?.problem?.message} {sent}</span>
          <button type="button" className="button button-tinted" onClick={state.checkAgain}>Check again</button>
          {state.ours && <button type="button" className="link" onClick={() => state.setSource("ours")}>Recorded run, {day(recorded.date)}</button>}
        </div>
      )}
      {band === "expired" && <div className="band band-unsure" role="alert"><b>Expired, start over</b><span>The date for this step has passed on the chain.</span></div>}
      {band === "failed" && <div className="band band-bad" role="alert"><b>This run stopped</b><span>{snap?.problem?.message} Start over with fresh accounts.</span></div>}
      {band === "refused" && <div className="band band-bad" role="alert"><b>{snap?.problem?.message.startsWith("There is nothing") ? "Not yet. Nothing was sent." : "Refused. Nothing moved."}</b><span>{snap?.problem?.message}</span></div>}
      {snap?.bot && band !== "sending" && state.played === state.reached && <BeTheBot at={snap.bot.at} onCall={state.beTheBot} disabled={!state.sendable} />}
      {!!snap?.outcomes?.length && band !== "sending" && <IfNobodyActs outcomes={snap.outcomes} />}
      {waits && <p className="timer"><Icon name="bolt" size={15} />Delays are shortened here: 3 minutes stand for 90 days in real life.</p>}
    </>
  );
}

function BeTheBot({ at, onCall, disabled }: { at: number; onCall: () => void; disabled: boolean }) {
  const left = useSecondsLeft(at);
  return (
    <div className="be-bot">
      <span>
        <b>Be the bot</b>
        <small>
          {left > 0
            ? `The call is public. In ${countdown(left)} you can make it yourself.`
            : "The date has passed. Anyone can make this call, you included: the contract alone decides who gets what."}
        </small>
      </span>
      <button type="button" className="button button-tinted button-small" onClick={onCall} disabled={disabled || left > 0}>
        <Icon name="bolt" size={15} />Call execute yourself
      </button>
    </div>
  );
}

function IfNobodyActs({ outcomes }: { outcomes: { id: string; at: number; text: string }[] }) {
  return (
    <section className="nobody" aria-label="If nobody acts">
      <h3>If nobody acts</h3>
      <ul>
        {outcomes.map((o, i) => <NextDate key={o.id} {...o} order={outcomes.length > 1 ? i + 1 : undefined} />)}
      </ul>
    </section>
  );
}

function NextDate({ at, text, order }: { at: number; text: string; order?: number }) {
  const left = useSecondsLeft(at);
  return (
    <li>
      <span className="nobody-time" role="timer"><Icon name="clock" size={14} />{left > 0 ? countdown(left) : "Now"}</span>
      <span>{order && <b>Order {order}. </b>}{left > 0 ? "Then " : "The date has passed: "}{text}.</span>
    </li>
  );
}

function Dock({ state, trying }: { state: StoryState; trying: boolean }) {
  const { source, done, played, reached, total, run, sendable, band, playing, snap } = state;
  const ours = source === "ours";
  const reviewing = !ours && played < reached;
  const upcoming = run.beats[played]?.label;
  const check = run.beats[played]?.kind === "checked";
  const busy = band === "sending";
  const running = ours ? playing : Boolean(snap?.runningAll && busy);
  const finished = done && !reviewing;

  let label = check ? "Run the check" : "Next step";
  let action = state.next;
  let disabled = !ours && !reviewing && !sendable;
  if (finished) {
    label = ours ? "Now run it on Stellar" : "Start over";
    action = ours ? () => state.setSource("yours") : state.startOver;
    disabled = busy;
  } else if (!ours && !reviewing && !snap?.position && !state.replayOnly) label = "Run step 1 on Stellar";
  if (state.preparing) {
    label = state.queued ? "Starting when ready…" : "Start when ready";
    disabled = Boolean(state.queued);
  }
  if (!ours && (band === "expired" || band === "failed")) {
    label = "Start over";
    action = state.startOver;
    disabled = false;
  }
  if (!ours && state.offStory) {
    label = "Start over";
    action = state.startOver;
    disabled = busy;
  }

  return (
    <div className="dock">
      <button type="button" className="button button-primary" onClick={action} disabled={disabled}>
        <span>{label}</span>
        {!finished && !state.offStory && upcoming && <small>{upcoming}</small>}
      </button>
      {running ? (
        <button type="button" className="button button-tinted" onClick={state.stop}>Pause</button>
      ) : (
        <button type="button" className="button button-tinted" onClick={state.runAll} disabled={state.offStory || played >= total || (!ours && !sendable && !state.preparing) || Boolean(state.queued)}>
          {trying ? "Play the story" : "Run all"}
        </button>
      )}
      <button type="button" className="button button-icon" onClick={state.startOver} aria-label="Start over" disabled={ours ? played === 0 : !state.report && !snap}>
        <Icon name="restart" />
      </button>
    </div>
  );
}

function StepList({ state }: { state: StoryState }) {
  return (
    <section className="block">
      <h2 className="section-title">The story, step by step</h2>
      <ol className="list steps">
        {state.run.beats.map((beat, i) => {
          const playable = state.source === "ours" || i < state.reached;
          return (
            <li key={beat.index} className={beat.kind === "checked" ? "is-check" : undefined}>
              <button type="button" className="row" disabled={!playable} aria-current={state.played === i + 1 ? "step" : undefined} onClick={() => state.goTo(i + 1)}>
                <span className={`num ${i < state.played ? (beat.kind === "refused" ? "bad" : "on") : ""}`}>
                  {beat.kind === "checked" ? <Icon name="eye" size={14} /> : i < state.played ? <Icon name={beat.kind === "refused" ? "cross" : "check"} size={13} /> : i + 1}
                </span>
                <span className="row-main">{beat.kind === "checked" ? <small><span className="check-tag">Check</span> {beat.label}</small> : beat.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function RecordedRefusal({ state, onLive }: { state: StoryState; onLive?: () => void }) {
  const proof = recordedRefusal(state.scenario);
  return (
    <section className="band refused-card" aria-label="A recorded refusal">
      {proof && (
        <>
          <b>Already refused on the chain</b>
          <span>
            {proof.own ? "In our recorded run of this story" : <>In our recorded <a href={`#/story/${proof.id}`}>story {proof.id}</a></>}, {day(recorded.date)}. {proof.reason}
          </span>
          <ul>
            {proof.proofs.map((p) => (
              <li key={p.url}>
                <a href={p.url} target="_blank" rel="noreferrer">{p.label}: see the failed transaction <Icon name="link" size={13} /></a>
              </li>
            ))}
          </ul>
        </>
      )}
      {onLive && (
        <button type="button" className="button button-tinted button-small" onClick={onLive}>
          <Icon name="bolt" size={15} />Try it yourself, live (1 to 2 minutes to set up)
        </button>
      )}
    </section>
  );
}

function TryPanel({ state, onTry }: { state: StoryState; onTry: () => void }) {
  const attempts = attemptsFor(state.scenario);
  const busy = !state.sendable;
  const group = (kind: "cheat" | "choice", title: string, hint: string) => (
    <section className="block">
      <h2 className="section-title">{title}</h2>
      <ul className="list">
        {attempts.filter((a) => a.kind === kind).map((a) => {
          const actor = state.scene.actors.find((x) => x.key === a.by);
          return (
            <li key={a.id}>
              <button type="button" className="row" disabled={busy} onClick={() => { state.attempt(a.id); onTry(); }}>
                <Avatar look={actor?.look ?? (a.by === "manager" ? "manager" : "stranger")} size={32} />
                <span className="row-main"><b>{a.label}</b></span>
                <Icon name="chevron" size={15} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="footnote">{hint}</p>
    </section>
  );
  return (
    <div className="try">
      {!state.snap && <p className="callout">Your first try creates fresh test accounts (usually one to two minutes). Play a step or two first to have something to attack.</p>}
      {state.snap && <button type="button" className="link" onClick={() => engine.restart(state.snap!.key)}>Forget these test accounts</button>}
      {group("cheat", "Try to cheat", "A refusal is one sentence, and nothing moves. The contract checks the moment first: to see it check signatures on an approval, try once the work is declared done.")}
      {group("choice", "Make another choice", "If the contract accepts it, you leave the story and play on from there.")}
    </div>
  );
}
