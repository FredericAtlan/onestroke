// A run kept in the tab only makes sense for the contracts AND the stories it was played with:
// if a step moved, was added or changed, resuming by position would play the wrong one.
import { scenarios, type Scenario } from "../../../scripts/lib/index.ts";
import { CIRCLE_TEMPLATES, SITE_TEMPLATES, scenarioFrom } from "./builder.ts";
import { deployment } from "./recorded.ts";

const signature = (s: Scenario) => JSON.stringify([
  s.id, s.commerce, s.roles.map((r) => [r.key, r.funds]),
  s.steps.flatMap((step) => (step.kind === "group" ? step.steps : [step])).map((step) =>
    [step.kind, step.label, "fn" in step ? step.fn : "", "by" in step ? step.by : ""]),
]);

/** FNV-1a, enough to tell two catalogues apart. */
function fingerprint(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, "0");
}

const stories = [...scenarios, ...[...SITE_TEMPLATES, ...CIRCLE_TEMPLATES].map((t) => scenarioFrom(t.config))];

export const VERSION = [
  deployment.wasm.core.slice(0, 8),
  deployment.wasm.commerce.slice(0, 8),
  fingerprint(stories.map(signature).join()),
].join("-");
