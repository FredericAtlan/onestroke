// Businesses: netting, advances, claim sale, guarantee (B1 to B12).
import { solveAllOrNothing, solveExact, solveGreedy } from "../../../solver/src/index.ts";
import { amount, human, reference, type Run } from "../session.ts";
import type { Args, Reason, Scenario, Step, Wait } from "../types.ts";
import { balances, call, check, expect, id, refused, role } from "./steps.ts";

const list: Scenario[] = [];
const business = (s: Omit<Scenario, "group" | "commerce"> & { commerce?: boolean }) => list.push({ group: "B", commerce: false, end: {}, ...s });

const A = role("a", "Business A", true, 1_000);
const B = role("b", "Business B", true, 1_000);
const C = role("c", "Business C", true, 1_000);
const JOINERY = role("joinery", "Joinery", true, 10_000);
const TRADER = role("trader", "Timber trader", true, 2_000);
const HAULIER = role("haulier", "Haulier", true, 5_000);
const WORKSHOP = role("workshop", "Workshop", true, 1_000);
const WHOLESALER = role("wholesaler", "Wholesaler", true, 2_000);
const FINANCIER = role("financier", "Financier", true, 10_000);
const SOLVER = role("solver", "Solver", false);
const SOLVER2 = role("solver2", "Second solver", false);

const core = (by: string, fn: string, args: Args, label: string, extra: { wait?: Wait; save?: string } = {}) =>
  call(by, fn, args, label, { ...extra, contract: "core" });
const no = (by: string, fn: string, args: Args, reason: Reason, label: string, missing?: string) =>
  refused(by, fn, args, reason, label, { contract: "core", missing });

const deposit = (who: string, value: number) => core(who, "deposit", (r) => ({ member: r.address(who), amount: amount(value) }), `${who} deposits ${value}`);
const debtArgs = (from: string, to: string, value: number, n: number): Args => (r) => ({
  debtor: r.address(from), creditor: r.address(to), amount: amount(value), reference: reference(n),
});
const debt = (from: string, to: string, value: number, n: number, save?: string) =>
  core(from, "register_debt", debtArgs(from, to, value, n), `${from} records a debt of ${value} to ${to}`, { save });
const close = (label = "Manager closes the round") =>
  core("manager", "close_round", (r) => ({ caller: r.address("manager") }), label);

const openDebts = (count: number) =>
  check(`${count} debt(s) still open`, async (r) => expect("open debts", (await r.read("core", "debts")).length, count));
const settled = () => check("Every debt is settled", async (r) => {
  expect("open debts", (await r.read("core", "debts")).length, 0);
  return "all debts settled";
});

/** Amount settled by the last round, read from the contract. */
const lastVolume = (value: number, label = `The contract settled ${value}`) =>
  check(label, async (r) => {
    const last = await r.read("core", "last_settlement");
    expect("settled volume", human(last.debts.reduce((t: bigint, d: any) => t + d.amount, 0n)), value);
  });

/** The open round, in the solver's format. */
async function solverInput(r: Run) {
  const round = await r.read("core", "round");
  const [debts, lines, config] = await Promise.all(["debts", "lines", "config"].map((fn) => r.read("core", fn)));
  const retained = round.debts.map((n: bigint) => debts.find((d: any) => d.id === n));
  return {
    number: round.number as number,
    input: {
      participants: round.balances.map((balance: bigint) => ({ balance })),
      debts: retained.map((d: any) => ({ id: d.id, debtor: d.debtor, creditor: d.creditor, amount: d.amount, age: d.age, eligibleFrom: d.eligible_from })),
      creditLines: round.reserves.map(([line, reserve]: [bigint, bigint]) => {
        const l = lines.find((x: any) => x.id === line);
        return { borrower: l.borrower, creditor: l.creditor, reserve };
      }),
      config: { scoreBase: BigInt(config.score_base), ageCap: config.age_cap },
    },
  };
}
const propose = (solver: string, method: typeof solveExact, label: string) =>
  core(solver, "propose", async (r) => {
    const { number, input } = await solverInput(r);
    return { solver: r.address(solver), round: number, mask: method(input).mask };
  }, label);
