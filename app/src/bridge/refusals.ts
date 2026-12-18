// A refusal that is already on the chain, shown before the visitor waits for accounts of their own.
import type { Scenario } from "../../../scripts/lib/index.ts";
import { recorded } from "./recorded.ts";
import { stepLabel } from "./text.ts";

/** The recorded story that stands for a kind of story which shows no failed transaction itself. */
const STANDS_FOR: Partial<Record<Scenario["group"], string>> = { B: "B11", C: "C6" };

const onChain = (id: string) => recorded.byId.get(id)?.results.filter((r) => r.kind === "refused" && r.url) ?? [];

export function recordedRefusal(scenario: Scenario) {
  const own = onChain(scenario.id).length > 0;
  const id = own ? scenario.id : STANDS_FOR[scenario.group] ?? "D1";
  const results = onChain(id);
  if (!results.length) return;
  const keys = scenario.roles.map((r) => r.key);
  return {
    id,
    own,
    reason: results[0]!.refusal?.message,
    proofs: results.slice(0, 2).map((r) => ({ label: stepLabel(r.label, keys), url: r.url! })),
  };
}
