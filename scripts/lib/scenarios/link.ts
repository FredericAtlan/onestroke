// From the building site to the supply chain (L1 to L3): a credit order whose
// debt enters a netting round with debts between businesses.
import { solveExact } from "../../../solver/src/index.ts";
import { amount, reference } from "../session.ts";
import type { Args, Scenario, Step } from "../types.ts";
import { FOREMAN, byId, call, check, declare, expect, order, refused, role, validate } from "./steps.ts";

const list: Scenario[] = [];
const link = (s: Omit<Scenario, "group" | "commerce">) => list.push({ group: "L", commerce: true, end: {}, ...s });

const OWNER = role("owner", "Owner", true, 2_000);
const ARTISAN = role("artisan", "Artisan", true, 100);
const SAWMILL = role("sawmill", "Sawmill", true);
const HAULIER = role("haulier", "Haulier", true);
const PARTIES = [OWNER, ARTISAN, FOREMAN, SAWMILL, HAULIER];
const LIMIT = " On credit the owner has locked nothing: if he does not pay, the guarantee fund and the payment record apply, not an escrow.";

const debt = (from: string, to: string, n: number) =>
  call(from, "register_debt", (r) => ({ debtor: r.address(from), creditor: r.address(to), amount: amount(1_000), reference: reference(n) }),
    `${from} records a debt of 1000 to ${to}`, { contract: "core" });
const chainOfDebts = [debt("artisan", "sawmill", 1), debt("sawmill", "haulier", 2)];
const deposit = call("owner", "deposit", (r) => ({ member: r.address("owner"), amount: amount(1_000) }), "Owner deposits 1000", { contract: "core" });
const close = (label: string) => call("manager", "close_round", ((r) => ({ caller: r.address("manager") })) as Args, label, { contract: "core" });

const openDebts = (count: number, label = `${count} debt(s) open`) =>
  check(label, async (r) => expect("open debts", (await r.read("core", "debts")).length, count));
/** The foreman has validated: the owner's debt to the artisan is in the core. */
const worksiteDebt = check("The validated work is now a debt of the owner to the artisan", async (r) => {
  const debts = await r.read("core", "debts");
  const members = await r.read("core", "members");
  const found = debts.find((d: any) => members[d.debtor][0] === r.address("owner") && members[d.creditor][0] === r.address("artisan"));
  expect("worksite debt", found?.amount, amount(1_000));
  expect("pending debts", (await r.order("work")).pending.length, 0);
});
const settled = (total: number): Step =>
  check("Every debt is settled", async (r) => {
    expect("open debts", (await r.read("core", "debts")).length, 0);
    const last = await r.read("core", "last_settlement");
    const volume = last.debts.reduce((sum: bigint, d: any) => sum + d.amount, 0n);
    expect("settled volume", volume, amount(total));
    return `${total} of invoices settled`;
  });

const WORK: Step[] = [...order("work", { onCredit: true, bond: 0 }, "Work order on credit"), declare("work", "Work order on credit")];
const validated: Step[] = [...WORK, openDebts(0, "No debt before validation"), validate("work", 1_000), worksiteDebt];

link({
  id: "L1", title: "From the building site to the supply chain",
  explanation: "The validated work becomes a debt that nets with the artisan's own invoices: only the owner brings money." + LIMIT,
  expected: "3,000 of invoices settled with 1,000: haulier paid, artisan and sawmill cleared",
  roles: PARTIES, balances: { owner: 0, artisan: 0, sawmill: 0, haulier: 1_000 },
  steps: [...validated, ...chainOfDebts, deposit, close("Netting round: everyone is solvent"), settled(3_000)],
});

link({
  id: "L2", title: "The loop closes",
  explanation: "The haulier also owes the owner 1000 on another job: the loop needs no money at all." + LIMIT,
  expected: "4,000 settled with 0",
  roles: PARTIES, balances: { owner: 0, artisan: 0, sawmill: 0, haulier: 0 },
  steps: [...validated, ...chainOfDebts, debt("haulier", "owner", 3), close("Netting round: the loop cancels out"), settled(4_000)],
});

link({
  id: "L3", title: "Work refused",
  explanation: "The foreman refuses: no debt is created for the work, so the chain behind the artisan is not paid and its debts remain." + LIMIT,
  expected: "no debt for the work; the chain is not paid, the other debts remain",
  roles: [...PARTIES, role("solver", "Solver", false)], balances: { owner: 1_000, artisan: 0, sawmill: 0, haulier: 0 }, end: { debts: 2 },
  steps: [
    ...WORK,
    call("foreman", "reject", byId("work"), "Foreman refuses the work"),
    openDebts(0, "No debt for the refused work"),
    ...chainOfDebts, deposit, close("Netting round opened: nobody in the chain can pay"),
    check("No set of these invoices can be paid", async (r) => {
      const round = await r.read("core", "round");
      const [debts, config] = await Promise.all(["debts", "config"].map((fn) => r.read("core", fn)));
      const best = solveExact({
        participants: round.balances.map((balance: bigint) => ({ balance })),
        debts: debts.map((d: any) => ({ id: d.id, debtor: d.debtor, creditor: d.creditor, amount: d.amount, age: d.age, eligibleFrom: d.eligible_from })),
        creditLines: [], config: { scoreBase: BigInt(config.score_base), ageCap: config.age_cap },
      });
      expect("best settlement", best.mask, 0n);
    }),
    refused("solver", "propose", async (r) => ({ solver: r.address("solver"), round: (await r.read("core", "round")).number, mask: 3n }),
      "Insolvent", "A solver tries to settle the chain anyway", { contract: "core" }),
    call("manager", "finalize", async (r) => ({ round: (await r.read("core", "round")).number }), "Round finalized: nothing settled", {
      contract: "core",
      wait: { seconds: 30, why: "proposal window", until: async (r) => Number((await r.read("core", "round")).window_end) },
    }),
    openDebts(2, "The two business debts remain"),
  ],
});

export default list;
