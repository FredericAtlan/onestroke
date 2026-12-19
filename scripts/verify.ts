// Re-checks the published runs against Stellar testnet. No key, no account, nothing is sent.
//
// Usage: node --experimental-strip-types scripts/verify.ts [F1 D1 …]   (none: all scenarios)
//
// For every scenario of deployments/scenarios.json:
//   1. the code installed behind its contracts is the one of deployments/wasm.json, and its core
//      is wired to the published commerce contract;
//   2. every transaction is read back: same contract, function, sender, outcome;
//   3. every refusal left on the chain failed for a missing signature;
//   4. balances, wallets, locked money, guarantee fund and open debts are read again and compared
//      with the recorded final state and with what the scenario expects;
//   5. conservation: contract + wallets hold exactly what was issued at the start.
// The wired commerce contract and the transactions of deployments/testnet.json (the pilot demo)
// are read back too.
//
// Exit code: 0 everything matches, 1 something does not match, 2 something could not be read.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Asset } from "@stellar/stellar-sdk";
import { getScenario, scenarios as catalog, verify, type Report, type Verification } from "./lib/index.ts";
import { Chain } from "./lib/chain.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (name: string) => JSON.parse(readFileSync(join(ROOT, "deployments", name), "utf8"));
const published = read("scenarios.json");
const wasm = read("wasm.json") as { core: string; commerce: string };
const UNIT = 10_000_000;
const human = (x: bigint) => Number(x) / UNIT;

const chain = new Chain();
const mismatches: string[] = [];
const unread: string[] = [];
const totals = { scenarios: 0, succeeded: 0, refused: 0, offChain: 0, states: 0 };

/** Money of one private circle as the chain holds it now. */
async function money(report: Report) {
  const core = { id: report.contracts.core!, spec: await chain.spec(wasm.core) };
  const asset = new Asset("EURT", report.accounts.issuer!);
  const scenario = getScenario(report.id);
  const holders = scenario.roles.filter((r) => r.funds > 0);
  const [commerce, members, fund, debts, held, wallets] = await Promise.all([
    chain.view(core, "commerce") as Promise<string | undefined>,
    chain.view(core, "members") as Promise<any[]>,
    chain.view(core, "fund") as Promise<any>,
    chain.view(core, "debts") as Promise<any[]>,
    chain.contractBalance(core.id, asset),
    Promise.all(holders.map((r) => chain.walletBalance(report.accounts[r.key]!, asset))),
  ]);
  const byMember = new Map(members.map((m) => [m[0], m[1] as bigint]));
  const roleOf = new Map(Object.entries(report.accounts).map(([role, address]) => [address, role]));
  const roleAt = (slot: number) => roleOf.get(members[slot]?.[0]) ?? String(slot);
  const credited = members.reduce((t, m) => t + BigInt(m[1]), 0n);
  const pot = BigInt(fund[0]);
  return {
    commerce: commerce ?? undefined,
    locked: held - credited - pot,
    issued: holders.reduce((t, r) => t + BigInt(Math.round(r.funds * UNIT)), 0n),
    total: held + wallets.reduce((t, w) => t + w, 0n),
    view: {
      balances: Object.fromEntries(scenario.roles.filter((r) => r.member).map((r) => [r.key, human(byMember.get(report.accounts[r.key]!) ?? 0n)])),
      wallets: Object.fromEntries(holders.map((r, i) => [r.key, human(wallets[i]!)])),
      locked: human(held - credited - pot),
      fund: human(pot),
      debts: debts.map((d) => ({ debtor: roleAt(d.debtor), creditor: roleAt(d.creditor), amount: human(d.amount) })),
    },
  };
}

/** JSON with sorted keys, to compare two readings. */
const canon = (v: unknown) =>
  JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));

/** Reads the transactions; a read that fails is tried again before being reported. */
async function transactions(report: Report): Promise<Verification[]> {
  let found: Verification[] = [];
  for (let attempt = 1; attempt <= 4; attempt++) {
    found = await verify(report, undefined, wasm);
    if (!found.some((v) => v.tx && v.verdict === "unverifiable")) break;
    await new Promise((r) => setTimeout(r, attempt * 3_000));
  }
  return found;
}

