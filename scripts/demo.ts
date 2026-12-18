// Full scenario on Stellar testnet. Test money only.
// Usage: node --experimental-strip-types scripts/demo.ts
// Requires `stellar contract build` beforehand and the `stellar` CLI.
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { solveAllOrNothing, solveExact, solveGreedy } from "../solver/src/index.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RUN = Date.now().toString(36).slice(-5);
const UNIT = 10_000_000n; // 7 decimals
const WINDOW = 60;
const GRACE = 90;
const CONVENTION = "c0".repeat(32);

const eur = (n: number) => (BigInt(n) * UNIT).toString();
const NAMES: Record<string, string> = {
  joinery: "joinery", timber: "timber merchant", haulier: "haulier", workshop: "workshop", wholesaler: "wholesaler", financier: "financier",
};
const show = (x: bigint | string) => `${BigInt(x) / UNIT} €`;
const sleep = (s: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, s * 1000);

const proofs: { step: string; tx: string }[] = [];

function cli(args: string[]): { out: string; err: string } {
  for (let attempt = 1; ; attempt++) {
    const p = spawnSync("stellar", args, { cwd: ROOT, encoding: "utf8" });
    if (p.status === 0) return { out: p.stdout.trim(), err: p.stderr };
    // Testnet outages are transient; a refusal by the contract is not.
    const transient = /timeout|timed out|connection|502|503|429|TRY_AGAIN/i.test(p.stderr);
    if (!transient || attempt >= 3) throw new Error(`stellar ${args.slice(0, 6).join(" ")}\n${p.stderr}`);
    sleep(5);
  }
}

const keys = new Map<string, string>(); // role -> address
const alias = (role: string) => `demo-${RUN}-${role}`;
function account(role: string): string {
  cli(["keys", "generate", alias(role), "--network", "testnet", "--fund"]);
  const address = cli(["keys", "address", alias(role)]).out;
  keys.set(role, address);
  return address;
}
const a = (role: string) => keys.get(role)!;

/** Call signed by `source`; the other signers are local keys recognised by their address. */
function call(source: string, contract: string, fn: string, args: Record<string, unknown> = {}, step?: string): any {
  const flat = Object.entries(args).flatMap(([k, v]) => [
    `--${k}`,
    typeof v === "string" ? v : JSON.stringify(v),
  ]);
  const { out, err } = cli([
    "contract", "invoke", "--id", contract, "--source", alias(source), "--network", "testnet",
    "--send", step ? "yes" : "default", "--", fn, ...flat,
  ]);
  if (step) {
    const tx = [...err.matchAll(/\b[0-9a-f]{64}\b/g)].pop()?.[0] ?? "";
    proofs.push({ step, tx });
    console.log(`  ✔ ${step}`);
  }
  return out ? JSON.parse(out) : undefined;
}

function deploy(wasm: string, args: Record<string, unknown>): string {
  const flat = Object.entries(args).flatMap(([k, v]) => [`--${k}`, typeof v === "string" ? v : JSON.stringify(v)]);
  return cli([
    "contract", "deploy", "--wasm", `target/wasm32v1-none/release/${wasm}.wasm`,
    "--source", alias("manager"), "--network", "testnet", "--", ...flat,
  ]).out;
}

const FIRMS = ["joinery", "timber", "haulier", "workshop", "wholesaler", "financier"];
let core = "";
let commerce = "";
let token = "";

/** State read on the chain, in the solver's format. */
function solverInput(round: any) {
  const debts: any[] = call("manager", core, "debts");
  const lines: any[] = call("manager", core, "lines");
  const config = call("manager", core, "config");
  const retained = round.debts.map((id: unknown) => debts.find((d) => String(d.id) === String(id)));
  return {
    participants: round.balances.map((b: string) => ({ balance: BigInt(b) })),
    debts: retained.map((d: any) => ({
      id: d.id, debtor: d.debtor, creditor: d.creditor, amount: BigInt(d.amount),
      age: d.age, eligibleFrom: BigInt(d.eligible_from),
    })),
    creditLines: round.reserves.map(([id, reserve]: [unknown, string]) => {
      const l = lines.find((x) => String(x.id) === String(id));
      return { borrower: l.borrower, creditor: l.creditor, reserve: BigInt(reserve) };
    }),
    config: { scoreBase: BigInt(config.score_base), ageCap: config.age_cap },
  };
}

