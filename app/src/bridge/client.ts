// The screen side of the engine: one worker, one store, secrets kept in this tab only.
import { useSyncExternalStore } from "react";
import type { Report, Verification } from "../../../scripts/lib/index.ts";
import { canSend } from "./guard.ts";
import { VERSION } from "./version.ts";
import type { FromWorker, ReplayProgress, RunSpec, SavedRun, Snapshot, ToWorker } from "./protocol.ts";
import { deployment } from "./recorded.ts";
import { tabStore } from "./storage.ts";
import { mark, MOVED_ON, progressOf, seen } from "./tabs.ts";

// Saved runs belong to one version of the contracts and of the stories: after a change they are
// not resumed, and their disposable keys are removed.
const RUNS = `onestroke.runs.${VERSION}`;
const REPLAY = `onestroke.replay.${VERSION}`;
const REPLAY_ID = `${REPLAY}.id`;
const SLOW_AFTER = 30_000;

for (const key of tabStore.keys()) {
  if (/^onestroke\.(runs|replay)\./.test(key) && key !== RUNS && key !== REPLAY && key !== REPLAY_ID) tabStore.remove(key);
}

export interface ReplayItem {
  progress?: ReplayProgress;
  report?: Report;
}

export interface Live {
  runs: Record<string, Snapshot | undefined>;
  pending: Record<string, boolean>;
  replay: {
    active: boolean;
    stopping: boolean;
    startedAt?: number;
    seconds: number;
    transactions: number;
    friendbotCalls: number;
    items: Record<string, ReplayItem>;
    finished: boolean;
    error?: string;
  };
  /** The engine could not be loaded or has stopped: nothing is running any more. */
  engineDown: boolean;
  /** Grows with each new try, so that the screen asks again for what it shows. */
  restarts: number;
}

export const ENGINE_DOWN = "The page could not load its engine. Check your connection and try again.";

const empty: Live["replay"] = { active: false, stopping: false, seconds: 0, transactions: 0, friendbotCalls: 0, items: {}, finished: false };

const read = <T>(key: string, fallback: T): T => {
  try {
    return JSON.parse(tabStore.get(key) ?? "") as T;
  } catch {
    return fallback;
  }
};
const write = (key: string, text: string) => tabStore.set(key, text);

const saved: Record<string, SavedRun> = read(RUNS, {});
let replayText: string | undefined = tabStore.get(REPLAY) ?? undefined;

/** What a saved replay already knows, so a reload shows it at once. */
function restoredReplay(): Live["replay"] {
  if (!replayText) return empty;
  try {
    const state = JSON.parse(replayText);
    if (state.wasm.core !== deployment.wasm.core || state.wasm.commerce !== deployment.wasm.commerce) return empty;
    const items: Record<string, ReplayItem> = {};
    for (const [id, report] of Object.entries(state.finished as Record<string, Report>)) items[id] = { report };
    // A replay that had reached its end is still shown as such, with its measured figures.
    const finished = (state.ids as string[]).every((id) => state.finished[id]);
    return { ...empty, items, finished, seconds: state.seconds, transactions: state.transactions, friendbotCalls: state.friendbotCalls };
  } catch {
    return empty;
  }
}

let state: Live = { runs: {}, pending: {}, replay: restoredReplay(), engineDown: false, restarts: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<Live>) => {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
};
const setReplay = (patch: Partial<Live["replay"]>) => set({ replay: { ...state.replay, ...patch } });

let worker: Worker | undefined;
const watchdogs = new Map<string, number>();
const verifications = new Map<number, { resolve: (r: Verification[]) => void; reject: (e: Error) => void }>();
let request = 0;

function watch(snapshot: Snapshot) {
  window.clearTimeout(watchdogs.get(snapshot.key));
  if (snapshot.phase !== "preparing" && snapshot.phase !== "sending") return;
  watchdogs.set(snapshot.key, window.setTimeout(() => {
    const run = state.runs[snapshot.key];
    if (run) set({ runs: { ...state.runs, [snapshot.key]: { ...run, slow: true } } });
  }, snapshot.phase === "preparing" ? SLOW_AFTER * 3 : SLOW_AFTER));
}

