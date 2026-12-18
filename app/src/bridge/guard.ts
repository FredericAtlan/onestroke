// One send at a time: a second click is ignored while something is on its way.
export interface Sendable {
  phase: "idle" | "preparing" | "sending" | "waiting";
  problem?: { kind: string };
}

export type Band = "idle" | "sending" | "done" | "unsure" | "expired" | "failed" | "refused";

export const canSend = (run: Sendable | undefined, pending: boolean) =>
  !pending && (!run || (run.phase === "idle" && run.problem?.kind !== "network" && run.problem?.kind !== "expired" && run.problem?.kind !== "failed"));

export function bandOf(run: (Sendable & { hash?: string }) | undefined, pending: boolean): Band {
  if (pending || (run && run.phase !== "idle")) return "sending";
  if (run?.problem?.kind === "network") return "unsure";
  if (run?.problem) return run.problem.kind as Band;
  return run?.hash ? "done" : "idle";
}