/** Closes, searches for the best settlement, proposes it and applies it after the window. */
function clear(label: string) {
  const number = call("manager", core, "close_round", { caller: a("manager") }, `${label}: round closed`);
  const round = call("manager", core, "round");
  if (!round) {
    console.log("    everything is solvent: settled at close");
    return;
  }
  const input = solverInput(round);
  const [all, greedy, exact] = [solveAllOrNothing(input), solveGreedy(input), solveExact(input)];
  console.log(`    all or nothing ${show(all.settledVolume)} | largest first ${show(greedy.settledVolume)} | solver ${show(exact.settledVolume)}`);
  if (exact.mask === 0n) throw new Error("no settlement possible");
  call("solver", core, "propose", { solver: a("solver"), round: number, mask: exact.mask.toString() }, `${label}: solver proposal`);
  console.log(`    waiting for the window (${WINDOW} s)…`);
  sleep(WINDOW + 10);
  call("solver", core, "finalize", { round: number }, `${label}: settlement`);
}

function balances(label: string) {
  const members: any[] = call("manager", core, "members");
  const text = FIRMS.map((f, i) => `${NAMES[f]} ${show(members[i][1])}`).join(", ");
  console.log(`  ${label}: ${text}`);
}

const reference = (n: number) => n.toString(16).padStart(64, "0");
const debt = (from: string, to: string, amount: number, n: number) =>
  call(from, core, "register_debt", { debtor: a(from), creditor: a(to), amount: eur(amount), reference: reference(n) }, `invoice ${NAMES[from]} → ${NAMES[to]} €${amount}`);

console.log(`Run ${RUN}: creating test accounts…`);
for (const role of ["issuer", "manager", "solver", "foreman", ...FIRMS]) account(role);

console.log("Deploying…");
const asset = `EURT:${a("issuer")}`;
for (const firm of FIRMS) cli(["tx", "new", "change-trust", "--source", alias(firm), "--line", asset, "--network", "testnet"]);
token = cli(["contract", "asset", "deploy", "--asset", asset, "--source", alias("issuer"), "--network", "testnet"]).out;
for (const firm of FIRMS) call("issuer", token, "mint", { to: a(firm), amount: eur(100_000) }, `test money for the ${NAMES[firm]}`);
core = deploy("settlement_core", {
  admin: a("manager"),
  config: {
    token, convention: CONVENTION, window: WINDOW, min_gap: 1, max_members: 16, max_lines: 8, quota: 8,
    ttl_rounds: 12, score_base: 4, age_cap: 12, min_amount: eur(1), max_amount: eur(100_000),
    grace: GRACE, guarantee_cap: eur(5_000),
  },
});
commerce = deploy("settlement_commerce", { core });
call("manager", core, "set_commerce", { commerce }, "commerce contract wired");

console.log("Members joining…");
for (const firm of FIRMS) {
  call("manager", core, "invite", { member: a(firm) }, `${NAMES[firm]} invited`);
  call(firm, core, "join", { member: a(firm), convention: CONVENTION }, `${NAMES[firm]} joins`);
}

console.log("\n1. Netting: €46,000 of invoices, €11,000 of cash");
call("joinery", core, "deposit", { member: a("joinery"), amount: eur(10_000) }, "joinery deposits");
call("wholesaler", core, "deposit", { member: a("wholesaler"), amount: eur(1_000) }, "wholesaler deposits");
debt("joinery", "wholesaler", 9_000, 1);
debt("joinery", "timber", 6_000, 2);
debt("timber", "haulier", 6_000, 3);
debt("haulier", "workshop", 6_000, 4);
debt("workshop", "joinery", 4_000, 5);
debt("wholesaler", "haulier", 15_000, 6);
clear("netting");
balances("balances");

console.log("\n2. Two advances from a financier unlock the rest");
for (const [borrower, creditor, amount] of [["joinery", "wholesaler", 1_000], ["wholesaler", "haulier", 5_000]] as const) {
  const id = call("financier", core, "offer_line", { lender: a("financier"), borrower: a(borrower), creditor: a(creditor), amount: eur(amount) }, `advance offered to the ${NAMES[borrower]}`);
  call(borrower, core, "accept_line", { id }, `advance accepted by the ${NAMES[borrower]}`);
}
clear("with advances");
balances("balances");

