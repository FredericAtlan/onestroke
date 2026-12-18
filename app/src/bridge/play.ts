// The scenario a live run really plays: the story, a stranger who may try to cheat, and the
// visitor's actions at their place. The worker and the screen build it the same way.
import { getScenario, type Scenario, type Step } from "../../../scripts/lib/index.ts";
import { attemptsFor, attemptStep } from "./attempts.ts";
import { scenarioFrom } from "./builder.ts";
import { END } from "./model.ts";
import type { Inserted, RunSpec } from "./protocol.ts";

/** Puts a visitor action at its place; a placeholder keeps the story from being "finished". */
export function insert(scenario: Scenario, at: number, step: Step) {
  const atEnd = at >= scenario.steps.length;
  scenario.steps.splice(at, 0, step);
  if (atEnd) scenario.steps.push({ kind: "pause", seconds: 0, label: END });
}

export function playedScenario(spec: RunSpec, inserted: Inserted[] = []): Scenario {
  const base = spec.kind === "story" ? getScenario(spec.id) : scenarioFrom(spec.config);
  const roles = [...base.roles];
  if (!roles.some((r) => r.key === "stranger")) roles.push({ key: "stranger", label: "Stranger", member: false, funds: 0 });
  const scenario = { ...base, roles, steps: [...base.steps] };
  for (const item of inserted) {
    const attempt = attemptsFor(scenario).find((a) => a.id === item.attempt);
    if (attempt) insert(scenario, item.at, attemptStep(attempt, attempt.kind === "cheat" || !!item.reason, item.reason as never));
  }
  return scenario;
}
