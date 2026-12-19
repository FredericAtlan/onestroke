// The timber pilot on the home page: invoices read from the recorded run, methods computed here.
import { solveAllOrNothing, solveExact, solveGreedy } from "../../../solver/src/index.ts";
import { UNIT, units } from "./attempts.ts";
import { findScenario } from "./catalog.ts";
import { frameOf, sceneOf } from "./model.ts";
import { recorded } from "./recorded.ts";
import { bestOrderVolume } from "./sequential.ts";
import { compare } from "./value.ts";
import type { Debt, Frame, Scene } from "./types.ts";

export type MethodKey = "all" | "largest" | "matching";
export const METHODS: { key: MethodKey; label: string; long: string }[] = [
  { key: "all", label: "All or nothing", long: "Pay everything or nothing" },
  { key: "largest", label: "Largest first", long: "Pay the largest invoice first" },
  { key: "matching", label: "Matching", long: "Matching program" },
];

/** The reading with the most invoices open, before any settlement. */
function source(): { scene: Scene; frame: Frame } | undefined {
  const report = recorded.byId.get("B3");
  const scenario = findScenario("B3");
  if (!report || !scenario) return;
  const fullest = [...report.results].sort((a, b) => b.debts.length - a.debts.length)[0];
  if (!fullest?.debts.length) return;
  const scene = sceneOf(scenario);
  return { scene: { ...scene, actors: scene.actors.filter((a) => a.kind === "money") }, frame: frameOf(fullest) };
}

export const pilot = source();

/** The best that paying one at a time can do, whatever the order, with the disputed invoices left out. */
export function pilotBestOrder(disputed: ReadonlySet<number>) {
  if (!pilot) return 0;
  const cash = Object.fromEntries(Object.entries(pilot.frame.holdings).map(([k, h]) => [k, h.inCircle]));
  return bestOrderVolume(cash, pilot.frame.debts.filter((_, i) => !disputed.has(i)));
}

export function solvePilot(disputed: ReadonlySet<number>) {
  if (!pilot) return undefined;
  const { scene, frame } = pilot;
  const keys = scene.actors.map((a) => a.key);
  const open = frame.debts.map((d, i) => ({ d, i })).filter(({ i }) => !disputed.has(i));
  const input = {
    participants: keys.map((k) => ({ balance: units(frame.holdings[k]?.inCircle ?? 0) })),
    debts: open.map(({ d, i }) => ({ id: BigInt(i + 1), debtor: keys.indexOf(d.from), creditor: keys.indexOf(d.to), amount: units(d.amount), age: 0, eligibleFrom: 0n })),
    creditLines: [],
    config: { scoreBase: 4n, ageCap: 12 },
  };
  const solve = { all: solveAllOrNothing, largest: solveGreedy, matching: solveExact };
  return Object.fromEntries(
    METHODS.map(({ key }) => {
      const result = solve[key](input);
      const settled = new Set(open.filter((_, n) => (result.mask >> BigInt(n)) & 1n).map(({ i }) => i));
      const remaining: Debt[] = frame.debts.filter((_, i) => !settled.has(i));
      const holdings = Object.fromEntries(
        keys.map((k) => {
          const net = frame.debts.reduce((t, d, i) => t + (settled.has(i) ? (d.to === k ? d.amount : 0) - (d.from === k ? d.amount : 0) : 0), 0);
          const inCircle = (frame.holdings[k]?.inCircle ?? 0) + net;
          return [k, { total: (frame.holdings[k]?.total ?? 0) + net, inCircle }];
        }),
      );
      return [key, { volume: Number(result.settledVolume) / UNIT, settled, after: { ...frame, debts: remaining, holdings } as Frame }];
    }),
  ) as Record<MethodKey, { volume: number; settled: Set<number>; after: Frame }>;
}

/**
 * Cash needed, netted or one by one, for the invoices one round settles and for every undisputed
 * invoice. It counts what must be put in from nothing, whatever the firms put in in the recorded run.
 */
export function pilotCash(disputed: ReadonlySet<number>) {
  const results = solvePilot(disputed);
  if (!pilot || !results) return;
  const { debts } = pilot.frame;
  return {
    round: compare(debts.filter((_, i) => results.matching.settled.has(i))),
    all: compare(debts.filter((_, i) => !disputed.has(i))),
  };
}

export const pilotFacts = pilot && {
  firms: pilot.scene.actors.length,
  owed: pilot.frame.debts.reduce((t, d) => t + d.amount, 0),
  /** Cash put into the circle: only this can pay the invoices. */
  cash: Object.values(pilot.frame.holdings).reduce((t, h) => t + h.inCircle, 0),
  /** Everything on their accounts, inside the circle or not. */
  funds: Object.values(pilot.frame.holdings).reduce((t, h) => t + h.total, 0),
};
