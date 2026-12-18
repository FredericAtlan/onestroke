// Which run is on screen, how far it has been played, and what the stage must show.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  bandOf, canSend, engine, findScenario, playedScenario, recorded, runOf, scenarioFrom, sceneOf, useLive,
  type Report, type RunSpec, type Scenario,
} from "../../bridge/index.ts";
import type { StageEvent } from "../stage/MoneyStage.tsx";

export interface Subject {
  key: string;
  spec: RunSpec;
  code?: string;
  title: string;
  sentences: readonly string[];
  seconds: number;
}

export type Source = "ours" | "yours";

export function useStory(subject: Subject, tryMode: boolean, startLive = false) {
  const live = useLive();
  const snap = live.runs[subject.key];
  const custom = subject.spec.kind === "custom";
  const base = useMemo<Scenario>(
    () => (subject.spec.kind === "story" ? findScenario(subject.spec.id)! : scenarioFrom(subject.spec.config)),
    [subject.key, JSON.stringify(subject.spec)],
  );
  const ours = custom ? undefined : recorded.byId.get(base.id);
  const fromReplay = custom ? undefined : live.replay.items[base.id]?.report;

  const [source, setSource] = useState<Source>(ours && !tryMode && !startLive && !engine.hasSaved(subject.key) ? "ours" : "yours");
  const [cursor, setCursor] = useState(0);
  const [picked, setPicked] = useState<number>();
  const [playing, setPlaying] = useState(false);
  const active: Source = tryMode || !ours ? "yours" : source;

  useEffect(() => {
    if (engine.hasSaved(subject.key)) engine.open(subject.key, subject.spec);
  }, [subject.key]);

  // As soon as "Your run" is on screen, its accounts are made in the background.
  useEffect(() => {
    if (active === "yours" && !fromReplay) engine.prepare(subject.key, subject.spec);
  }, [subject.key, active]);

  // A click during the preparation is kept and played as soon as the accounts exist.
  const [queued, setQueued] = useState<"one" | "all">();
  useEffect(() => {
    if (!queued || !snap || snap.phase !== "idle") return;
    setQueued(undefined);
    if (!snap.problem) engine.advance(subject.key, subject.spec, queued === "all");
  }, [queued, snap?.phase, snap?.problem]);

  const augmented = useMemo(() => playedScenario(subject.spec, snap?.inserted), [subject.key, snap?.inserted?.length, snap?.offStory]);
  const replayOnly = active === "yours" && !snap && !!fromReplay;
  const scenario = active === "ours" || replayOnly ? base : augmented;
  const report: Report | undefined = active === "ours" ? ours : snap?.report ?? fromReplay;
  const run = useMemo(() => runOf(scenario, report), [scenario, report]);
  const scene = useMemo(() => sceneOf(scenario, tryMode || !!snap?.inserted.length), [scenario, tryMode, snap?.inserted.length]);

  const total = run.beats.length;
  const reached = active === "ours" ? total : snap ? Math.min(snap.position, total) : replayOnly ? run.beats.filter((b) => b.after).length : 0;
  const played = active === "ours" ? Math.min(cursor, total) : Math.min(picked ?? reached, reached);

  // A new step on a live run brings the view back to the present.
  useEffect(() => setPicked(undefined), [snap?.position]);

  // "Run all steps" on the recorded run.
  useEffect(() => {
    if (!playing || active !== "ours") return;
    if (cursor >= total) return setPlaying(false);
    const timer = setTimeout(() => setCursor((c) => c + 1), cursor === 0 ? 100 : 2_600);
    return () => clearTimeout(timer);
  }, [playing, cursor, total, active]);

  const shown = played > 0 ? run.beats[played - 1] : undefined;
  const frame = played === 0 ? run.start : shown?.after;
  const previousFrame = played <= 1 ? run.start : run.beats[played - 2]?.after;
  const identity = `${active}:${report?.accounts.owner ?? report?.accounts.a ?? report?.accounts.co1 ?? "-"}`;
  const last = useRef({ identity, played });
  const forward = last.current.identity === identity && played === last.current.played + 1;
  useEffect(() => {
    last.current = { identity, played };
  }, [identity, played]);

  const event: StageEvent = {
    key: `${identity}:${played}`,
    forward,
    signers: shown?.signers ?? [],
    refused: shown?.kind === "refused",
  };

  const pending = Boolean(live.pending[subject.key]);
  return {
    custom, queued, preparing: active === "yours" && snap?.phase === "preparing", scenario, scene, run, report, ours, fromReplay, replayOnly,
    source: active, setSource, total, played, reached, frame, previousFrame, event, shown,
    snap, pending, playing,
    band: bandOf(snap, pending),
    sendable: canSend(snap, pending),
    done: active === "ours" ? played >= total : reached >= total,
    offStory: Boolean(snap?.offStory) && active === "yours",
    goTo: (n: number) => {
      setPlaying(false);
      if (active === "ours") setCursor(n);
      else setPicked(Math.min(n, reached));
    },
    next: () => {
      if (active === "ours") return setCursor((c) => Math.min(c + 1, total));
      if (picked !== undefined && picked < reached) return setPicked(picked + 1);
      if (snap?.phase === "preparing") return setQueued("one");
      engine.advance(subject.key, subject.spec);
    },
    runAll: () => {
      if (active === "ours") return setPlaying(true);
      setPicked(undefined);
      if (snap?.phase === "preparing") return setQueued("all");
      engine.advance(subject.key, subject.spec, true);
    },
    stop: () => (active === "ours" ? setPlaying(false) : engine.stop(subject.key)),
    startOver: () => {
      setPlaying(false);
      setCursor(0);
      setPicked(undefined);
      setQueued(undefined);
      if (active === "yours") engine.restart(subject.key);
    },
    // Before the accounts exist there is no step to check: the preparation is resumed.
    checkAgain: () => (snap && !snap.report.start ? engine.prepare(subject.key, subject.spec) : engine.checkAgain(subject.key)),
    beTheBot: () => {
      setPicked(undefined);
      engine.beTheBot(subject.key);
    },
    attempt: (id: string) => engine.attempt(subject.key, subject.spec, id),
  };
}

export type StoryState = ReturnType<typeof useStory>;
