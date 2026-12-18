// "Try to cheat": other actions of each role, expressed as ordinary engine steps.
import type { Scenario, Step } from "../../../scripts/lib/index.ts";

type Run = Parameters<Extract<Step, { kind: "check" }>["verify"]>[0];
type Reason = Extract<Step, { kind: "refused" }>["reason"];

export interface Attempt {
  id: string;
  /** Who tries. */
  by: string;
  label: string;
  /** A cheat should be refused; a choice may be accepted and leave the story. */
  kind: "cheat" | "choice";
  contract: "core" | "commerce";
  fn: string;
  /** Expected refusal of a cheat. */
  reason: Reason;
  args: (r: Run) => Promise<object>;
}

export const UNIT = 10_000_000;
export const units = (n: number) => BigInt(Math.round(n * UNIT));

/** Numbers of the orders or streams this run has created so far. */
function created(r: Run): bigint[] {
  return Object.values(r.saved).flatMap((v: any) =>
    typeof v?.id === "bigint" ? [v.id] : Array.isArray(v?.id) ? v.id : [],
  );
}

/** The most recent order (or stream) still open, else the most recent one. */
async function target(r: Run, fn: "order" | "stream") {
  const ids = created(r).reverse();
  if (!ids.length) throw new NothingYet();
  let fallback: { id: bigint; value: any } | undefined;
  for (const id of ids) {
    const value = await r.read("commerce", fn, { id });
    fallback ??= { id, value };
    const state = value.state?.tag ?? value.state;
    const open = fn === "stream" ? !value.closed : state !== "Accepted" && state !== "Cancelled";
    if (open) return { id, value };
  }
  return fallback!;
}

export class NothingYet extends Error {
  constructor() {
    super("There is nothing to act on yet. Play the first step, then try again.");
  }
}

const onOrder = (more: (o: any, r: Run) => object = () => ({})) => async (r: Run) => {
  const { id, value } = await target(r, "order");
  return { id, ...more(value, r) };
};
const onStream = (more: (r: Run) => object = () => ({})) => async (r: Run) => {
  const { id } = await target(r, "stream");
  return { id, ...more(r) };
};
/** What is still held for an order, as both signers see it. */
const openAmount = (o: any): bigint => {
  const state = o.state.tag ?? o.state;
  const unpaid = state === "Accepted" || state === "Cancelled" ? 0n : o.terms.amount - o.paid;
  return unpaid + o.held;
};

function worksite(scenario: Scenario): Attempt[] {
  const c = { contract: "commerce" as const };
  const foreman = scenario.roles.some((r) => r.key === "foreman");
  const list: Attempt[] = [
    { ...c, id: "fake-manager", kind: "cheat", by: "stranger", fn: "validate", reason: "authorization",
      label: `A fake ${foreman ? "site manager" : "owner"} approves the work`, args: onOrder((o) => ({ amount: o.terms.amount })) },
    { ...c, id: "take-back", kind: "cheat", by: "owner", fn: "settle", reason: "authorization",
      label: "The owner takes back the money held safely",
      args: onOrder((o) => ({ open: openAmount(o), to_seller: 0n, bond_to_seller: 0n })) },
    { ...c, id: "too-early", kind: "cheat", by: "stranger", fn: "execute", reason: "TooEarly",
      label: "Trigger the release before the date", args: onOrder() },
    { ...c, id: "self-approve", kind: "cheat", by: "artisan", fn: "validate", reason: "authorization",
      label: "The builder approves his own work", args: onOrder((o) => ({ amount: o.terms.amount })) },
    { ...c, id: "agree", kind: "choice", by: "owner", fn: "settle", reason: "BadState",
      label: "Owner and builder agree to split what is held, 30% back to the owner and 70% to the builder",
      args: onOrder((o) => ({ open: openAmount(o), to_seller: (openAmount(o) * 7n) / 10n, bond_to_seller: o.bond })) },
    { ...c, id: "pay-now", kind: "choice", by: "owner", fn: "accept", reason: "BadState",
      label: "The owner approves and pays right now", args: onOrder() },
    { ...c, id: "contest", kind: "choice", by: "owner", fn: "contest", reason: "BadState",
      label: "The owner contests the approval", args: onOrder() },
    { ...c, id: "more-time", kind: "choice", by: "owner", fn: "extend", reason: "BadState",
      label: "The owner gives the builder more time",
      args: onOrder((o) => ({ deliver_until: o.terms.deliver_until + 300n })) },
  ];
  if (foreman) {
    list.push({ ...c, id: "refuse", kind: "choice", by: "foreman", fn: "reject", reason: "BadState",
      label: "The site manager refuses the work", args: onOrder() });
  }
  return list;
}