const proposeMask = (mask: bigint): Args => async (r) => ({ solver: r.address("solver"), round: (await r.read("core", "round")).number, mask });
const finalize = core("solver", "finalize", async (r) => ({ round: (await r.read("core", "round")).number }), "Round finalized", {
  wait: { seconds: 30, why: "proposal window", until: async (r) => Number((await r.read("core", "round")).window_end) },
});

business({
  id: "B1", title: "Debt loop A to B to C to A",
  explanation: "Each owes the next 1000 and nobody has money: the loop cancels out.",
  expected: "everything settled with no money",
  roles: [A, B, C], balances: { a: 0, b: 0, c: 0 },
  steps: [debt("a", "b", 1_000, 1), debt("b", "c", 1_000, 2), debt("c", "a", 1_000, 3), close("Round closed: everyone is solvent"), settled()],
});

business({
  id: "B2", title: "Only the difference moves: 1000 against 800",
  explanation: "A owes B 1000, B owes A 800: 200 are enough.",
  expected: "200 move",
  roles: [A, B], balances: { a: 0, b: 200 },
  steps: [deposit("a", 200), debt("a", "b", 1_000, 1), debt("b", "a", 800, 2), close("Round closed: everyone is solvent"), settled()],
});

const PILOT: Step[] = [
  deposit("joinery", 10_000), deposit("wholesaler", 1_000),
  debt("joinery", "wholesaler", 9_000, 1), debt("joinery", "trader", 6_000, 2), debt("trader", "haulier", 6_000, 3),
  debt("haulier", "workshop", 6_000, 4), debt("workshop", "joinery", 4_000, 5), debt("wholesaler", "haulier", 15_000, 6),
  close(),
  check("Three methods compared on the chain state", async (r) => {
    const { input } = await solverInput(r);
    const volumes = [solveAllOrNothing(input), solveGreedy(input), solveExact(input)].map((s) => human(s.settledVolume));
    expect("volumes", volumes.join(" "), "0 9000 22000");
    return `all or nothing ${volumes[0]}, largest first ${volumes[1]}, solver ${volumes[2]}`;
  }),
  propose("solver", solveExact, "Solver proposes the best settlement"),
  finalize,
  lastVolume(22_000),
  openDebts(2),
];
const TIMBER = [JOINERY, TRADER, HAULIER, WORKSHOP, WHOLESALER, SOLVER];

business({
  id: "B3", title: "Timber pilot case",
  explanation: "46,000 of invoices and 11,000 of cash: paying everything or nothing settles 0, largest first 9,000, the solver 22,000.",
  expected: "0, 9000, 22000 with the solver",
  roles: TIMBER, balances: { joinery: 8_000, trader: 0, haulier: 0, workshop: 2_000, wholesaler: 1_000 },
  end: { debts: 2 }, window: 60,
  steps: PILOT,
});

const advance = (borrower: string, creditor: string, value: number, name: string): Step[] => [
  core("financier", "offer_line", (r) => ({ lender: r.address("financier"), borrower: r.address(borrower), creditor: r.address(creditor), amount: amount(value) }), `Financier offers ${value} to ${borrower}`, { save: name }),
  core(borrower, "accept_line", (r) => ({ id: id(r, name) }), `${borrower} accepts the advance`),
];
business({
  id: "B4", title: "Funded advances unlock the rest",
  explanation: "Two advances from a financier settle the invoices the solver had to leave.",
  expected: "46000 settled",
  roles: [...TIMBER, FINANCIER], balances: { joinery: 0, trader: 0, haulier: 15_000, workshop: 2_000, wholesaler: 0, financier: 0 },
  window: 60,
  steps: [
    ...PILOT,
    ...advance("joinery", "wholesaler", 1_000, "line1"), ...advance("wholesaler", "haulier", 5_000, "line2"),
    close("Round closed with the advances: everyone is solvent"), settled(),
    lastVolume(24_000, "The second round settled 24000: 46000 in total"),
  ],
});

