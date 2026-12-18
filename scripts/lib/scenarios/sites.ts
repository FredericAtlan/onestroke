// Building work, working cases (F1 to F14).
import { amount, human, reference } from "../session.ts";
import type { Scenario, Step } from "../types.ts";
import {
  ARTISAN, BOT, FOREMAN, FOREMAN2, OWNER, ROBOTS, SECOND_ARTISAN, SITE, STRANGER, SUPPLIER,
  balances, bondLocked, byId, call, check, deadline, declare, execute, expect, id, order, orderDate, penalty, refused, role, state, terms, validate,
} from "./steps.ts";

const list: Scenario[] = [];
const site = (s: Omit<Scenario, "group" | "commerce">) => list.push({ group: "F", commerce: true, end: {}, ...s });
const robot = ROBOTS[0]!;

/** Order, completion declared, validation: the normal path. */
const normal = (o = {}) => [...order("a", o), declare("a"), validate("a", 1_000)];

site({
  id: "F1", title: "Normal path",
  explanation: "The owner locks 1000, the artisan declares the work done, the site foreman validates.",
  expected: "artisan credited 1000 and gets the 100 bond back",
  roles: SITE, balances: { artisan: 1_100, owner: 0 },
  steps: [...normal(), state("a", "Accepted")],
});

site({
  id: "F2", title: "Owner validates alone, no site foreman",
  explanation: "Without a foreman the owner accepts the work and pays it himself.",
  expected: "artisan credited 1000 and gets the 100 bond back",
  roles: [OWNER, ARTISAN], balances: { artisan: 1_100, owner: 0 },
  steps: [...order("a", { noForeman: true }), declare("a"), call("owner", "accept", byId("a"), "Owner accepts and pays"), state("a", "Accepted")],
});

site({
  id: "F3", title: "Deadline passes with nothing done, the keeper bot calls execute",
  explanation: "Nothing is declared. A bot with no power over amounts triggers the refund.",
  expected: "owner gets 1000 plus the 100 bond",
  roles: [...SITE, BOT], balances: { owner: 1_100, artisan: 0 },
  steps: [...order("a"), { kind: "keeper", by: "bot", orders: ["a"], label: "Keeper bot calls execute", wait: deadline("a") }, state("a", "Cancelled")],
});

site({
  id: "F4", title: "Manual refund while the bot is stopped",
  explanation: "No bot: the owner calls execute himself once the deadline has passed.",
  expected: "owner gets 1000 plus the 100 bond",
  roles: SITE, balances: { owner: 1_100, artisan: 0 },
  steps: [...order("a"), execute("owner", "a", "Owner calls execute himself", deadline("a")), state("a", "Cancelled")],
});

site({
  id: "F5", title: "Deadline extension",
  explanation: "The owner extends the deadline: execute is refused at the old date and no penalty applies.",
  expected: "old deadline has no effect; artisan paid 1000 without penalty",
  roles: [...SITE, STRANGER], balances: { artisan: 1_100, owner: 0 },
  steps: [
    ...order("a", { deliver: 90, lateBps: 500 }),
    call("owner", "extend", (r) => ({ id: id(r, "a"), deliver_until: r.saved.a.terms.deliver_until + 210n }), "Owner extends the deadline"),
    refused("stranger", "execute", byId("a"), "TooEarly", "Execute at the old deadline", { wait: deadline("a", 90, "old deadline") }),
    declare("a"), validate("a", 1_000),
  ],
});

site({
  id: "F6", title: "Late delivery, two penalty periods",
  explanation: "5 % per period: declared during the second late period, the artisan loses 10 %.",
  expected: "artisan credited 900, owner 100 (plus the bond back to the artisan)",
  roles: SITE, balances: { artisan: 1_000, owner: 100 },
  steps: [
    ...order("a", { deliver: 60, late: 300, lateBps: 500 }),
    declare("a", "Order", "artisan", { seconds: 130, why: "second late period", until: (r) => Number(r.saved.a.terms.deliver_until) + 61 }),
    penalty("a", 100),
    validate("a", 900, "Foreman validates the net amount"),
  ],
});

