// Building work, failure cases (D1 to D15 and D9 bis).
import { amount, human, reference } from "../session.ts";
import type { Scenario, Step } from "../types.ts";
import {
  ARTISAN, BOT, BROKE, FOREMAN2, ROBOTS, SITE, STRANGER,
  balances, bondLocked, byId, call, check, deadline, declare, execute, expect, id, order, orderDate, refused, state, terms, validate,
} from "./steps.ts";

const list: Scenario[] = [];
const fail = (s: Omit<Scenario, "group" | "commerce">) => list.push({ group: "D", commerce: true, end: {}, ...s });
const robot = ROBOTS[0]!;
const all = (name: string) => (r: any) => ({ id: id(r, name), amount: amount(1_000) });

const fakeValidations = [
  refused("stranger", "validate", all("a"), "authorization", "A stranger signs instead of the foreman", { missing: "foreman" }),
  refused("artisan", "validate", all("a"), "authorization", "The artisan signs instead of the foreman", { missing: "foreman" }),
];

fail({
  id: "D1", title: "Fake validation",
  explanation: "Only the foreman's signature validates: anyone else is refused.",
  expected: "refused, nothing moves",
  roles: [...SITE, STRANGER], balances: { artisan: 0, owner: 0 }, end: { locked: 1_100 },
  steps: [...order("a"), declare("a"), ...fakeValidations, state("a", "Declared")],
});

fail({
  id: "D2", title: "Fraud attempt, then the real validation",
  explanation: "After the fake validations the real foreman validates, once.",
  expected: "artisan paid exactly once",
  roles: [...SITE, STRANGER], balances: { artisan: 1_100, owner: 0 },
  steps: [
    ...order("a"), declare("a"), ...fakeValidations,
    validate("a", 1_000, "The real foreman validates"),
    refused("foreman", "validate", all("a"), "BadState", "Validating a second time"),
  ],
});

fail({
  id: "D3", title: "Race against the final date",
  explanation: "Two orders share a final date: one is declared just before, the other just after.",
  expected: "declared too late: refused and refunded; declared just before: paid",
  roles: [...SITE, robot], balances: { owner: 1_100, artisan: 1_100 },
  steps: [
    ...order("late", { deliver: 150 }, "Order A"),
    ...order("intime", { sameDeadlineAs: "late" }, "Order B"),
    declare("intime", "Order B (just in time)", "artisan", { seconds: 90, why: "just before the final date", until: (r) => Number(r.saved.late.terms.end_limit) - 40 }),
    refused("artisan", "declare_delivery", (r) => ({ id: id(r, "late"), proof: reference(900) }), "TooLate", "Order A declared after the final date", { wait: deadline("late", 40, "final date") }),
    execute(robot.key, "late", "Order A: refunded to the owner"),
    validate("intime", 1_000, "Order B: foreman validates"),
  ],
});

fail({
  id: "D4", title: "Bot down, a third party calls execute",
  explanation: "execute is open to anyone and always does the same thing.",
  expected: "same result as with the bot: owner gets 1000 plus the bond",
  roles: [...SITE, STRANGER], balances: { owner: 1_100, artisan: 0 },
  steps: [...order("a"), execute("stranger", "a", "A third party calls execute", deadline("a"))],
});

fail({
  id: "D5", title: "Bot without funds for fees",
  explanation: "The bot cannot pay the network fee: the money stays locked until someone else calls.",
  expected: "money stays safe, another caller executes",
  roles: [...SITE, BROKE, robot], balances: { owner: 1_100, artisan: 0 },
  steps: [
    ...order("a"),
    refused("broke", "execute", byId("a"), "fee", "The unfunded bot calls execute", { wait: deadline("a") }),
    state("a", "Ordered"),
    execute(robot.key, "a", "Another caller executes"),
  ],
});

