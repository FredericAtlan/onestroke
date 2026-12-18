// Messages between the screen and the engine worker.
import type { Report, SessionState, Verification, ReplaySummary } from "../../../scripts/lib/index.ts";
import type { CustomConfig } from "./builder.ts";

export type RunSpec = { kind: "story"; id: string } | { kind: "custom"; config: CustomConfig };

/** An action added by the visitor at a given position. */
export interface Inserted {
  at: number;
  attempt: string;
  reason?: string;
}

export interface SavedRun {
  /** Shared by the copies of a run in duplicated tabs. */
  id?: string;
  spec: RunSpec;
  session: SessionState;
  inserted: Inserted[];
  offStory: boolean;
  /** Steps the visitor triggered in place of the automatic timer. */
  mine?: number[];
}

export interface Deadline {
  /** Chain time, unix seconds. */
  at: number;
  text: string;
}

export interface Snapshot {
  key: string;
  report: Report;
  inserted: Inserted[];
  position: number;
  offStory: boolean;
  phase: "idle" | "preparing" | "sending" | "waiting";
  message?: string;
  /** Last transaction sent, shown as soon as it leaves. */
  hash?: string;
  wait?: { until: number; why: string };
  deadline?: Deadline;
  /** Every order still open: what happens to it if nobody acts. */
  outcomes?: (Deadline & { id: string })[];
  /** The next step is a public call the automatic timer would make: the visitor may make it. */
  bot?: { at: number };
  /** Steps the visitor triggered in place of the automatic timer. */
  mine?: number[];
  problem?: { kind: "network" | "failed" | "expired" | "refused"; message: string };
  slow?: boolean;
  runningAll?: boolean;
}

export type ToWorker =
  | { type: "open"; key: string; spec: RunSpec; saved?: SavedRun }
  | { type: "advance"; key: string; all: boolean }
  | { type: "prepare"; key: string }
  | { type: "attempt"; key: string; attempt: string }
  | { type: "stop"; key: string }
  | { type: "drop"; key: string }
  | { type: "bot"; key: string }
  | { type: "verify"; request: number; report: Report }
  | { type: "replay"; state?: string; id: string }
  | { type: "replay-stop" };

export interface ReplayProgress {
  position: number;
  total: number;
  wait?: { until: number; why: string };
}

export type FromWorker =
  | { type: "snapshot"; snapshot: Snapshot; saved: SavedRun }
  | { type: "verified"; request: number; results?: Verification[]; error?: string }
  | { type: "replay-scenario"; id: string; progress?: ReplayProgress; report?: Report }
  | { type: "replay-state"; state: string }
  | { type: "replay-end"; summary?: ReplaySummary; error?: string };
