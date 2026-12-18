// The list of stories, built from the engine's scenarios. No count is written by hand.
import { estimate, getScenario, scenarios, type Scenario } from "../../../scripts/lib/index.ts";
import { recorded } from "./recorded.ts";
import { story, type Question } from "./stories.ts";
import { plain } from "./text.ts";

export type Group = Scenario["group"];

export const GROUPS: { key: Group; label: string; hint: string }[] = [
  { key: "F", label: "Worksite", hint: "Orders, approvals and payment" },
  { key: "D", label: "Worksite trouble", hint: "Fraud, silence, delays, disputes" },
  { key: "C", label: "Paid by time", hint: "Check-ins and a ceiling" },
  { key: "B", label: "Between businesses", hint: "Invoices cancelled against each other" },
  { key: "L", label: "Site to supply chain", hint: "Approved work becomes a debt" },
];

export interface StoryCard {
  id: string;
  code: string;
  group: Group;
  question: Question;
  title: string;
  line: string;
  seconds: number;
  waits: boolean;
  refuses: boolean;
  recorded: "passed" | "failed" | "running" | "none";
}

export const stories: StoryCard[] = scenarios.map((s) => ({
  id: s.id,
  code: s.id,
  group: s.group,
  question: story(s.id)?.question ?? "well",
  title: plain(s.title),
  line: story(s.id)?.sentences[0] ?? plain(s.explanation),
  seconds: estimate(s),
  waits: s.steps.some((step) => step.wait || step.kind === "pause"),
  refuses: s.steps.some((step) => step.kind === "refused"),
  recorded: recorded.byId.get(s.id)?.status ?? "none",
}));

export const storyById = new Map(stories.map((s) => [s.id, s]));
export const findScenario = (id: string) => (storyById.has(id) ? getScenario(id) : undefined);
export const passedCount = stories.filter((s) => s.recorded === "passed").length;
