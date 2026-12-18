// Node launcher of the scripts/lib engine: plays the scenarios on testnet (test money).
// Usage: node --experimental-strip-types scripts/scenarios.ts [F1 D3 D9bis …]   (none: all)
//   --state <file>     keeps the state; restarting with the same file resumes (test secrets)
//   --publish          a selection also writes into deployments/
// Requires `npm install --prefix scripts`, and `stellar contract build` if the code has changed.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EXPLORER, createReplay, getScenario, scenarios, type Report } from "./lib/index.ts";
import { wasmHashes } from "./lib-node/wasm.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
function markdown(results: Report[], wasm: Record<string, string>) {
  const link = (tx: string) => `[${tx.slice(0, 12)}…](${EXPLORER}/tx/${tx})`;
  const passed = results.filter((r) => r.status === "passed").length;
  return [
    "# Scenarios played on Stellar testnet", "",
    "Test accounts and test money only. Replay with `node --experimental-strip-types scripts/scenarios.ts`.",
    "Each scenario runs in its own private circle. Balances are what each party holds in the core contract at the end; test delays are minutes.", "",
    `**${passed} of ${results.length} scenarios passed**, ${new Date().toISOString().slice(0, 10)}.`, "",
    `Contract code (wasm hash): core \`${wasm.core}\`, commerce \`${wasm.commerce}\`.`, "",
    "A call refused at simulation leaves no transaction. A call missing a required signature is sent anyway: it is recorded as a failed transaction.", "",
    ...results.flatMap((r) => [
      `## ${r.id.replace(/^D9B$/, "D9 bis")} — ${r.title}`, "",
      r.explanation, "",
      `- Expected: ${r.expected}`,
      `- Obtained: ${r.obtained.replace(/\n/g, " ")}`,
      `- Result: ${r.status}`,
      `- Circle: ${Object.entries(r.contracts).map(([k, v]) => `[${k}](${EXPLORER}/contract/${v})`).join(", ")}`, "",
      "| Step | Transaction | Balances after | Locked |", "|---|---|---|---|",
      ...r.results
        .filter((s) => s.kind !== "checked")
        .map((s) => {
          const label = s.refusal ? `Refused: ${s.label} — ${s.refusal.message}` : s.label;
          const held = Object.entries(s.balances).map(([role, v]) => `${role} ${v}`).join(", ");
          return `| ${label} | ${s.tx ? link(s.tx) : "none"} | ${held} | ${s.locked} |`;
        }),
      "",
    ]),
  ].join("\n");
}

const args = process.argv.slice(2);
const stateAt = args.indexOf("--state");
const stateFile = stateAt >= 0 ? args.splice(stateAt, 2)[1] : undefined;
const publish = args.includes("--publish");
const wanted = args.filter((x) => !x.startsWith("--")).map((x) => getScenario(x).id);
const ids = wanted.length ? scenarios.filter((s) => wanted.includes(s.id)).map((s) => s.id) : undefined;

const wasm = await wasmHashes();
const replay = createReplay({ wasm }, {
  ids,
  state: stateFile && existsSync(stateFile) ? readFileSync(stateFile, "utf8") : undefined,
  // Written aside then renamed: a run stopped while writing keeps the previous state whole.
  onState: stateFile
    ? (state) => {
        writeFileSync(`${stateFile}.tmp`, state, { mode: 0o600 });
        renameSync(`${stateFile}.tmp`, stateFile);
      }
    : undefined,
  onEvent: (e) => {
    if (e.type === "step") console.log(`  [${e.id}] ${e.result.kind === "refused" ? "refused: " : ""}${e.result.label}`);
    if (e.type === "scenario-end") {
      console.log(e.report.status === "passed" ? `PASS ${e.id}` : `FAIL ${e.id}: ${e.report.obtained.slice(0, 900)}`);
    }
  },
});
console.log(`Playing ${replay.ids.length} scenarios…`);
const summary = await replay.run();
const results = summary.reports;

// A partial run does not replace the full proofs, unless --publish.
const folder = join(ROOT, wanted.length && !publish ? "target" : "deployments");
const { seconds, transactions, friendbotCalls } = summary;
mkdirSync(folder, { recursive: true });
mkdirSync(join(ROOT, "deployments"), { recursive: true });
writeFileSync(join(ROOT, "deployments", "wasm.json"), JSON.stringify(wasm, null, 2) + "\n");
writeFileSync(join(folder, "scenarios.json"), JSON.stringify({ network: "testnet", date: new Date().toISOString(), wasm, seconds, transactions, friendbotCalls, scenarios: results }, null, 2) + "\n");
writeFileSync(join(folder, "SCENARIOS.md"), markdown(results, wasm) + "\n");

console.log(`\n${summary.passed}/${summary.total} passed in ${seconds} s, ${transactions} transactions, ${friendbotCalls} Friendbot call(s). Report: ${join(folder, "SCENARIOS.md")}`);
if (summary.passed !== summary.total) {
  console.log(`Failed: ${results.filter((r) => r.status !== "passed").map((r) => r.id).join(" ")}`);
  process.exitCode = 1;
}
