// Turns the engine's scenarios and reports into scenes and runs.
import { EXPLORER, type Money, type Report, type Scenario, type Step, type StepResult } from "../../../scripts/lib/index.ts";
import { why } from "./stories.ts";
import { money, plain, roleName, stepLabel } from "./text.ts";
import type { Actor, Beat, Call, Frame, Run, Scene } from "./types.ts";

const LOOKS = new Set([
  "owner", "artisan", "foreman", "joinery", "trader", "haulier", "workshop", "wholesaler",
  "financier", "sawmill", "manager", "stranger", "solver", "supplier",
]);

function lookOf(key: string, label: string): string {
  if (/supplier/i.test(label)) return "supplier";
  if (key === "second") return "artisan";
  if (key === "foreman2") return "foreman";
  if (key === "solver2") return "solver";
  if (key === "bot" || key === "broke" || key.startsWith("robot")) return "timer";
  return LOOKS.has(key) ? key : "business";
}

/** Label of the placeholder step the worker appends after a visitor action. */
export const END = "__end";

const signersOf = (step: Step): string[] =>
  step.kind === "group" ? step.steps.flatMap(signersOf) : "by" in step ? [step.by] : [];

export function sceneOf(scenario: Scenario, withStranger = false): Scene {
  const signers = new Set(scenario.steps.flatMap(signersOf));
  const actors: Actor[] = [];
  const robots = scenario.roles.filter((r) => r.key.startsWith("robot"));
  for (const role of scenario.roles) {
    if (role.key.startsWith("robot") && robots.length > 1) continue;
    if (role.key === "stranger" && !withStranger && !signers.has("stranger")) continue;
    actors.push({
      key: role.key,
      name: roleName(role.key, role.label),
      kind: role.member || role.funds > 0 ? "money" : "helper",
      look: lookOf(role.key, role.label),
      count: 1,
    });
  }
  if (robots.length > 1) actors.push({ key: "robots", name: roleName("robots"), kind: "helper", look: "timer", count: robots.length });
  const ring = scenario.group === "B" || scenario.group === "L";
  if (ring && signers.has("manager")) actors.push({ key: "manager", name: roleName("manager"), kind: "helper", look: "manager", count: 1 });
  // Between businesses nothing is held: what matters is what is still owed.
  return { layout: ring ? "ring" : "site", actors, safe: scenario.commerce && !ring };
}

export function frameOf(m: Money): Frame {
  const holdings: Frame["holdings"] = {};
  for (const key of new Set([...Object.keys(m.wallets), ...Object.keys(m.balances)])) {
    const inCircle = m.balances[key] ?? 0;
    holdings[key] = { total: round((m.wallets[key] ?? 0) + inCircle), inCircle };
  }
  return {
    holdings,
    held: m.locked,
    fund: m.fund,
    debts: m.debts.map((d) => ({ from: d.debtor, to: d.creditor, amount: d.amount })),
    at: m.at,
  };
}
const round = (n: number) => Math.round(n * 1e7) / 1e7;

/** Everything that exists in the story: it must never change. */
export const totalOf = (f: Frame) =>
  round(Object.values(f.holdings).reduce((t, h) => t + h.total, 0) + f.held + f.fund);

const callOf = (r: StepResult, roles: Scenario["roles"], keys: string[]): Call => ({
  label: stepLabel(r.label, keys),
  signer: r.role,
  signerName: r.role && roleName(r.role, roles.find((x) => x.key === r.role)?.label),
  kind: r.kind,
  fn: r.fn,
  contract: r.contract,
  tx: r.tx,
  url: r.url,
  detail: r.detail && plain(r.detail),
  refusal: r.refusal && { message: r.refusal.message, onChain: r.refusal.onChain },
});

/** A step of the story, played or not. */
function beatOf(step: Step, index: number, results: StepResult[], scenario: Scenario): Beat {
  const keys = scenario.roles.map((r) => r.key);
  const first = results[0];
  const leaf: Step = step.kind === "group" ? step.steps[0]! : step;
  const fn = leaf.kind === "call" || leaf.kind === "refused" ? leaf.fn : leaf.kind === "keeper" ? "execute" : undefined;
  const kind = first?.kind ?? (leaf.kind === "refused" ? "refused" : leaf.kind === "check" || leaf.kind === "pause" ? "checked" : "done");
  const label = step.label ?? (step.kind === "pause" ? "Time passes" : "Step");
  return {
    index,
    label: stepLabel(label, keys),
    why: step.kind === "pause" ? "The clock of the chain keeps running." : why(kind, first?.fn ?? fn, label),
    kind,
    calls: results.map((r) => callOf(r, scenario.roles, keys)),
    signers: signersOf(step),
    after: results.length ? frameOf(results[results.length - 1]!) : undefined,
  };
}

export function beatsOf(scenario: Scenario, results: StepResult[]): Beat[] {
  return scenario.steps.flatMap((step, i) =>
    step.label === END ? [] : [beatOf(step, i, results.filter((r) => r.index === i), scenario)],
  );
}

/** What a finished run obtained, with the characters' names instead of the engine's keys. */
export function outcomeText(text: string, roles: Scenario["roles"]) {
  let out = text;
  for (const role of roles) {
    out = out.replace(new RegExp(`(?<=[:,] )${role.key}(?= \\d)`, "g"), roleName(role.key, role.label));
  }
  out = out.replace(/\b(\d+) ([a-z]+)\(s\)/g, (_, n: string, word: string) => `${n} ${word}${n === "1" ? "" : "s"}`);
  return plain(out);
}

export function runOf(scenario: Scenario, report: Report | undefined): Run {
  const link = (kind: "contract" | "account", id: string) => `${EXPLORER}/${kind}/${id}`;
  const names: Record<string, string> = { core: "Money and debts contract", commerce: "Worksite contract", token: "Test currency" };
  // A visitor's own story has no final balances written in advance: show what was read, claim no more.
  const custom = scenario.id.startsWith("CUSTOM");
  const last = report?.results.at(-1);
  const read = custom && last && report?.status === "passed"
    ? Object.entries(frameOf(last).holdings).map(([k, h]) => `${roleName(k, scenario.roles.find((r) => r.key === k)?.label)} ${money(h.total)}`).join(" · ")
    : undefined;
  return {
    custom,
    start: report?.start && frameOf(report.start),
    beats: beatsOf(scenario, report?.results ?? []),
    status: report?.status ?? "none",
    expected: plain(scenario.expected),
    obtained: read ?? (report ? outcomeText(report.obtained, scenario.roles) : "Not run yet"),
    contracts: Object.entries(report?.contracts ?? {}).map(([k, id]) => ({ name: names[k] ?? k, id, url: link("contract", id) })),
    accounts: Object.entries(report?.accounts ?? {}).map(([k, address]) => ({
      name: roleName(k, scenario.roles.find((r) => r.key === k)?.label),
      address,
      url: link("account", address),
    })),
  };
}
