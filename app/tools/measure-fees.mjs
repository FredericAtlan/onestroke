// Reads on Horizon the fee actually charged for recorded testnet transactions, and writes it to
// src/bridge/fees.json. Run again after a new recording: node tools/measure-fees.mjs
import { readFileSync, writeFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`../../deployments/${name}`, import.meta.url)));
const demo = read("testnet.json").proofs.map((p) => p.tx);
const recording = read("scenarios.json");
const runs = Object.fromEntries(
  ["L1", "B3", "B4", "D1"].map((id) => [id, recording.scenarios.find((s) => s.id === id).results.filter((r) => r.tx).map((r) => r.tx)]),
);

async function fee(tx) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`https://horizon-testnet.stellar.org/transactions/${tx}`);
    if (response.ok) return Number((await response.json()).fee_charged);
    if (attempt > 4) throw new Error(`${tx}: ${response.status}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

const measured = {};
for (const tx of new Set([...demo, ...Object.values(runs).flat()])) measured[tx] = await fee(tx);

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};
const of = (hashes) => ({ transactions: hashes, stroops: hashes.reduce((t, tx) => t + measured[tx], 0) });

const out = {
  demo: { count: demo.length, medianStroops: median(demo.map((tx) => measured[tx])), last: demo.at(-1) },
  runs: Object.fromEntries(Object.entries(runs).map(([id, hashes]) => [id, of(hashes)])),
};
writeFileSync(new URL("../src/bridge/fees.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(out.demo, Object.fromEntries(Object.entries(out.runs).map(([id, r]) => [id, `${r.transactions.length} tx, ${r.stroops / 1e7} XLM`])));