console.log("\n3. Orders with proof of delivery");
const now = Math.floor(Date.now() / 1000);
const terms = (seller: string, buyer: string, amount: number, secured: boolean) => ({
  seller: a(seller), buyer: a(buyer), foreman: a("foreman"),
  amount: eur(amount), bond: "0", advance: "0", secured, shares: [],
  offer_until: now + 3600, deliver_until: now + 7200, end_limit: now + 7200,
  // Zero contest delay: the foreman's signature pays immediately.
  contest_delay: 0, block_delay: 600, payment_delay: 0,
  late_period: 60, late_bps: 0, late_cap_bps: 0, retention_bps: 0, retention_delay: 0,
  reference: reference(100 + amount),
});
function order(seller: string, buyer: string, amount: number, secured: boolean) {
  const t = terms(seller, buyer, amount, secured);
  const kind = secured ? "prepaid" : "credit";
  const id = call(seller, commerce, "propose_order", { terms: t }, `${kind} order ${NAMES[seller]} → ${NAMES[buyer]}`);
  const hash = call(seller, commerce, "terms_hash", { terms: t });
  call(buyer, commerce, "sign_order", { id, terms_hash: hash }, `${NAMES[buyer]} signs`);
  call(seller, commerce, "declare_delivery", { id, proof: reference(200 + amount) }, `${NAMES[seller]} declares delivery`);
  call("foreman", commerce, "validate", { id, amount: eur(amount) }, "site foreman validates");
}
order("joinery", "wholesaler", 3_000, true);
order("workshop", "timber", 1_000, false);

console.log("\n4. Unpaid: the guarantee fund pays");
const unpaid = call("manager", core, "debts").find((d: any) => d.amount === eur(1_000)).id;
for (const firm of ["workshop", "haulier"]) call(firm, core, "contribute", { member: a(firm), amount: eur(600) }, `${NAMES[firm]} contributes to the guarantee fund`);
console.log(`    waiting for the grace period (${GRACE} s)…`);
sleep(GRACE + 10);
call("workshop", core, "claim_guarantee", { id: unpaid }, "unpaid seller claims");
call("manager", core, "approve_claim", { id: unpaid }, "the fund pays, the buyer is suspended");
console.log(`    can the buyer still buy on credit? ${call("manager", core, "can_buy_on_credit", { member: a("timber") })}`);
call("timber", core, "reimburse", { debtor: a("timber"), amount: eur(1_000) }, "the buyer reimburses the fund");

console.log("\n5. Sale of an invoice");
const invoice = debt("haulier", "workshop", 2_000, 7) ?? call("manager", core, "debts").at(-1).id;
call("workshop", core, "offer_claim", { id: invoice, price: eur(1_900) }, "invoice put up for sale at €1900");
call("financier", core, "buy_claim", { id: invoice, buyer: a("financier"), price: eur(1_900) }, "bought by the financier");
call("haulier", core, "deposit", { member: a("haulier"), amount: eur(2_000) }, "haulier deposits");
clear("payment to the financier");
balances("balances");

mkdirSync(join(ROOT, "deployments"), { recursive: true });
const explorer = "https://stellar.expert/explorer/testnet";
writeFileSync(join(ROOT, "deployments", "testnet.json"), JSON.stringify({ run: RUN, core, commerce, token, accounts: Object.fromEntries(keys), proofs }, null, 2) + "\n");
writeFileSync(join(ROOT, "deployments", "PROOFS.md"), [
  "# Proofs on Stellar testnet", "",
  "Test money and test accounts. Replay with `node --experimental-strip-types scripts/demo.ts`.", "",
  `- [Core contract](${explorer}/contract/${core}): \`${core}\``,
  `- [Commerce contract](${explorer}/contract/${commerce}): \`${commerce}\``,
  "", "| Step | Transaction |", "|---|---|",
  ...proofs.map((p) => `| ${p.step} | ${p.tx ? `[${p.tx.slice(0, 12)}…](${explorer}/tx/${p.tx})` : "—"} |`), "",
].join("\n"));
console.log(`\nDone: ${proofs.length} steps, proofs in deployments/PROOFS.md`);