function receive({ data }: MessageEvent<FromWorker>) {
  if (state.engineDown) set({ engineDown: false });
  switch (data.type) {
    case "snapshot": {
      const { key } = data.snapshot;
      saved[key] = data.saved;
      write(RUNS, JSON.stringify(saved));
      if (data.saved.id) mark(data.saved.id, progressOf(data.saved.session));
      watch(data.snapshot);
      set({ runs: { ...state.runs, [key]: data.snapshot }, pending: { ...state.pending, [key]: false } });
      break;
    }
    case "verified": {
      const waiting = verifications.get(data.request);
      verifications.delete(data.request);
      if (data.results) waiting?.resolve(data.results);
      else waiting?.reject(new Error(data.error));
      break;
    }
    case "replay-scenario": {
      const before = state.replay.items[data.id] ?? {};
      let item: ReplayItem = data.report ? { report: data.report } : { progress: data.progress };
      if (data.progress?.position === -1) item = { progress: { ...(before.progress ?? { position: 0, total: 1 }), wait: data.progress.wait } };
      setReplay({ items: { ...state.replay.items, [data.id]: item } });
      break;
    }
    case "replay-state": {
      replayText = data.state;
      write(REPLAY, data.state);
      const { transactions, friendbotCalls } = JSON.parse(data.state);
      mark(replayId(), transactions);
      setReplay({ transactions, friendbotCalls });
      break;
    }
    case "replay-end": {
      releaseWake();
      const s = data.summary;
      setReplay({
        active: false, stopping: false, finished: Boolean(s?.complete), error: data.error,
        ...(s && { seconds: s.seconds, transactions: s.transactions, friendbotCalls: s.friendbotCalls }),
      });
      break;
    }
  }
}

function stopWorker() {
  worker?.terminate();
  worker = undefined;
  // A check asked of this worker will never be answered.
  for (const waiting of verifications.values()) waiting.reject(new Error("The check was interrupted. Ask again."));
  verifications.clear();
}

/** The saved runs stay; what was on screen is forgotten and read again from a fresh engine. */
function failed() {
  stopWorker();
  releaseWake();
  for (const timer of watchdogs.values()) window.clearTimeout(timer);
  set({ runs: {}, pending: {}, engineDown: true, replay: { ...state.replay, active: false, stopping: false } });
}

function send(message: ToWorker) {
  if (!worker) {
    worker = new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = receive;
    worker.onerror = failed;
  }
  worker.postMessage(message);
}

function replayId() {
  let id = tabStore.get(REPLAY_ID);
  if (!id) tabStore.set(REPLAY_ID, (id = crypto.randomUUID()));
  return id;
}

/** True, and said on screen, if another tab has taken this run further: nothing is sent from here. */
function behind(key: string): boolean {
  const kept = saved[key];
  const run = state.runs[key];
  if (!kept?.id || seen(kept.id) <= progressOf(kept.session)) return false;
  if (run) set({ runs: { ...state.runs, [key]: { ...run, problem: { kind: "failed", message: MOVED_ON } } } });
  return true;
}

let wake: { release: () => Promise<void> } | undefined;
async function holdWake() {
  try {
    wake = await (navigator as any).wakeLock?.request("screen");
  } catch {
    wake = undefined;
  }
}
function releaseWake() {
  void wake?.release();
  wake = undefined;
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.replay.active) void holdWake();
});