async function scenario(report: Report) {
  const fail = (text: string) => mismatches.push(`${report.id}: ${text}`);
  const before = { m: mismatches.length, u: unread.length };
  totals.scenarios++;

  for (const v of await transactions(report)) {
    const result = report.results[v.position]!;
    if (v.verdict === "mismatch") fail(`"${result.label}" ${v.detail}`);
    else if (v.verdict === "unverifiable") {
      if (v.tx) unread.push(`${report.id}: "${result.label}" ${v.detail}`);
      else totals.offChain++;
    } else if (result.kind === "refused") totals.refused++;
    else totals.succeeded++;
  }

  // Within the published file: a refused step moves no money.
  report.results.forEach((r, i) => {
    if (r.kind !== "refused") return;
    const previous = report.results[i - 1] ?? report.start!;
    const funds = (x: typeof previous) => canon([x.balances, x.wallets, x.locked, x.fund, x.debts]);
    if (funds(r) !== funds(previous)) fail(`money moved across the refusal "${r.label}"`);
  });

  try {
    const now = await money(report);
    const last = report.results.at(-1)!;
    totals.states++;
    if (now.commerce !== report.contracts.commerce) {
      fail(`the core is wired to commerce ${now.commerce ?? "none"}, published ${report.contracts.commerce ?? "none"}`);
    }
    for (const key of ["balances", "wallets", "locked", "fund", "debts"] as const) {
      if (canon(now.view[key]) !== canon(last[key])) fail(`${key} on chain ${canon(now.view[key])}, published ${canon(last[key])}`);
    }
    if (now.total !== now.issued) fail(`money not conserved: ${human(now.total)} held, ${human(now.issued)} issued`);
    if (now.locked < 0n) fail(`the contract owes more than it holds (${human(now.locked)})`);

    const { balances, end, roles } = getScenario(report.id);
    const members = end && Object.keys(balances).length ? roles.filter((r) => r.member).map((r) => r.key) : Object.keys(balances);
    for (const role of members) {
      const expected = balances[role] ?? 0;
      if (now.view.balances[role] !== expected) fail(`${role}: the scenario expects ${expected}, the chain holds ${now.view.balances[role]}`);
    }
    if (end) {
      const found = { locked: now.view.locked, fund: now.view.fund, debts: now.view.debts.length };
      for (const [what, value] of Object.entries(found)) {
        const expected = end[what as keyof typeof found] ?? 0;
        if (value !== expected) fail(`${what}: the scenario expects ${expected}, the chain holds ${value}`);
      }
    }
  } catch (e) {
    unread.push(`${report.id}: final state (${(e as Error).message.split("\n")[0]})`);
  }

  const status = mismatches.length > before.m ? "FAIL" : unread.length > before.u ? "????" : "ok  ";
  console.log(`${status} ${report.id.padEnd(4)} ${report.title}`);
}

/** The pilot demo publishes one transaction per step. */
async function demo() {
  const proofs: { step: string; tx?: string }[] = read("testnet.json").proofs.filter((p: { tx?: string }) => p.tx);
  const pilot = read("testnet.json") as { core: string; commerce: string };
  try {
    const wired = await chain.view({ id: pilot.core, spec: await chain.spec(wasm.core) }, "commerce");
    if (wired !== pilot.commerce) mismatches.push(`demo: the core is wired to commerce ${wired ?? "none"}, published ${pilot.commerce}`);
  } catch (e) {
    unread.push(`demo: wired commerce address (${(e as Error).message.split("\n")[0]})`);
  }
  let ok = 0;
  for (const { step, tx } of proofs) {
    let body: any;
    for (let attempt = 1; attempt <= 4 && !body; attempt++) {
      const response = await fetch(`https://horizon-testnet.stellar.org/transactions/${tx}`, { signal: AbortSignal.timeout(30_000) }).catch(() => undefined);
      if (response?.ok) body = await response.json().catch(() => undefined);
      else await new Promise((r) => setTimeout(r, attempt * 2_000));
    }
    if (!body) unread.push(`demo: "${step}" could not be read back`);
    else if (!body.successful) mismatches.push(`demo: "${step}" failed on chain`);
    else ok++;
  }
  console.log(`\nPilot demo (testnet.json): ${ok} of ${proofs.length} transactions found and successful.`);
}

const wanted = process.argv.slice(2).map((id) => getScenario(id).id);
const reports: Report[] = published.scenarios.filter((r: Report) => !wanted.length || wanted.includes(r.id));
if (published.wasm.core !== wasm.core || published.wasm.commerce !== wasm.commerce) {
  mismatches.push("scenarios.json was recorded with another contract code than wasm.json");
}
for (const id of wanted) if (!reports.some((r) => r.id === id)) mismatches.push(`${id}: not in scenarios.json`);
// A shortened or edited publication must not pass for a complete one.
if (!wanted.length) {
  for (const { id } of catalog) if (!reports.some((r) => r.id === id)) mismatches.push(`${id}: missing from scenarios.json`);
}
for (const r of reports) if (r.status !== "passed") mismatches.push(`${r.id}: published as ${r.status}`);

console.log(`OneStroke verification, Stellar testnet. Run published on ${published.date}.`);
console.log(`Contract code: core ${wasm.core}\n               commerce ${wasm.commerce}\n`);
const queue = [...reports];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let report = queue.shift(); report; report = queue.shift()) {
      try {
        await scenario(report);
      } catch (e) {
        unread.push(`${report.id}: ${(e as Error).message.split("\n")[0]}`);
        console.log(`???? ${report.id}`);
      }
    }
  }),
);
if (!wanted.length) await demo();

console.log(`
Scenarios re-checked:                 ${totals.scenarios}
Successful calls read back:           ${totals.succeeded}
Refusals read back on chain:          ${totals.refused}
Refusals without a transaction:       ${totals.offChain} (rejected at simulation: nothing to read)
Final states read from the contracts: ${totals.states}`);
if (unread.length && !totals.succeeded && !totals.states) {
  console.log("\nNothing could be read: the network is unreachable, or testnet was reset since this run was published.");
}
if (unread.length) console.log(`\nNot readable (${unread.length}):\n  ${unread.join("\n  ")}`);
if (mismatches.length) console.log(`\nMismatches (${mismatches.length}):\n  ${mismatches.join("\n  ")}`);
process.exitCode = mismatches.length ? 1 : unread.length ? 2 : 0;
console.log(`\nResult: ${mismatches.length ? "MISMATCH" : unread.length ? "INCOMPLETE" : "OK"} (exit code ${process.exitCode})`);
