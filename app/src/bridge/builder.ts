// Build your own: a visitor's choices become an ordinary engine scenario, played by the same engine.
import { solveAllOrNothing, solveExact, solveGreedy } from "../../../solver/src/index.ts";
import type { Scenario, Step } from "../../../scripts/lib/index.ts";
import { units, UNIT } from "./attempts.ts";
import { money } from "./text.ts";

type Role = Scenario["roles"][number];
type Wait = NonNullable<Step["wait"]>;
type Run = Parameters<Wait["until"]>[0];

export type Delivery = "ontime" | "late1" | "late2" | "never";
export type Verdict = "approve" | "partial" | "refuse" | "silent" | "contest";

export interface SiteConfig {
  kind: "site";
  stages: number[];
  bondPct: number;
  advancePct: number;
  retentionPct: number;
  retentionMin: number;
  deadlineMin: number;
  contestMin: number;
  blockMin: number;
  latePeriodMin: number;
  latePct: number;
  lateCapPct: number;
  foreman: boolean;
  credit: boolean;
  suppliers: { name: string; pct: number }[];
  delivery: Delivery;
  verdict: Verdict;
  partialPct: number;
}

export interface CircleConfig {
  kind: "circle";
  companies: { name: string; cash: number }[];
  debts: { from: number; to: number; amount: number }[];
}

export type CustomConfig = SiteConfig | CircleConfig;

export const BASE_SITE: SiteConfig = {
  kind: "site", stages: [1_000], bondPct: 10, advancePct: 0, retentionPct: 0, retentionMin: 2,
  deadlineMin: 5, contestMin: 0, blockMin: 3, latePeriodMin: 1, latePct: 5, lateCapPct: 50,
  foreman: true, credit: false, suppliers: [], delivery: "ontime", verdict: "approve", partialPct: 90,
};

export const SITE_TEMPLATES: { id: string; label: string; config: SiteConfig }[] = [
  { id: "F1", label: "Normal job", config: BASE_SITE },
  { id: "F6", label: "Late builder", config: { ...BASE_SITE, delivery: "late2" } },
  { id: "F7", label: "With a supplier", config: { ...BASE_SITE, suppliers: [{ name: "Timber yard", pct: 40 }] } },
  { id: "F8", label: "Warranty", config: { ...BASE_SITE, retentionPct: 5 } },
  { id: "F10", label: "Three stages", config: { ...BASE_SITE, stages: [1_000, 1_000, 1_000] } },
  { id: "F11", label: "Advance", config: { ...BASE_SITE, advancePct: 30 } },
  { id: "D9", label: "Work refused", config: { ...BASE_SITE, verdict: "refuse" } },
  { id: "L1", label: "On credit", config: { ...BASE_SITE, credit: true, bondPct: 0 } },
];

export const EMPTY_CIRCLE: CircleConfig = {
  kind: "circle",
  companies: [{ name: "Company 1", cash: 0 }, { name: "Company 2", cash: 0 }],
  debts: [],
};

export const CIRCLE_TEMPLATES: { id: string; label: string; config: CircleConfig }[] = [
  { id: "B1", label: "Closed loop", config: { kind: "circle",
    companies: [{ name: "Mason", cash: 0 }, { name: "Glazier", cash: 0 }, { name: "Roofer", cash: 0 }],
    debts: [{ from: 0, to: 1, amount: 1_000 }, { from: 1, to: 2, amount: 1_000 }, { from: 2, to: 0, amount: 1_000 }] } },
  { id: "B2", label: "Only the difference", config: { kind: "circle",
    companies: [{ name: "Mason", cash: 200 }, { name: "Glazier", cash: 0 }],
    debts: [{ from: 0, to: 1, amount: 1_000 }, { from: 1, to: 0, amount: 800 }] } },
  { id: "B3", label: "Timber chain", config: { kind: "circle",
    companies: [{ name: "Joinery", cash: 10_000 }, { name: "Trader", cash: 0 }, { name: "Haulier", cash: 0 },
      { name: "Workshop", cash: 0 }, { name: "Wholesaler", cash: 1_000 }],
    debts: [{ from: 0, to: 4, amount: 9_000 }, { from: 0, to: 1, amount: 6_000 }, { from: 1, to: 2, amount: 6_000 },
      { from: 2, to: 3, amount: 6_000 }, { from: 3, to: 0, amount: 4_000 }, { from: 4, to: 2, amount: 15_000 }] } },
];

