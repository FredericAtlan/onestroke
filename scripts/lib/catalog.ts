// The list of scenarios.
import business from "./scenarios/business.ts";
import failures from "./scenarios/failures.ts";
import chain from "./scenarios/link.ts";
import sites from "./scenarios/sites.ts";
import streams from "./scenarios/streams.ts";
import type { Scenario } from "./types.ts";

export const scenarios: Scenario[] = [...sites, ...failures, ...streams, ...business, ...chain];

export function getScenario(id: string): Scenario {
  const wanted = id.toUpperCase().replace(/\s*BIS$/, "B");
  const found = scenarios.find((s) => s.id === wanted);
  if (!found) throw new Error(`unknown scenario ${id}`);
  return found;
}

/** Approximate duration in seconds, setup included. */
export function estimate(s: Scenario) {
  const steps = s.steps.reduce((t, step) => t + (step.wait?.seconds ?? 0) + (step.kind === "pause" ? step.seconds : step.kind === "check" ? 1 : 7), 0);
  return 45 + steps;
}