// The invoice arises from a 30-day credit order: it is sold before its due date.
const CREDIT_DAYS = 30;
const creditSale: Step[] = [
  call("workshop", "propose_order", (r) => {
    const deliver = r.now() + r.pace.deadline;
    r.saved.sale = { terms: {
      seller: r.address("workshop"), buyer: r.address("haulier"), foreman: undefined, amount: amount(2_000), bond: 0n, advance: 0n,
      secured: false, shares: [], offer_until: BigInt(deliver - 5), deliver_until: BigInt(deliver), end_limit: BigInt(deliver),
      contest_delay: 0n, block_delay: BigInt(r.pace.deadline), payment_delay: BigInt(CREDIT_DAYS * 86_400), late_period: 60n,
      late_bps: 0, late_cap_bps: 0, retention_bps: 0, retention_delay: 0n, reference: reference(1),
    } };
    return { terms: r.saved.sale.terms };
  }, "Workshop offers a job of 2000, payable 30 days after approval", { save: "sale" }),
  call("haulier", "sign_order", async (r) => ({ id: id(r, "sale"), terms_hash: await r.read("commerce", "terms_hash", { terms: r.saved.sale.terms }) }), "Haulier signs on credit, nothing locked"),
  call("workshop", "declare_delivery", (r) => ({ id: id(r, "sale"), proof: reference(900) }), "Workshop declares the work done"),
  call("haulier", "accept", (r) => ({ id: id(r, "sale") }), "Haulier accepts: the invoice of 2000 is recorded"),
  check("The invoice is recorded and not yet due", async (r) => {
    const debts = await r.read("core", "debts");
    expect("open debts", debts.length, 1);
    expect("amount", human(debts[0].amount), 2_000);
    const days = (Number(debts[0].due) - r.now()) / 86_400;
    if (!(days > CREDIT_DAYS - 1)) throw new Error(`the invoice should be due in ${CREDIT_DAYS} days, got ${days}`);
    r.saved.invoice = debts[0].id;
    return `the invoice is due in ${CREDIT_DAYS} days`;
  }),
];

business({
  id: "B5", title: "Sale of an invoice",
  explanation: "The supplier sells a 2000 invoice, due in 30 days, for 1900: he is paid before it is due.",
  expected: "supplier paid before the due date",
  roles: [HAULIER, WORKSHOP, FINANCIER], balances: { workshop: 1_900, financier: 2_000, haulier: 0 },
  commerce: true,
  steps: [
    ...creditSale,
    core("workshop", "offer_claim", (r) => ({ id: r.saved.invoice, price: amount(1_900) }), "Workshop puts the invoice up for sale at 1900"),
    core("financier", "buy_claim", (r) => ({ id: r.saved.invoice, buyer: r.address("financier"), price: amount(1_900) }), "Financier buys it"),
    balances({ workshop: 1_900, financier: 0 }),
    deposit("haulier", 2_000), close("Round closed: the financier is paid"), settled(),
  ],
});

const canBuy = (who: string, expected: boolean) =>
  check(`${who} ${expected ? "can" : "cannot"} buy on credit`, async (r) =>
    expect("can buy on credit", await r.read("core", "can_buy_on_credit", { member: r.address(who) }), expected));
business({
  id: "B6", title: "Unpaid invoice and guarantee fund",
  explanation: "The fund pays the creditor and suspends the debtor until he reimburses.",
  expected: "creditor paid, debtor suspended",
  roles: [TRADER, HAULIER, WORKSHOP], balances: { workshop: 1_000, trader: 0, haulier: 0 }, end: { fund: 1_200 },
  steps: [
    ...["workshop", "haulier"].map((who) => core(who, "contribute", (r) => ({ member: r.address(who), amount: amount(600) }), `${who} contributes 600 to the fund`)),
    core("trader", "register_debt", (r) => { r.saved.due = r.now(); return debtArgs("trader", "workshop", 1_000, 1)(r); }, "trader records a debt of 1000 to workshop", { save: "invoice" }),
    core("workshop", "claim_guarantee", (r) => ({ id: id(r, "invoice") }), "Workshop claims the unpaid invoice", {
      wait: { seconds: 50, why: "grace period", until: (r) => r.saved.due + 45 },
    }),
    core("manager", "approve_claim", (r) => ({ id: id(r, "invoice") }), "Manager approves: the fund pays"),
    balances({ workshop: 1_000 }), canBuy("trader", false),
    check("The fund went from 1200 to 200 and the invoice is gone", async (r) => {
      expect("fund", human((await r.read("core", "fund"))[0]), 200);
      expect("open debts", (await r.read("core", "debts")).length, 0);
    }),
    core("trader", "reimburse", (r) => ({ debtor: r.address("trader"), amount: amount(1_000) }), "Trader reimburses the fund"),
    canBuy("trader", true),
  ],
});

