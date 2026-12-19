// The home page scene. Every figure is read from recorded testnet runs (deployments/scenarios.json)
// and from the fees measured on Horizon (fees.json, written by tools/measure-fees.mjs).
import type { Report } from "../../../scripts/lib/index.ts";
import feesFile from "./fees.json";
import { findScenario } from "./catalog.ts";
import { frameOf, sceneOf } from "./model.ts";
import { recorded } from "./recorded.ts";
import type { Debt, Frame } from "./types.ts";

export interface Invoice {
  from: string;
  to: string;
  amount: number;
  /** The netting transaction that settled it, or -1 if it is still open. */
  round: number;
}

/** One netting transaction: every invoice it holds is settled at the same instant. */
export interface Round {
  url: string;
  /** What has changed hands once it has gone through, since the start. */
  moved: number;
}

export interface Lane {
  invoices: Invoice[];
  rounds: Round[];
  cleared: number;
  /** Money that changed hands: what ended up in other hands than at the start. */
  moved: number;
  /** What the members put into the circle in this run. */
  deposited: number;
  /** Fees of its transactions, in XLM; unknown if they were not measured. */
  fees?: number;
  transactions: number;
  seconds: number;
}

const STROOPS = 1e7;
const fees = feesFile as {
  demo: { count: number; medianStroops: number };
  runs: Record<string, { transactions: string[]; stroops: number }>;
};

const names = (id: string) => {
  const scenario = findScenario(id);
  const actors = scenario ? sceneOf(scenario).actors : [];
  return (key: string) => actors.find((a) => a.key === key)?.name ?? key;
};

const sum = (list: { amount: number }[]) => list.reduce((t, d) => t + d.amount, 0);
const fullestDebts = (report: Report): Debt[] =>
  [...report.results].sort((a, b) => b.debts.length - a.debts.length)[0]!.debts.map((d) => ({ from: d.debtor, to: d.creditor, amount: d.amount }));

/** What each account gained or lost between two readings. */
function changes(start: Frame, end: Frame) {
  const keys = new Set([...Object.keys(start.holdings), ...Object.keys(end.holdings)]);
  return [...keys].map((k) => (end.holdings[k]?.total ?? 0) - (start.holdings[k]?.total ?? 0));
}

/** The fees are only shown if they were measured on these very transactions. */
function feesOf(id: string, txs: string[]) {
  const run = fees.runs[id];
  return run && run.transactions.join() === txs.join() ? run.stroops / STROOPS : undefined;
}

function lane(id: string): Lane | undefined {
  const report = recorded.byId.get(id);
  if (!report?.start || !report.results.length) return;
  const start = frameOf(report.start);
  const end = frameOf(report.results.at(-1)!);
  const before = fullestDebts(report);
  const name = names(id);
  const invoices: Invoice[] = before.map((d) => ({ from: name(d.from), to: name(d.to), amount: d.amount, round: -1 }));
  const rounds: Round[] = [];
  const movedSince = (frame: Frame) => changes(start, frame).reduce((t, x) => t + Math.max(0, x), 0);
  const fullest = report.results.findIndex((r) => r.debts.length === before.length);
  for (const result of report.results.slice(fullest + 1)) {
    if (!result.url) continue;
    const left = result.debts.map((d) => ({ from: d.debtor, to: d.creditor, amount: d.amount }));
    const gone = before.flatMap((d, i) => {
      if (invoices[i]!.round >= 0) return [];
      const at = left.findIndex((x) => x.from === d.from && x.to === d.to && x.amount === d.amount);
      if (at < 0) return [i];
      left.splice(at, 1);
      return [];
    });
    if (!gone.length) continue;
    for (const i of gone) invoices[i]!.round = rounds.length;
    rounds.push({ url: result.url, moved: movedSince(frameOf(result)) });
  }
  const txs = report.results.flatMap((r) => (r.tx ? [r.tx] : []));
  const inCircle = (balances: Record<string, number>) => Object.values(balances).reduce((t, x) => t + x, 0);
  const deposited = report.results.reduce((t, r, i) =>
    r.fn === "deposit" ? t + inCircle(r.balances) - inCircle((report.results[i - 1] ?? report.start!).balances) : t, 0);
  return {
    deposited,
    invoices,
    rounds,
    cleared: sum(invoices.filter((i) => i.round >= 0)),
    moved: movedSince(end),
    fees: feesOf(id, txs),
    transactions: txs.length,
    seconds: Math.round((Date.parse(report.results.at(-1)!.at) - Date.parse(report.start.at)) / 1000),
  };
}

/** The two transactions of the building site that come before its netting round. */
function before() {
  const results = recorded.byId.get("L1")?.results ?? [];
  const approval = results.find((r) => r.fn === "validate" && r.url);
  const deposit = results.find((r) => r.fn === "deposit" && r.url);
  return approval && deposit ? { approval: approval.url!, deposit: deposit.url! } : undefined;
}

/** D1: someone who is not the site manager tries to approve. Real failed transactions. */
function cheat() {
  const report = recorded.byId.get("D1");
  const refused = report?.results.filter((r) => r.kind === "refused" && r.url) ?? [];
  if (!report?.start || !refused.length) return;
  const txs = report.results.flatMap((r) => (r.tx ? [r.tx] : []));
  return {
    held: refused[0]!.locked,
    proofs: refused.map((r) => r.url!),
    fees: feesOf("D1", txs),
    transactions: txs.length,
  };
}

/** How much the financier puts in, in the run with advances. */
function advanceOf(id: string) {
  const report = recorded.byId.get(id);
  if (!report?.start) return 0;
  const start = frameOf(report.start).holdings.financier?.total ?? 0;
  const end = frameOf(report.results.at(-1)!).holdings.financier?.total ?? 0;
  return start - end;
}

/** Usual time between a transaction and the next one, measured on the recorded runs. */
function secondsPerStep() {
  const gaps = ["L1", "B3", "B4"].flatMap((id) => {
    const at = recorded.byId.get(id)?.results.filter((r) => r.tx).map((r) => Date.parse(r.at)) ?? [];
    return at.slice(1).map((t, i) => (t - at[i]!) / 1000);
  }).sort((a, b) => a - b);
  return gaps.length ? Math.round(gaps[Math.floor(gaps.length / 2)]!) : undefined;
}

const chain = lane("L1");
const circle = lane("B3");
const funded = lane("B4");
const refused = cheat();
const site = before();

export const spark = chain && circle && funded && refused && site
  ? { chain, circle, funded, site, cheat: refused, advance: advanceOf("B4"), date: recorded.date, secondsPerStep: secondsPerStep() }
  : undefined;

export const medianFee = { xlm: fees.demo.medianStroops / STROOPS, count: fees.demo.count };