const LATE_PERIODS: Record<Delivery, number> = { ontime: 0, late1: 1, late2: 2, never: 0 };

/** Why this configuration cannot be signed; empty when it can. The contract checks again. */
export function problemsOf(c: CustomConfig): string[] {
  const out: string[] = [];
  const need = (ok: boolean, text: string) => ok || out.push(text);
  if (c.kind === "circle") {
    need(c.companies.length >= 2 && c.companies.length <= 6, "A circle holds 2 to 6 companies here.");
    need(c.companies.every((x) => x.name.trim().length > 0), "Every company needs a name.");
    need(c.companies.every((x) => (x.cash === 0 || x.cash >= 1) && x.cash <= 100_000), "Cash is 0, or goes from 1 to 100,000.");
    need(c.debts.length >= 1, "Add at least one invoice.");
    need(c.debts.length <= 16, "At most 16 invoices here.");
    need(c.debts.every((d) => d.from !== d.to), "A company cannot owe itself.");
    need(c.debts.every((d) => d.amount >= 1 && d.amount <= 100_000), "Each invoice goes from 1 to 100,000.");
    need(c.companies.every((_, i) => c.debts.filter((d) => d.from === i).length <= 8), "A company records at most 8 invoices.");
    return out;
  }
  const total = c.stages.reduce((t, a) => t + a, 0);
  const lateCap = c.latePct > 0 ? c.lateCapPct : 0;
  need(c.stages.length >= 1 && c.stages.length <= 16, "A plan holds 1 to 16 stages.");
  need(c.stages.every((a) => a >= 1) && total <= 100_000, "Each stage needs a price; all stages together stay under 100,000.");
  need(c.bondPct >= 0 && c.bondPct <= 100, "The bond goes from 0% to 100%.");
  need(lateCap >= 0 && lateCap < 100, "The penalty ceiling must stay under 100%.");
  need(c.latePct >= 0 && c.latePct <= 100, "The penalty per period goes from 0% to 100%.");
  need(c.advancePct >= 0 && c.advancePct < 100 - lateCap, "The advance plus the highest penalty must stay below the price.");
  need(c.retentionPct >= 0 && c.retentionPct <= 100, "The warranty share goes from 0% to 100%.");
  need(c.retentionPct === 0 || c.retentionMin >= 1, "A warranty needs a length.");
  const shares = [c.bondPct, c.advancePct, c.retentionPct, c.latePct, c.lateCapPct, ...c.suppliers.map((s) => s.pct)];
  need(shares.every((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6), "Percentages take two decimals at most.");
  need(c.verdict !== "partial" || (c.partialPct >= 1 && c.partialPct <= 99), "The share approved goes from 1% to 99%.");
  need(c.retentionPct === 0 || c.retentionMin <= 60, "A warranty lasts 60 minutes at most here.");
  need(c.deadlineMin >= 2 && c.deadlineMin <= 60, "The deadline goes from 2 to 60 minutes here.");
  need(c.blockMin >= 1 && c.blockMin <= 30, "The waiting period goes from 1 to 30 minutes here.");
  need(c.contestMin >= 0 && c.contestMin <= 30, "The contest delay goes from 0 to 30 minutes here.");
  need(c.latePct === 0 || (c.latePeriodMin >= 1 && c.latePeriodMin <= 10), "A penalty period lasts 1 to 10 minutes here.");
  need(c.suppliers.length <= 4, "At most 4 suppliers.");
  need([c.deadlineMin, c.contestMin, c.blockMin, c.latePeriodMin, c.retentionMin].every(Number.isInteger), "Delays are counted in whole minutes.");
  // Stages are declared one after the other: what each one waits for is taken from the next one's time.
  const stageWait = c.delivery === "never" ? 0
    : c.verdict === "approve" || c.verdict === "partial"
      ? (c.verdict === "partial" ? c.blockMin : (c.foreman ? c.contestMin : 0) + (c.retentionPct > 0 ? c.retentionMin : 0))
      : c.blockMin;
  const lastDeclared = (c.stages.length - 1) * stageWait;
  const window = LATE_PERIODS[c.delivery] ? (3 - LATE_PERIODS[c.delivery]) * c.latePeriodMin : c.deadlineMin;
  need(lastDeclared < window, LATE_PERIODS[c.delivery]
    ? "A late builder cannot also wait between stages this long: use one stage, shorter delays or longer periods."
    : "With these delays the last stage would miss the deadline: lengthen the deadline or shorten the delays.");
  need(c.suppliers.every((s) => s.pct >= 0.01) && c.suppliers.reduce((t, s) => t + s.pct, 0) <= 100, "Supplier shares must be above 0% and add up to 100% at most.");
  need(!c.credit || (c.advancePct === 0 && c.suppliers.length === 0), "On credit nothing is set aside, so there is no advance and no supplier share.");
  need(!c.credit || c.stages.length <= 8, "On credit, at most 8 stages.");
  need(c.verdict !== "partial" || c.foreman, "Only a site manager can approve part of the work.");
  need(c.verdict !== "contest" || (c.contestMin > 0 && c.foreman), "Contesting needs a site manager and a contest delay above 0.");
  return out;
}

/**
 * Share of the price the warranty really holds back. The contract counts it on the whole price, the
 * advance included, but the advance has already left: at most what remains after it can be kept.
 */
export const keptPct = (c: SiteConfig) => Math.max(0, Math.min(c.retentionPct, 100 - c.advancePct));

const net = (c: SiteConfig, amount: number) =>
  Math.round(amount * (1 - Math.min(LATE_PERIODS[c.delivery] * c.latePct, c.lateCapPct) / 100) * 100) / 100;

export function summaryOf(c: CustomConfig): { good: string; silent: string; risk?: string } {
  if (c.kind === "circle") {
    const total = c.debts.reduce((t, d) => t + d.amount, 0);
    const cash = c.companies.reduce((t, x) => t + x.cash, 0);
    return {
      good: `${money(total)} of invoices and ${money(cash)} of cash: the matching program settles as many invoices as the cash allows. A recorded debt can be settled in this round, even before it is due.`,
      silent: "If no round is closed, every invoice simply stays open and each company keeps its money.",
    };
  }
  const total = c.stages.reduce((t, a) => t + a, 0);
  const bond = (total * c.bondPct) / 100;
  const advance = (total * c.advancePct) / 100;
  const held = c.credit ? "Nothing is set aside: approval creates a debt of the owner." : `${money(total)} is held safely.`;
  const shared = c.suppliers.map((x) => ({ name: x.name, amount: (total * x.pct) / 100 }));
  const own = total - shared.reduce((t, x) => t + x.amount, 0);
  const others = shared.map((x) => `, ${x.name} receives ${money(x.amount)}`).join("");
  const kept = (total * keptPct(c)) / 100;
  const later = kept ? `, ${money(kept)} when the warranty ends` : "";
  const timing = advance || kept ? ` Of the ${money(total)}: ${money(advance)} at signature, ${money(total - advance - kept)} on approval${later}.` : "";
  const capped = keptPct(c) < c.retentionPct
    ? ` The warranty share (${money(c.retentionPct)}%) is more than what is left after the advance: all that is left is kept.` : "";
  return {
    good: `${held} When the work is approved the builder receives ${money(own)} in all${others}${bond ? `, and the builder gets the ${money(bond)} bond back` : ""}.${timing}${capped}`,
    silent: c.credit
      ? "If the builder never declares the work done, no debt is ever created."
      : `If the builder declares nothing by the deadline, the owner gets back ${money(total - advance)}${bond ? ` and receives the ${money(bond)} bond` : ""}.`,
    risk: advance > bond ? `${money(advance - bond)} of the advance would be lost if the builder disappears. No contract recovers it.` : undefined,
  };
}

/** Cash-and-invoices input of the matching program, computed on this device. */
function clearingInput(c: CircleConfig) {
  const net = c.companies.map((x) => units(x.cash));
  return {
    participants: net.map((balance) => ({ balance })),
    debts: c.debts.map((d, i) => ({ id: BigInt(i + 1), debtor: d.from, creditor: d.to, amount: units(d.amount), age: 0, eligibleFrom: 0n })),
    creditLines: [],
    config: { scoreBase: 4n, ageCap: 12 },
  };
}

export function methodsOf(c: CircleConfig) {
  if (problemsOf(c).length) return undefined;
  const input = clearingInput(c);
  const solved = [
    ["Pay everything or nothing", solveAllOrNothing(input)],
    ["Largest invoice first", solveGreedy(input)],
    ["Matching program", solveExact(input)],
  ] as const;
  return solved.map(([title, s]) => ({
    title,
    volume: Number(s.settledVolume) / UNIT,
    settled: c.debts.map((_, i) => Boolean((s.mask >> BigInt(i)) & 1n)),
  }));
}

const role = (key: string, label: string, member: boolean, funds = 0): Role => ({ key, label, member, funds });

function circleScenario(c: CircleConfig): Scenario {
  const key = (i: number) => `co${i + 1}`;
  const core = (by: string, fn: string, args: (r: Run) => object, label: string, wait?: Wait): Step =>
    ({ kind: "call", contract: "core", by, fn, args, label, wait });
  const steps: Step[] = [];
  c.companies.forEach((x, i) => {
    if (x.cash > 0) steps.push(core(key(i), "deposit", (r) => ({ member: r.address(key(i)), amount: units(x.cash) }), `${x.name} brings ${x.cash} into the circle`));
  });
  c.debts.forEach((d, n) => {
    const reference = new Uint8Array(32);
    reference[31] = n + 1;
    steps.push(core(key(d.from), "register_debt", (r) => ({ debtor: r.address(key(d.from)), creditor: r.address(key(d.to)), amount: units(d.amount), reference }),
      `${c.companies[d.from]!.name} records a debt of ${d.amount} to ${c.companies[d.to]!.name}`));
  });
  const solvent = c.companies.every((x, i) => x.cash + c.debts.reduce((t, d) => t + (d.to === i ? d.amount : 0) - (d.from === i ? d.amount : 0), 0) >= 0);
  steps.push(core("manager", "close_round", (r) => ({ caller: r.address("manager") }),
    solvent ? "The circle manager closes the round: every company can cover its balance, so all invoices are settled" : "The circle manager closes the round"));
  if (!solvent) {
    const mask = solveExact(clearingInput(c)).mask;
    if (mask !== 0n) {
      steps.push(core("solver", "propose", async (r) => ({ solver: r.address("solver"), round: (await r.read("core", "round")).number, mask }),
        "The matching program proposes which invoices to settle"));
    }
    steps.push(core("solver", "finalize", async (r) => ({ round: (await r.read("core", "round")).number }), mask !== 0n ? "The round is closed for good" : "No invoice can be paid with this cash: the round ends, nothing settled", {
      seconds: 30, why: "proposal window", until: async (r) => Number((await r.read("core", "round")).window_end),
    }));
  }
  return {
    id: "CUSTOM-CIRCLE", group: "B", title: "Your circle of debts", commerce: false, balances: {},
    explanation: "Built by you.", expected: "Every invoice the cash allows is settled.",
    roles: [...c.companies.map((x, i) => role(key(i), x.name, true, x.cash)), role("solver", "Matching program", false)],
    steps,
  };
}

function siteScenario(c: SiteConfig): Scenario {
  const total = c.stages.reduce((t, a) => t + a, 0);
  // The contract signs a plan only when the money is held: on credit, each stage is its own order.
  const plan = c.stages.length > 1 && !c.credit;
  const suppliers = c.suppliers.map((s, i) => ({ ...s, key: `supplier${i + 1}` }));
  const idOf = (r: Run, i: number): bigint => (plan ? r.saved.plan.id[i] : r.saved[`work${i}`].id);
  const read = (r: Run, i: number) => r.read("commerce", "order", { id: idOf(r, i) });
  const late = LATE_PERIODS[c.delivery];
  const approver = c.foreman ? "foreman" : "owner";

  const terms = (r: Run, amount: number, n: number) => {
    const deliver = r.now() + c.deadlineMin * 60;
    const reference = new Uint8Array(32);
    reference[31] = n + 1;
    return {
      seller: r.address("artisan"), buyer: r.address("owner"), foreman: c.foreman ? r.address("foreman") : undefined,
      amount: units(amount), bond: units((amount * c.bondPct) / 100), advance: units((amount * c.advancePct) / 100),
      secured: !c.credit,
      shares: suppliers.map((s) => ({ to: r.address(s.key), bps: Math.round(s.pct * 100) })),
      offer_until: BigInt(deliver - 5), deliver_until: BigInt(deliver),
      end_limit: BigInt(deliver + (late ? 3 * c.latePeriodMin * 60 : 0)),
      contest_delay: BigInt(c.contestMin * 60), block_delay: BigInt(c.blockMin * 60), payment_delay: 0n,
      late_period: BigInt(c.latePeriodMin * 60), late_bps: Math.round(c.latePct * 100),
      late_cap_bps: c.latePct ? Math.round(c.lateCapPct * 100) : 0,
      retention_bps: Math.round(c.retentionPct * 100), retention_delay: BigInt(c.retentionPct ? c.retentionMin * 60 : 0),
      reference,
    };
  };
  const call = (by: string, fn: string, args: (r: Run) => object | Promise<object>, label: string, wait?: Wait): Step =>
    ({ kind: "call", contract: "commerce", by, fn, args, label, wait });
  const dated = (i: number, why: string, seconds: number, date: (o: any) => number): Wait =>
    ({ seconds, why, until: async (r) => date(await read(r, i)) });
  const release = (i: number, label: string, wait: Wait) => call("stranger", "execute", (r) => ({ id: idOf(r, i) }), label, wait);

  const steps: Step[] = plan
    ? [{ kind: "call", contract: "commerce", by: "owner", fn: "sign_plan", save: "plan",
        label: c.credit ? "Everyone signs the plan on credit" : `Everyone signs the plan: ${total} held safely`,
        args: (r) => ({ stages: c.stages.map((a, i) => terms(r, a, i)) }) }]
    : c.stages.flatMap((amount, i): Step[] => {
        const of = c.stages.length > 1 ? `Stage ${i + 1}: ` : "";
        return [
          { kind: "call", contract: "commerce", by: "artisan", fn: "propose_order", save: `work${i}`,
            label: `${of}The builder proposes the job for ${amount}`,
            args: (r) => ({ terms: (r.saved[`work${i}`] = { terms: terms(r, amount, i) }).terms }) },
          call("owner", "sign_order", async (r) => ({ id: idOf(r, i), terms_hash: await r.read("commerce", "terms_hash", { terms: r.saved[`work${i}`].terms }) }),
            c.credit ? `${of}The owner signs on credit: nothing is set aside` : `${of}The owner signs: ${amount} held safely`),
        ];
      });

  c.stages.forEach((amount, i) => {
    const of = c.stages.length > 1 ? `Stage ${i + 1}: ` : "";
    if (c.delivery === "never") {
      steps.push(release(i, `${of}nothing was declared, the date has passed`, dated(i, "end of the deadline", c.deadlineMin * 60, (o) => Number(o.terms.end_limit))));
      return;
    }
    steps.push(call("artisan", "declare_delivery", (r) => ({ id: idOf(r, i), proof: new Uint8Array(32).fill(9) }), `${of}the builder declares the work done`,
      late ? dated(i, `late period ${late}`, c.deadlineMin * 60, (o) => Number(o.terms.deliver_until) + (late - 1) * c.latePeriodMin * 60 + 1) : undefined));
    const resolve = () => release(i, `${of}the waiting period is over`, dated(i, "waiting period", c.blockMin * 60, (o) => Number(o.resolve_at)));
    if (c.verdict === "silent") return void steps.push(resolve());
    if (c.verdict === "refuse") {
      return void steps.push(call(approver, "reject", (r) => ({ id: idOf(r, i) }), `${of}the work is refused`), resolve());
    }
    if (!c.foreman && c.verdict === "approve") {
      steps.push(call("owner", "accept", (r) => ({ id: idOf(r, i) }), `${of}the owner approves and pays`));
    } else {
      const share = c.verdict === "partial" ? c.partialPct / 100 : 1;
      const value = Math.round(net(c, amount) * share * 100) / 100;
      // The contract fixed the penalty when the work was declared: never approve more than what is left.
      const approved = async (r: Run) => {
        const order = await read(r, i);
        const left = BigInt(order.terms.amount) - BigInt(order.penalty);
        const asked = units(value);
        return { id: idOf(r, i), amount: asked < left ? asked : left };
      };
      steps.push(call(approver, "validate", approved, `${of}approval of ${value}`));
      if (c.verdict === "partial") return void steps.push(resolve());
      if (c.verdict === "contest") {
        return void steps.push(call("owner", "contest", (r) => ({ id: idOf(r, i) }), `${of}the owner contests`), resolve());
      }
      if (c.contestMin > 0 && c.foreman) {
        steps.push(release(i, `${of}the contest delay is over`, dated(i, "contest delay", c.contestMin * 60, (o) => Number(o.validated_at) + c.contestMin * 60)));
      }
    }
    if (c.retentionPct > 0) {
      steps.push(release(i, `${of}the warranty ends`, dated(i, "end of the warranty", c.retentionMin * 60, (o) => Number(o.held_until))));
    }
  });

  if (c.credit && c.delivery !== "never" && (c.verdict === "approve" || c.verdict === "partial")) {
    steps.push(
      { kind: "call", contract: "core", by: "owner", fn: "deposit", args: (r) => ({ member: r.address("owner"), amount: units(total) }), label: `The owner brings ${total} into the circle` },
      { kind: "call", contract: "core", by: "manager", fn: "close_round", args: (r) => ({ caller: r.address("manager") }), label: "Cancel-out round: the debt is paid" },
    );
  }
  const bond = (total * c.bondPct) / 100;
  return {
    id: "CUSTOM-SITE", group: "F", title: "Your worksite", commerce: true, balances: {},
    explanation: "Built by you.", expected: summaryOf(c).good,
    roles: [
      // A long plan is one heavy signature: whoever sends it needs more than the usual test XLM for its fee.
      { ...role("owner", "Owner", true, total), xlm: 15 + 25 * (c.stages.length - 1) },
      role("artisan", "Builder", true, Math.ceil(bond) + 100),
      ...(c.foreman ? [role("foreman", "Site manager", false)] : []),
      ...suppliers.map((s) => role(s.key, s.name, true)),
      role("stranger", "Stranger", false),
    ],
    steps,
  };
}

export const scenarioFrom = (c: CustomConfig): Scenario => (c.kind === "circle" ? circleScenario(c) : siteScenario(c));