export const engine = {
  /** Shows a run again after a reload or a change of page, without any network call. */
  open(key: string, spec: RunSpec, fresh = false) {
    if (fresh) delete saved[key];
    const kept = saved[key];
    send({ type: "open", key, spec, saved: kept && JSON.stringify(kept.spec) === JSON.stringify(spec) ? kept : undefined });
  },
  hasSaved: (key: string) => Boolean(saved[key]),
  savedSpec: (key: string) => saved[key]?.spec,
  advance(key: string, spec: RunSpec, all = false) {
    const run = state.runs[key];
    if (!canSend(run, Boolean(state.pending[key])) || behind(key)) return;
    set({ pending: { ...state.pending, [key]: true } });
    if (!run) this.open(key, spec);
    send({ type: "advance", key, all });
  },
  /** Makes the accounts of a run before the visitor asks for the first step. */
  prepare(key: string, spec: RunSpec) {
    const run = state.runs[key];
    // Besides an idle run, only a preparation that the network interrupted may be resumed.
    if (!canSend(run, Boolean(state.pending[key])) && (run?.problem?.kind !== "network" || run.report.start)) return;
    if (behind(key)) return;
    // No step can be asked for between this message and the first answer of the engine.
    set({ pending: { ...state.pending, [key]: true } });
    if (!run) this.open(key, spec);
    send({ type: "prepare", key });
  },
  /** After a network doubt: the same step is resumed, nothing is sent twice. */
  checkAgain(key: string) {
    if (state.pending[key] || behind(key)) return;
    set({ pending: { ...state.pending, [key]: true } });
    send({ type: "advance", key, all: false });
  },
  attempt(key: string, spec: RunSpec, attempt: string) {
    const run = state.runs[key];
    if (!canSend(run, Boolean(state.pending[key])) || behind(key)) return;
    set({ pending: { ...state.pending, [key]: true } });
    if (!run) this.open(key, spec);
    send({ type: "attempt", key, attempt });
  },
  stop: (key: string) => send({ type: "stop", key }),
  /** The visitor makes the public call the automatic timer would have made. */
  beTheBot(key: string) {
    const run = state.runs[key];
    if (!canSend(run, Boolean(state.pending[key])) || behind(key)) return;
    set({ pending: { ...state.pending, [key]: true } });
    send({ type: "bot", key });
  },
  /** Throws the accounts of one run away; the next send starts from new ones. */
  restart(key: string) {
    delete saved[key];
    write(RUNS, JSON.stringify(saved));
    const runs = { ...state.runs };
    delete runs[key];
    // A run still on its way is told to stop, and whatever it says afterwards is ignored.
    worker?.postMessage({ type: "drop", key } satisfies ToWorker);
    // The worker keeps running programs alive: a fresh one guarantees nothing is left behind.
    if (!state.replay.active && !Object.values(runs).some((r) => r && r.phase !== "idle")) stopWorker();
    set({ runs, pending: { ...state.pending, [key]: false } });
  },
  verify(report: Report) {
    const id = ++request;
    return new Promise<Verification[]>((resolve, reject) => {
      verifications.set(id, { resolve, reject });
      send({ type: "verify", request: id, report });
    });
  },
  replay(resume: boolean) {
    if (state.replay.active) return;
    if (resume && replayText && seen(replayId()) > JSON.parse(replayText).transactions) {
      return setReplay({ error: "This replay has moved on in another tab. Start again from here." });
    }
    if (!resume) {
      replayText = undefined;
      tabStore.remove(REPLAY);
      tabStore.remove(REPLAY_ID);
    }
    setReplay({ ...(resume ? {} : empty), active: true, stopping: false, finished: false, error: undefined, startedAt: Date.now() });
    void holdWake();
    send({ type: "replay", id: replayId(), state: resume ? replayText : undefined });
  },
  stopReplay() {
    setReplay({ stopping: true });
    send({ type: "replay-stop" });
  },
  canResume: () => Boolean(replayText),
  retry() {
    set({ engineDown: false, restarts: state.restarts + 1 });
  },
  /** Removes every disposable test key from this tab. */
  forgetAll() {
    stopWorker();
    for (const key of Object.keys(saved)) delete saved[key];
    replayText = undefined;
    tabStore.remove(RUNS);
    tabStore.remove(REPLAY);
    tabStore.remove(REPLAY_ID);
    releaseWake();
    set({ runs: {}, pending: {}, replay: empty });
  },
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useLive = (): Live => useSyncExternalStore(subscribe, () => state);
/** The two figures the frame of the app follows: a step played elsewhere does not redraw it. */
export const useEngineDown = () => useSyncExternalStore(subscribe, () => state.engineDown);
export const useRestarts = () => useSyncExternalStore(subscribe, () => state.restarts);