business({
  id: "B7", title: "Impossible settlement proposed by a solver",
  explanation: "A has 100 and owes 100 and 300: a proposal paying both is refused by the contract.",
  expected: "refused by the contract; only what is payable is settled",
  roles: [A, B, C, SOLVER], balances: { a: 0, b: 100, c: 0 }, end: { debts: 1 }, window: 60,
  steps: [
    deposit("a", 100), debt("a", "b", 100, 1), debt("a", "c", 300, 2), close(),
    no("solver", "propose", proposeMask(3n), "Insolvent", "Solver proposes to pay both debts"),
    propose("solver", solveExact, "Solver proposes what can be paid"), finalize, lastVolume(100), openDebts(1),
  ],
});

business({
  id: "B8", title: "Two competing solvers",
  explanation: "The better score replaces the other; coming back with the worse one is refused.",
  expected: "the best score wins",
  roles: [...TIMBER, SOLVER2], balances: { joinery: 8_000, trader: 0, haulier: 0, workshop: 2_000, wholesaler: 1_000 },
  end: { debts: 2 }, window: 60,
  steps: [
    ...PILOT.slice(0, 9),
    propose("solver", solveGreedy, "First solver proposes largest first (9000)"),
    propose("solver2", solveExact, "Second solver proposes the best (22000)"),
    no("solver", "propose", async (r) => {
      const { number, input } = await solverInput(r);
      return { solver: r.address("solver"), round: number, mask: solveGreedy(input).mask };
    }, "NotBetter", "First solver comes back with the worse proposal"),
    finalize,
    check("The second solver won", async (r) => {
      const last = await r.read("core", "last_settlement");
      expect("winning solver", last.solver, r.address("solver2"));
      return "second solver recorded as winner";
    }),
    lastVolume(22_000),
  ],
});

const stuck = [deposit("a", 100), debt("a", "b", 300, 1), close()];

business({
  id: "B9", title: "No solver answers",
  explanation: "Nothing is proposed during the window: nothing moves and the debts remain.",
  expected: "nothing settled, debts remain",
  roles: [A, B, SOLVER], balances: { a: 100, b: 0 }, end: { debts: 1 },
  steps: [
    ...stuck,
    core("manager", "finalize", async (r) => ({ round: (await r.read("core", "round")).number }), "Nobody proposed: a third party closes the round", {
      wait: { seconds: 30, why: "proposal window", until: async (r) => Number((await r.read("core", "round")).window_end) },
    }),
    openDebts(1),
  ],
});

business({
  id: "B10", title: "Withdrawal during a settlement",
  explanation: "A debtor of the open round cannot take his money out before it ends.",
  expected: "refused to the debtor",
  roles: [A, B, SOLVER], balances: { a: 100, b: 0 }, end: { debts: 1 },
  steps: [
    ...stuck,
    no("a", "withdraw", (r) => ({ member: r.address("a"), amount: amount(100) }), "Frozen", "A tries to withdraw during the round"),
    finalize, openDebts(1),
  ],
});

business({
  id: "B11", title: "Fake invoice made up by the creditor",
  explanation: "Only the debtor can record a debt.",
  expected: "impossible: only the debtor records it",
  roles: [A, B], balances: { a: 0, b: 0 },
  steps: [no("b", "register_debt", debtArgs("a", "b", 500, 1), "authorization", "B records a debt of A, without A's signature", "a"), openDebts(0)],
});

business({
  id: "B12", title: "Excluded member with debts",
  explanation: "An excluded member takes no new commitment but still settles what he owes.",
  expected: "he settles his affairs, with no new commitments",
  roles: [A, B], balances: { a: 0, b: 500 },
  steps: [
    debt("a", "b", 500, 1),
    core("manager", "remove_member", (r) => ({ member: r.address("a") }), "Manager excludes A"),
    no("a", "register_debt", debtArgs("a", "b", 100, 2), "NotMember", "A tries a new commitment"),
    deposit("a", 500), close("Round closed: A's debt is paid"), settled(),
  ],
});

export default list;