// 25 orders in two plans (16 stages at most per plan), then 25 refunds five at a time.
const PLANS = [16, 9];
const refunds: Step[] = [0, 1, 2, 3, 4].map((round) => ({
  kind: "group",
  label: `Refunds ${round * 5 + 1} to ${round * 5 + 5}`,
  wait: round ? undefined : { seconds: 90, why: "common deadline", until: (r) => Number(r.saved.deliver) },
  steps: ROBOTS.map((bot, i) => {
    const n = round * 5 + i;
    return call(bot.key, "execute", (r) => ({ id: n < 16 ? r.saved.plan0.id[n] : r.saved.plan1.id[n - 16] }), `Order ${n + 1}: refund`);
  }),
}));
fail({
  id: "D6", title: "Avalanche of 25 missed deadlines",
  explanation: "25 orders (signed as two plans) miss the same deadline; five third parties refund them.",
  expected: "25 refunds",
  // Sixteen orders signed at once: higher fees than usual.
  roles: [{ ...SITE[0]!, xlm: 100, funds: 30_000 }, { ...SITE[1]!, xlm: 100 }, SITE[2]!, ...ROBOTS], balances: { owner: 27_500, artisan: 0 },
  steps: [
    ...PLANS.map((count, p) =>
      call("owner", "sign_plan", (r) => {
        r.saved.deliver ??= BigInt(r.now() + 90);
        const first = p * 16;
        const stages = Array.from({ length: count }, (_, i) => ({
          ...terms(r, { ref: first + i + 1 }),
          offer_until: r.saved.deliver - 5n, deliver_until: r.saved.deliver, end_limit: r.saved.deliver,
        }));
        return { stages };
      }, `Plan ${p + 1}: ${count} orders of 1000 signed, ${count * 1_000} locked`, { save: `plan${p}` }),
    ),
    ...refunds,
    check("All 25 orders are cancelled", async (r) => {
      const ids = [...r.saved.plan0.id, ...r.saved.plan1.id];
      const orders = await Promise.all(ids.map((n) => r.read("commerce", "order", { id: n })));
      expect("cancelled orders", orders.filter((o) => (o.state.tag ?? o.state) === "Cancelled").length, 25);
      return "25 orders cancelled";
    }),
  ],
});

/** Validation then contest during its delay. */
const contested = [
  ...order("a", { contest: 60 }), declare("a"), validate("a", 1_000),
  call("owner", "contest", byId("a"), "Owner contests"),
  balances({ artisan: 0, owner: 0 }),
];

fail({
  id: "D7", title: "Contest then agreement",
  explanation: "The contested money stays locked until owner and artisan both sign a split.",
  expected: "artisan 700, owner 300 (bond back to the artisan)",
  roles: SITE, balances: { artisan: 800, owner: 300 },
  steps: [
    ...contested,
    call("owner", "settle", (r) => ({ id: id(r, "a"), open: amount(1_000), to_seller: amount(700), bond_to_seller: amount(100) }), "Both sign a 700 / 300 agreement"),
  ],
});

fail({
  id: "D8", title: "Blocked after validation, no agreement",
  explanation: "No agreement: after the blocking delay the foreman's last word, a validation, applies.",
  expected: "artisan paid once the blocking delay is over",
  roles: [...SITE, robot], balances: { artisan: 1_100, owner: 0 },
  steps: [
    ...contested,
    refused(robot.key, "execute", byId("a"), "TooEarly", "Execute during the blocking delay"),
    execute(robot.key, "a", "Third party resolves the block", orderDate("a", "resolve_at", 180, "blocking delay")),
  ],
});

fail({
  id: "D9", title: "Foreman refuses the work, no agreement",
  explanation: "An explicit refusal applies after the blocking delay: the owner gets the money and the bond.",
  expected: "owner gets 1000 plus the 100 bond",
  roles: [...SITE, robot], balances: { owner: 1_100, artisan: 0 },
  steps: [
    ...order("a"), declare("a"),
    call("foreman", "reject", byId("a"), "Foreman rejects the work"),
    state("a", "Blocked"), balances({ artisan: 0, owner: 0 }),
    execute(robot.key, "a", "Third party resolves the block", orderDate("a", "resolve_at", 180, "blocking delay")),
  ],
});

fail({
  id: "D9B", title: "Silent foreman",
  explanation: "A foreman who never answers means the contract did not work: each side takes back its own.",
  expected: "each takes back their own: owner 1000, artisan the 100 bond",
  roles: [...SITE, robot], balances: { owner: 1_000, artisan: 100 },
  steps: [
    ...order("a"), declare("a"),
    refused(robot.key, "execute", byId("a"), "TooEarly", "Execute while the foreman may still answer"),
    execute(robot.key, "a", "Third party resolves the block", orderDate("a", "resolve_at", 180, "blocking delay")),
  ],
});

