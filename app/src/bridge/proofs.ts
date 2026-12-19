// What a judge can check, and the limits, taken from the project README.
import readme from "../../../README.md?raw";
import { findScenario, storyById } from "./catalog.ts";
import { recorded } from "./recorded.ts";
import { money } from "./text.ts";
import { frameOf } from "./model.ts";

export const knownLimits: string[] = (readme.split("## Known limits")[1]?.split("\n## ")[0] ?? "")
  .split(/\n- /)
  .slice(1)
  .map((item) => item.replace(/\s+/g, " ").replace(/`|\*\*/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim());

const owedAtStart = (id: string) => {
  const report = recorded.byId.get(id);
  const most = Math.max(0, ...(report?.results.map((r) => r.debts.reduce((t, d) => t + d.amount, 0)) ?? []));
  return money(most);
};

/** `live`: played on testnet in about a minute. The others open on their recorded run. */
export const judgeItems = [
  { id: "F1", live: true, claim: "An approved job pays the builder and returns his bond, from money that was held safely.", check: "Run it, then open the audit: four transactions, and the money after each one." },
  { id: "D1", live: true, claim: "A fake site manager is turned away and nothing moves.", check: "The refused attempts are real failed transactions on the testnet. Open them." },
  { id: "B3", live: false, claim: `A matching program settles part of ${owedAtStart("B3")} of chained invoices that paying all or nothing leaves untouched.`, check: "Compare the three methods on Home, then audit the round in the story." },
  { id: "L1", live: false, claim: "Approved work becomes a debt, and one transaction clears the chain behind it.", check: "Watch it and see the round clear every debt at once, in one transaction." },
  { id: "D9B", live: false, claim: "If the site manager stays silent, each side takes back its own money.", check: "Watch the countdown, then compare with the signed rules." },
].filter((j) => findScenario(j.id));

/** Transactions behind a recorded story, for the table of proofs. */
export function proofRow(id: string) {
  const report = recorded.byId.get(id);
  const txs = report?.results.filter((r) => r.url) ?? [];
  const last = report?.results[report.results.length - 1];
  return {
    card: storyById.get(id)!,
    transactions: txs.length,
    refusals: report?.results.filter((r) => r.kind === "refused").length ?? 0,
    last: txs[txs.length - 1]?.url,
    money: last ? frameOf(last) : undefined,
  };
}
