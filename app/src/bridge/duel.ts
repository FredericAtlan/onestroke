// The solver duel: two programs of ours on the same recorded invoices, computed here.
// Pure: the recorded reports are passed in, so that the tests run under Node.
import { solveExact, solveGreedy } from "../../../solver/src/solver.ts";
import { computeNet, isSolvent, prepareBook, fullMask } from "../../../solver/src/verify.ts";
import type { ClearingInput, SolveResult } from "../../../solver/src/types.ts";
import type { Report } from "../../../scripts/lib/index.ts";
import { bestOrderVolume } from "./sequential.ts";

type Reading = Report["results"][number];

const UNIT = 10_000_000;
const units = (n: number) => BigInt(Math.round(n * UNIT));

/** The first reading that holds the most open invoices: the book as the round sees it. */
function bookOf(report: Report): Reading | undefined {
  const most = Math.max(0, ...report.results.map((r) => r.debts.length));
  return most ? report.results.find((r) => r.debts.length === most) : undefined;
}

/** What the contract reads at the close of a round: cash held in the circle and open invoices. */
function inputOf(reading: Reading) {
  const members = Object.keys(reading.balances);
  const input: ClearingInput = {
    participants: members.map((k) => ({ balance: units(reading.balances[k]!) })),
    debts: reading.debts.map((d, i) => ({
      id: BigInt(i + 1), debtor: members.indexOf(d.debtor), creditor: members.indexOf(d.creditor),
      amount: units(d.amount), age: 0, eligibleFrom: 0n,
    })),
    creditLines: [],
    config: { scoreBase: 4n, ageCap: 12 },
  };
  return { members, input };
}

export interface Entry {
  volume: number;
  score: number;
  /** Positions of the invoices paid, in the order they were recorded. */
  paid: number[];
  optimal: boolean;
}

const entryOf = (r: SolveResult, size: number): Entry => ({
  volume: Number(r.settledVolume) / UNIT,
  score: Number(r.score / BigInt(UNIT)),
  paid: Array.from({ length: size }, (_, i) => i).filter((i) => (r.mask >> BigInt(i)) & 1n),
  optimal: r.optimal,
});

export function duelOf(report: Report | undefined) {
  const book = report && bookOf(report);
  if (!book) return;
  const { input } = inputOf(book);
  const size = book.debts.length;
  const greedy = entryOf(solveGreedy(input), size);
  const exact = entryOf(solveExact(input), size);
  return {
    invoices: book.debts,
    cash: book.balances,
    owed: book.debts.reduce((t, d) => t + d.amount, 0),
    greedy,
    exact,
    bestOrder: bestOrderVolume(book.balances, book.debts.map((d) => ({ from: d.debtor, to: d.creditor, amount: d.amount }))),
  };
}

/** The recorded proposal the contract turned down: paying every invoice, checked again here. */
export function insolventOf(report: Report | undefined) {
  const at = report?.results.findIndex((r) => r.refusal?.error === "Insolvent") ?? -1;
  if (!report || at < 0) return;
  const reading = report.results[at]!;
  const { members, input } = inputOf(reading);
  const book = prepareBook(input);
  const all = fullMask(reading.debts.length);
  const net = computeNet(book, all);
  return {
    invoices: reading.debts,
    cash: reading.balances,
    solvent: isSolvent(book, all),
    /** Who would end below zero, and by how much. */
    short: members.flatMap((member, i) => {
      const after = Number(book.balances[i]! + net[i]!) / UNIT;
      return after < 0 ? [{ member, missing: -after }] : [];
    }),
    payable: entryOf(solveExact(input), reading.debts.length),
    refusal: reading.refusal!,
    refusalUrl: reading.url,
    settledUrl: report.results.find((r) => r.fn === "finalize" && r.kind === "done")?.url,
  };
}

/** The recorded round where our two programs both proposed, step by step. */
export function roundOf(report: Report | undefined) {
  return (report?.results ?? []).filter((r) => r.fn === "propose" || (r.fn === "finalize" && r.kind === "done"));
}