function streams(): Attempt[] {
  const c = { contract: "commerce" as const };
  return [
    { ...c, id: "fake-checkin", kind: "cheat", by: "stranger", fn: "check_in", reason: "authorization",
      label: "Someone else checks in for the worker", args: onStream() },
    { ...c, id: "steal", kind: "cheat", by: "stranger", fn: "withdraw", reason: "authorization",
      label: "A stranger withdraws the pay", args: onStream() },
    { ...c, id: "stop-early", kind: "cheat", by: "artisan", fn: "stop", reason: "TooEarly",
      label: "The worker stops the job without cause", args: onStream((r) => ({ who: r.address("artisan") })) },
    { ...c, id: "stop", kind: "choice", by: "owner", fn: "stop", reason: "BadState",
      label: "The owner stops the job now", args: onStream((r) => ({ who: r.address("owner") })) },
    { ...c, id: "pause", kind: "choice", by: "owner", fn: "pause", reason: "BadState",
      label: "The owner pauses the meter", args: onStream() },
    { ...c, id: "resume", kind: "choice", by: "owner", fn: "resume", reason: "BadState",
      label: "The owner restarts the meter", args: onStream() },
    { ...c, id: "checkin", kind: "choice", by: "artisan", fn: "check_in", reason: "BadState",
      label: "The worker checks in", args: onStream() },
  ];
}

function circle(scenario: Scenario): Attempt[] {
  const [first, second] = scenario.roles.filter((r) => r.member);
  if (!first || !second) return [];
  const c = { contract: "core" as const };
  const who = (r: { key: string; label: string }) => r.label.replace(/^Business /, "business ");
  const Who = (r: { key: string; label: string }) => who(r).replace(/^./, (c) => c.toUpperCase());
  return [
    { ...c, id: "fake-invoice", kind: "cheat", by: second.key, fn: "register_debt", reason: "authorization",
      label: `${Who(second)} invents an invoice against ${who(first)}`,
      args: async (r) => ({ debtor: r.address(first.key), creditor: r.address(second.key), amount: units(500), reference: new Uint8Array(32).fill(7) }) },
    { ...c, id: "steal-balance", kind: "cheat", by: second.key, fn: "withdraw", reason: "authorization",
      label: `${Who(second)} withdraws ${who(first)}'s money`,
      args: async (r) => ({ member: r.address(first.key), amount: units(1) }) },
    { ...c, id: "overdraw", kind: "cheat", by: first.key, fn: "withdraw", reason: "BadAmount",
      label: `${Who(first)} withdraws far more than it has`,
      args: async (r) => ({ member: r.address(first.key), amount: units(90_000) }) },
    { ...c, id: "fake-close", kind: "cheat", by: "stranger", fn: "close_round", reason: "NotAllowed",
      label: "A stranger freezes the invoices for a round", args: async (r) => ({ caller: r.address("stranger") }) },
    { ...c, id: "new-invoice", kind: "choice", by: first.key, fn: "register_debt", reason: "NotMember",
      label: `${Who(first)} records a new debt to ${who(second)}`,
      args: async (r) => ({ debtor: r.address(first.key), creditor: r.address(second.key), amount: units(100), reference: new Uint8Array(32).fill(Math.floor(Math.random() * 255)) }) },
    { ...c, id: "close-now", kind: "choice", by: "manager", fn: "close_round", reason: "BadState",
      label: "The circle manager closes a round now", args: async (r) => ({ caller: r.address("manager") }) },
  ];
}

export const attemptsFor = (scenario: Scenario): Attempt[] =>
  scenario.group === "B" ? circle(scenario) : scenario.group === "C" ? streams() : worksite(scenario);

export function attemptStep(attempt: Attempt, asRefusal: boolean, reason: Reason = attempt.reason): Step {
  const base = { by: attempt.by, contract: attempt.contract, fn: attempt.fn, args: attempt.args, label: attempt.label };
  return asRefusal ? { kind: "refused", reason, ...base } : { kind: "call", ...base };
}