fail({
  id: "D10", title: "Too early or twice",
  explanation: "execute is refused before the date and has no effect afterwards.",
  expected: "refused before the date, no effect after",
  roles: [...SITE, robot], balances: { owner: 1_100, artisan: 0 },
  steps: [
    ...order("a"),
    refused(robot.key, "execute", byId("a"), "TooEarly", "Execute before the deadline"),
    execute(robot.key, "a", "Execute once due", deadline("a")),
    refused(robot.key, "execute", byId("a"), "BadState", "Execute a second time"),
  ],
});

fail({
  id: "D11", title: "Owner tries to take the locked money back",
  explanation: "Before the deadline the owner can neither execute nor sign a refund alone.",
  expected: "refused, money stays locked",
  roles: SITE, balances: { owner: 0, artisan: 0 }, end: { locked: 1_100 },
  steps: [
    ...order("a"),
    refused("owner", "execute", byId("a"), "TooEarly", "Owner calls execute before the deadline"),
    refused("owner", "settle", (r) => ({ id: id(r, "a"), open: amount(1_000), to_seller: 0n, bond_to_seller: 0n }), "authorization", "Owner signs a full refund alone", { missing: "artisan" }),
    state("a", "Ordered"),
  ],
});

fail({
  id: "D12", title: "Advance then default",
  explanation: "An advance larger than the bond is at risk, and shown before signature.",
  expected: "owner gets 700 plus the 100 bond; 200 are lost, as shown before signature",
  roles: [...SITE, robot], balances: { owner: 800, artisan: 300 },
  steps: [
    order("a", { advance: 300 })[0]!,
    check("Before signature: advance 300, bond 100, so 200 are at risk", async (r) => {
      const o = await r.order("a");
      expect("order state", o.state.tag ?? o.state, "Proposed");
      expect("amount at risk", human(o.terms.advance - o.terms.bond), 200);
      return "200 at risk, readable on the chain before the owner signs";
    }),
    order("a", { advance: 300 })[1]!,
    execute(robot.key, "a", "Third party calls execute", deadline("a")),
  ],
});

fail({
  id: "D13", title: "Reservations never lifted",
  explanation: "The part under reservation, and its share of the bond, go back to the owner.",
  expected: "artisan 900 plus 90 of bond, owner 100 plus 10 of bond",
  roles: [...SITE, robot], balances: { artisan: 990, owner: 110 },
  steps: [
    ...order("a"), declare("a"),
    validate("a", 900, "Foreman validates 90 % with reservations"),
    bondLocked("a", 10),
    execute(robot.key, "a", "Third party resolves the block", orderDate("a", "resolve_at", 180, "blocking delay")),
  ],
});

fail({
  id: "D14", title: "Unilateral foreman replacement",
  explanation: "Neither side can change the foreman alone.",
  expected: "refused",
  roles: [...SITE, FOREMAN2], balances: { owner: 0, artisan: 0 }, end: { locked: 1_100 },
  steps: [
    ...order("a"),
    ...["owner", ARTISAN.key].map((by) =>
      refused(by, "replace_foreman", (r) => ({ id: id(r, "a"), foreman: r.address("foreman2") }), "authorization", `${by === "owner" ? "Owner" : "Artisan"} alone replaces the foreman`, { missing: by === "owner" ? "artisan" : "owner" }),
    ),
    check("The foreman is unchanged", async (r) => {
      expect("foreman", (await r.order("a")).terms.foreman, r.address("foreman"));
      return "foreman unchanged";
    }),
  ],
});

fail({
  id: "D15", title: "Defect found during the warranty",
  explanation: "The foreman blocks the retention; without agreement it goes back to the owner.",
  expected: "retention blocked, then back to the owner without agreement",
  roles: [...SITE, robot, BOT], balances: { artisan: 1_050, owner: 50 },
  steps: [
    ...order("a", { retention: 500 }), declare("a"), validate("a", 1_000),
    call("foreman", "flag_defect", byId("a"), "Foreman reports a defect"),
    refused(robot.key, "execute", byId("a"), "TooEarly", "Execute at the end of the warranty while a defect is open", { wait: orderDate("a", "held_until", 120, "end of the warranty") }),
    execute(robot.key, "a", "Third party releases the retention to the owner", orderDate("a", "defect_until", 70, "blocking delay of the defect")),
  ],
});

export default list;
