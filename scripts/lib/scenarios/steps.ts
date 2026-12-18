// Common building blocks for writing the building-work scenarios.
import { amount, human, reference, type Run } from "../session.ts";
import type { Args, Reason, Role, Step, Target, Wait } from "../types.ts";

export const role = (key: string, label: string, member = true, funds = 0, broke = false): Role => ({ key, label, member, funds, broke });

export const OWNER = role("owner", "Owner", true, 10_000);
export const ARTISAN = role("artisan", "Artisan", true, 5_000);
export const FOREMAN = role("foreman", "Site foreman", false);
export const FOREMAN2 = role("foreman2", "New site foreman", false);
export const SUPPLIER = role("second", "Supplier", true);
export const SECOND_ARTISAN = role("second", "Second artisan", true);
export const STRANGER = role("stranger", "Stranger", false);
export const BOT = role("bot", "Keeper bot", false);
export const BROKE = role("broke", "Bot without fee money", false, 0, true);
export const ROBOTS = [1, 2, 3, 4, 5].map((i) => role(`robot${i}`, `Third party ${i}`, false));

export const SITE = [OWNER, ARTISAN, FOREMAN];

export const call = (by: string, fn: string, args: Args, label: string, extra: { wait?: Wait; save?: string; contract?: Target } = {}): Step => ({
  kind: "call", by, fn, args, label, contract: extra.contract ?? "commerce", wait: extra.wait, save: extra.save,
});
export const refused = (by: string, fn: string, args: Args, reason: Reason, label: string, extra: { wait?: Wait; contract?: Target; missing?: string } = {}): Step => ({
  kind: "refused", by, fn, args, reason, label, contract: extra.contract ?? "commerce", wait: extra.wait, missing: extra.missing,
});
export const check = (label: string, verify: (r: Run) => Promise<string | void>, wait?: Wait): Step => ({ kind: "check", label, verify, wait });
export const pause = (seconds: number, label: string): Step => ({ kind: "pause", seconds, label });

export function expect(what: string, actual: unknown, expected: unknown) {
  if (String(actual) !== String(expected)) throw new Error(`${what}: expected ${expected}, got ${actual}`);
}

/** Balances in the core at this moment. */
export const balances = (expected: Record<string, number>, label?: string) => {
  const text = Object.entries(expected).map(([k, v]) => `${k} ${v}`).join(", ");
  return check(label ?? `balances: ${text}`, async (r) => {
    const members = await r.read("core", "members");
    for (const [who, value] of Object.entries(expected)) {
      const found = members.find((m: any) => m[0] === r.address(who));
      expect(`${who} balance`, human(found?.[1] ?? 0n), value);
    }
  });
};

export const id = (r: Run, name: string) => r.saved[name].id as bigint;
export const byId = (name: string): Args => (r) => ({ id: id(r, name) });

export interface Options {
  seller?: "artisan" | "second";
  noForeman?: boolean;
  amount?: number;
  bond?: number;
  advance?: number;
  shares?: { to: string; bps: number }[];
  /** Due date, in seconds after the proposal. */
  deliver?: number;
  sameDeadlineAs?: string;
  late?: number;
  latePeriod?: number;
  lateBps?: number;
  contest?: number;
  block?: number;
  retention?: number;
  ref?: number;
  /** Nothing is locked: validation creates a debt in netting. */
  onCredit?: boolean;
}

/** Signed terms: amounts in EURT, test delays in minutes. */
export function terms(r: Run, o: Options = {}) {
  const deliver = o.sameDeadlineAs ? Number(r.saved[o.sameDeadlineAs].terms.deliver_until) : r.now() + (o.deliver ?? r.pace.deadline);
  return {
    seller: r.address(o.seller ?? "artisan"),
    buyer: r.address("owner"),
    foreman: o.noForeman ? undefined : r.address("foreman"),
    amount: amount(o.amount ?? 1_000),
    bond: amount(o.bond ?? 100),
    advance: amount(o.advance ?? 0),
    secured: !o.onCredit,
    shares: (o.shares ?? []).map((s) => ({ to: r.address(s.to), bps: s.bps })),
    offer_until: BigInt(deliver - 5),
    deliver_until: BigInt(deliver),
    end_limit: BigInt(deliver + (o.late ?? 0)),
    contest_delay: BigInt(o.contest ?? 0),
    block_delay: BigInt(o.block ?? r.pace.deadline),
    payment_delay: 0n,
    late_period: BigInt(o.latePeriod ?? 60),
    late_bps: o.lateBps ?? 0,
    late_cap_bps: o.lateBps ? 5_000 : 0,
    retention_bps: o.retention ?? 0,
    retention_delay: BigInt(o.retention ? 120 : 0),
    reference: reference(o.ref ?? 1),
  };
}

/** Proposed by the artisan, signed by the owner. */
export function order(name: string, o: Options = {}, label = "Order", wait?: Wait): Step[] {
  const seller = o.seller ?? "artisan";
  const value = o.amount ?? 1_000;
  const propose: Args = (r) => {
    const t = terms(r, o);
    r.saved[name] = { terms: t };
    return { terms: t };
  };
  return [
    call(seller, "propose_order", propose, `${label}: artisan proposes ${value}, bond ${o.bond ?? 100}`, { save: name, wait }),
    call("owner", "sign_order", async (r) => ({ id: id(r, name), terms_hash: await r.read("commerce", "terms_hash", { terms: r.saved[name].terms }) }), o.onCredit ? `${label}: owner signs on credit, nothing locked` : `${label}: owner signs, ${value} locked`),
  ];
}

export const declare = (name: string, label = "Order", by = "artisan", wait?: Wait) =>
  call(by, "declare_delivery", (r) => ({ id: id(r, name), proof: reference(900) }), `${label}: artisan declares the work done`, { wait });

export const validate = (name: string, value: number, label = "Foreman validates", by = "foreman", wait?: Wait) =>
  call(by, "validate", (r) => ({ id: id(r, name), amount: amount(value) }), label, { wait });

export const execute = (by: string, name: string, label: string, wait?: Wait) => call(by, "execute", byId(name), label, { wait });

export const state = (name: string, expected: string) =>
  check(`The order is ${expected.toLowerCase()}`, async (r) => {
    const o = await r.order(name);
    expect("order state", o.state.tag ?? o.state, expected);
  });

/** The penalty fixed by the contract at the completion declaration. */
export const penalty = (name: string, value: number, index?: number) =>
  check(`Penalty set by the contract: ${value}`, async (r) => {
    const n = index === undefined ? id(r, name) : r.saved[name].id[index];
    expect("penalty", human((await r.read("commerce", "order", { id: n })).penalty), value);
  });

export const bondLocked = (name: string, value: number) =>
  check(`${value} of the bond still locked`, async (r) => expect("bond still locked", human((await r.order(name)).bond), value));

/** After the completion deadline of the order. */
export const deadline = (name: string, seconds = 180, why = "end of the deadline"): Wait => ({
  seconds, why, until: (r) => Number(r.saved[name].terms.end_limit),
});
/** After a date read from the order on the chain. */
export const orderDate = (name: string, field: "resolve_at" | "held_until" | "defect_until", seconds: number, why: string): Wait => ({
  seconds, why, until: async (r) => Number((await r.order(name))[field]),
});
