// "Replay all on Stellar": all scenarios, each in its own circle, with progress per
// scenario and resumption after an interruption.
import { Chain, NetworkError } from "./chain.ts";
import { getScenario, scenarios, estimate } from "./catalog.ts";
import { Session, type Deployment, type Report, type SessionState, type StepResult } from "./session.ts";
import { Treasury, type TreasuryState } from "./treasury.ts";

export type ReplayEvent =
  | { type: "scenario-start"; id: string }
  | { type: "step"; id: string; position: number; total: number; result: StepResult }
  | { type: "wait"; id: string; seconds: number; why: string }
  | { type: "scenario-end"; id: string; report: Report };

export interface ReplayState {
  version: 1;
  wasm: Deployment["wasm"];
  ids: string[];
  treasury?: TreasuryState;
  /** In progress: what is needed to resume. Finished: their report. */
  running: Record<string, SessionState>;
  finished: Record<string, Report>;
  seconds: number;
  transactions: number;
  friendbotCalls: number;
}

export interface ReplaySummary {
  total: number;
  passed: number;
  failed: number;
  /** False if the replay was stopped before the end. */
  complete: boolean;
  seconds: number;
  transactions: number;
  friendbotCalls: number;
  /** Scenarios whose outcome is unknown (network): restart with `state`. */
  unknown: number;
  reports: Report[];
}

export interface ReplayOptions {
  /** Without: all scenarios. */
  ids?: string[];
  /** Scenarios run side by side, 8 by default: beyond that, the public testnet server limits the rate. */
  parallel?: number;
  /** String returned by `onState`, to resume. */
  state?: string;
  onEvent?: (event: ReplayEvent) => void;
  /** To be kept (by the caller): contains the secrets of the throwaway accounts. */
  onState?: (state: string) => void;
}

export function createReplay(deployment: Deployment, options: ReplayOptions = {}) {
  const before: ReplayState | undefined = options.state ? JSON.parse(options.state) : undefined;
  // Different contract code: the old state is worth nothing any more.
  const usable = before && before.wasm.core === deployment.wasm.core && before.wasm.commerce === deployment.wasm.commerce;
  const past = usable ? before : undefined;
  const ids = past?.ids ?? (options.ids ?? scenarios.map((s) => s.id)).map((id) => getScenario(id).id);
  const chain = new Chain(deployment.rpcUrl);
  const sessions = new Map<string, Session>();
  // A failed scenario is replayed from scratch on resumption.
  const finished: Record<string, Report> = Object.fromEntries(Object.entries(past?.finished ?? {}).filter(([, r]) => r.status === "passed"));
  const interrupted: Record<string, Report> = {};
  let stopped = false;
  let running = false;
  let started = Date.now();
  const treasury = new Treasury(chain, past?.treasury, () => changed());

  const totals = () => ({
    seconds: (past?.seconds ?? 0) + Math.round((Date.now() - started) / 1000),
    transactions: (past?.transactions ?? 0) + chain.transactions,
    friendbotCalls: (past?.friendbotCalls ?? 0) + chain.friendbotCalls,
  });
  const serialize = () => {
    const running = { ...past?.running };
    for (const [id, session] of sessions) running[id] = session.serialize();
    for (const id of Object.keys(finished)) delete running[id];
    const state: ReplayState = { version: 1, wasm: deployment.wasm, ids, treasury: treasury.serialize(), running, finished, ...totals() };
    return JSON.stringify(state);
  };
  function changed() {
    options.onState?.(serialize());
  }

  async function play(id: string) {
    const open = (state?: SessionState) => new Session(getScenario(id), deployment, { chain, fund: treasury.fund, state, onChange: changed });
    let session: Session;
    try {
      session = open(past?.running[id]);
    } catch {
      // A state from an earlier version of the scenario: played again from the start.
      session = open();
    }
    sessions.set(id, session);
    options.onEvent?.({ type: "scenario-start", id });
    try {
      await session.setup();
      while ((!session.done || session.status !== "passed") && !stopped) {
        const results = await session.next((seconds, why) => options.onEvent?.({ type: "wait", id, seconds, why }));
        for (const result of results) {
          options.onEvent?.({ type: "step", id, position: session.position, total: session.steps.length, result });
        }
      }
      if (!session.done || session.status !== "passed") return;
    } catch (e) {
      // A failure only affects this scenario.
      session.error ??= (e as Error).message;
      if (!(e instanceof NetworkError)) session.status = "failed";
      else {
        // Network outage: the state is kept, resumption continues at the same step.
        interrupted[id] = session.report();
        changed();
        options.onEvent?.({ type: "scenario-end", id, report: interrupted[id] });
        return;
      }
    }
    finished[id] = session.report();
    sessions.delete(id);
    changed();
    options.onEvent?.({ type: "scenario-end", id, report: finished[id] });
  }

  return {
    ids,
    serialize,
    /** Stops after the steps in progress; `serialize()` allows resuming. */
    stop() {
      stopped = true;
    },
    async run(): Promise<ReplaySummary> {
      if (running) throw new Error("this replay is already running");
      running = true;
      try {
        return await playAll();
      } finally {
        running = false;
      }
    },
  };

  async function playAll(): Promise<ReplaySummary> {
    started = Date.now();
    await treasury.keepCode([deployment.wasm.core, deployment.wasm.commerce]);
    // Longest first, so that waits overlap.
    const queue = ids.filter((id) => !finished[id]).sort((a, b) => estimate(getScenario(b)) - estimate(getScenario(a)));
    await Promise.all(
      Array.from({ length: options.parallel ?? 8 }, async () => {
        for (let id = queue.shift(); id && !stopped; id = queue.shift()) await play(id);
      }),
    );
    const reports = ids.flatMap((id) => {
      const report = finished[id] ?? interrupted[id];
      return report ? [report] : [];
    });
    const passed = reports.filter((r) => r.status === "passed").length;
    return {
      total: ids.length, passed, failed: reports.filter((r) => r.status === "failed").length,
      unknown: reports.filter((r) => r.status === "running").length, complete: ids.every((id) => finished[id]),
      ...totals(), reports,
    };
  }
}