site({
  id: "F7", title: "Split payment with a supplier",
  explanation: "The order gives 40 % to a supplier, who signs it too.",
  expected: "artisan 600, supplier 400 (bond back to the artisan)",
  roles: [...SITE, SUPPLIER], balances: { artisan: 700, second: 400, owner: 0 },
  steps: normal({ shares: [{ to: "second", bps: 4_000 }] }),
});

site({
  id: "F8", title: "Warranty retention",
  explanation: "5 % is kept for a two-minute warranty, then anyone can release it.",
  expected: "950 paid at validation, 50 at the end of the warranty (bond back to the artisan)",
  roles: [...SITE, robot], balances: { artisan: 1_100, owner: 0 },
  steps: [
    ...normal({ retention: 500 }),
    balances({ artisan: 1_050 }),
    execute(robot.key, "a", "Third party releases the retention", orderDate("a", "held_until", 120, "end of the warranty")),
  ],
});

const STAGES = [1, 2, 3, 4, 5];
site({
  id: "F9", title: "Swimming pool in five stages, one artisan defaults and is replaced",
  explanation: "One order per stage. Stage 3 is never declared: refunded, then given to another artisan.",
  expected: "four stages paid, one refunded then redone by another artisan",
  // The replacement posts the same bond as the first: they need a wallet.
  roles: [...SITE, role(SECOND_ARTISAN.key, SECOND_ARTISAN.label, true, 5_000), robot], balances: { artisan: 4_400, second: 1_100, owner: 1_100 },
  steps: [
    ...STAGES.flatMap((i) => order(`s${i}`, { deliver: i === 3 ? 120 : 900, ref: i }, `Stage ${i}`)),
    ...[1, 2, 4, 5].flatMap((i) => [declare(`s${i}`, `Stage ${i}`), validate(`s${i}`, 1_000, `Stage ${i}: foreman validates`)]),
    execute(robot.key, "s3", "Stage 3: refunded to the owner with the bond", deadline("s3", 60, "stage 3 deadline")),
    ...order("redo", { seller: "second", ref: 3 }, "Stage 3 again"),
    declare("redo", "Stage 3 again", "second"),
    validate("redo", 1_000, "Stage 3 again: foreman validates"),
  ],
});

const planStage = (i: number, label: string, value: number, late: number): Step[] => [
  call("artisan", "declare_delivery", (r) => ({ id: r.saved.plan.id[i], proof: reference(900) }), `Stage ${i + 1}: artisan declares the work done`, {
    wait: late ? { seconds: 90, why: `late period ${late}`, until: (r) => Number(r.saved.deliver) + 60 * (late - 1) } : undefined,
  }),
  penalty("plan", 1_000 - value, i),
  call("foreman", "validate", (r) => ({ id: r.saved.plan.id[i], amount: amount(value) }), `Stage ${i + 1}: ${label}, ${value}`),
];
site({
  id: "F10", title: "Three-party signed plan with late penalties per stage",
  explanation: "Owner, artisan and foreman sign three stages at once; each stage gets its own penalty.",
  expected: "stages paid 1000, 950 and 900; owner gets 150 of penalties (bonds back to the artisan)",
  roles: SITE, balances: { artisan: 3_150, owner: 150 },
  steps: [
    call("owner", "sign_plan", (r) => {
      const stages = [1, 2, 3].map((i) => terms(r, { deliver: 90, late: 500, lateBps: 500, ref: i }));
      r.saved.deliver = stages[0]!.deliver_until;
      return { stages };
    }, "Owner, artisan and foreman sign the plan: 3000 locked", { save: "plan" }),
    check("3000 of the owner and 300 of bonds are held", async (r) => {
      for (const i of [0, 1, 2]) {
        const o = await r.read("commerce", "order", { id: r.saved.plan.id[i] });
        expect("stage state", o.state.tag ?? o.state, "Ordered");
        expect("stage bond", human(o.bond), 100);
        expect("stage foreman", o.terms.foreman, r.address("foreman"));
      }
    }),
    ...planStage(0, "on time", 1_000, 0),
    ...planStage(1, "one period late", 950, 1),
    ...planStage(2, "two periods late", 900, 2),
  ],
});

