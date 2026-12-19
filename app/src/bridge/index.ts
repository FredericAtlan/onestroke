// The only door between the screen and the engine.
export { END, beatsOf, outcomeText, runOf, sceneOf, frameOf, totalOf } from "./model.ts";
export { stories, storyById, findScenario, passedCount, GROUPS, type StoryCard, type Group } from "./catalog.ts";
export { story, QUESTIONS, type Question } from "./stories.ts";
export * from "./text.ts";
export * from "./types.ts";
export { flowsBetween, clearedDebts, SAFE, FUND, type Flow } from "./flows.ts";
export { engine, useLive, useEngineDown, useRestarts, ENGINE_DOWN, type Live, type ReplayItem } from "./client.ts";
export { bandOf, canSend, type Band } from "./guard.ts";
export { recordedRefusal } from "./refusals.ts";
export { recorded, recordedJson, recordingIsCurrent, deployment } from "./recorded.ts";
export { attemptsFor, type Attempt } from "./attempts.ts";
export {
  scenarioFrom, problemsOf, summaryOf, methodsOf, keptPct,
  BASE_SITE, SITE_TEMPLATES, EMPTY_CIRCLE, CIRCLE_TEMPLATES,
  type CustomConfig, type SiteConfig, type CircleConfig, type Delivery, type Verdict,
} from "./builder.ts";
export { knownLimits, judgeItems, proofRow } from "./proofs.ts";
export { spark, medianFee, type Lane, type Invoice, type Round } from "./spark.ts";
export { pilot, pilotFacts, pilotBestOrder, pilotCash, solvePilot, METHODS, type MethodKey } from "./pilot.ts";
export { compare, financingAvoided, nettingCash, oneByOneCash, type Comparison } from "./value.ts";
export type { RunSpec, Snapshot } from "./protocol.ts";
export type { Report, Scenario, Verification } from "../../../scripts/lib/index.ts";
export { playedScenario } from "./play.ts";
export { tabStore } from "./storage.ts";