site({
  id: "F11", title: "Advance payment",
  explanation: "30 % leaves at signature, the rest at validation.",
  expected: "artisan 300 at signature then 700 at validation",
  roles: SITE, balances: { artisan: 1_100, owner: 0 },
  steps: [...order("a", { advance: 300 }), balances({ artisan: 300 }), declare("a"), validate("a", 1_000)],
});

site({
  id: "F12", title: "Validation with reservations, then lifted",
  explanation: "The foreman validates 90 %; the rest of the money and of the bond stays locked until he lifts them.",
  expected: "900 paid first, then 100 (bond returned pro rata: 90 then 10)",
  roles: SITE, balances: { artisan: 1_100, owner: 0 },
  steps: [
    ...order("a"), declare("a"),
    validate("a", 900, "Foreman validates 90 % with reservations"),
    balances({ artisan: 990, owner: 0 }), state("a", "Blocked"), bondLocked("a", 10),
    validate("a", 1_000, "Foreman lifts the reservations"),
  ],
});

site({
  id: "F13", title: "Site foreman replaced by owner and artisan together",
  explanation: "Both sign the new foreman; the former one can no longer validate.",
  expected: "artisan paid; the former foreman is refused",
  roles: [...SITE, FOREMAN2], balances: { artisan: 1_100, owner: 0 },
  steps: [
    ...order("a"),
    call("owner", "replace_foreman", (r) => ({ id: id(r, "a"), foreman: r.address("foreman2") }), "Owner and artisan sign the new foreman"),
    declare("a"),
    refused(FOREMAN.key, "validate", (r) => ({ id: id(r, "a"), amount: amount(1_000) }), "authorization", "Former foreman tries to validate", { missing: "foreman2" }),
    validate("a", 1_000, "New foreman validates", "foreman2"),
  ],
});

// Signed plan B: three stages, all declared after the last penalty period.
const veryLate = (i: number): Step[] => [
  call("artisan", "declare_delivery", (r) => ({ id: r.saved.plan.id[i], proof: reference(900) }), `Stage ${i + 1}: declared after every penalty period`, {
    wait: i ? undefined : { seconds: 270, why: "after every penalty period", until: (r) => Number(r.saved.deliver) + 205 },
  }),
  penalty("plan", 500, i),
  call("foreman", "validate", (r) => ({ id: r.saved.plan.id[i], amount: amount(500) }), `Stage ${i + 1}: foreman validates the net amount, 500`),
];
site({
  id: "F14", title: "Very late signed plan, penalty at its cap",
  explanation: "A signed plan of three stages, all declared after every penalty period (20-second periods so the run stays short): each penalty stops at 50 %.",
  expected: "on each stage the owner gets the 50 % cap (500) and the artisan the rest (500); 1,500 each in total, bonds back to the artisan",
  roles: SITE, balances: { artisan: 1_800, owner: 1_500 },
  steps: [
    call("owner", "sign_plan", (r) => {
      const stages = [1, 2, 3].map((i) => terms(r, { deliver: 90, late: 600, latePeriod: 20, lateBps: 500, ref: i }));
      r.saved.deliver = stages[0]!.deliver_until;
      return { stages };
    }, "Owner, artisan and foreman sign the plan: 3000 locked", { save: "plan" }),
    ...[0, 1, 2].flatMap(veryLate),
  ],
});

export default list;
