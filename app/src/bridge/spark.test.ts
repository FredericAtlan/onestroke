import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

// The scene reads JSON files, which Node only loads through the bundler: the files are checked here.
const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

test("the measured fees belong to the recorded transactions", () => {
  const fees = read("./fees.json");
  const recording = read("../../../deployments/scenarios.json");
  for (const id of ["L1", "B3", "B4", "D1"]) {
    const txs = recording.scenarios.find((s: { id: string }) => s.id === id).results.flatMap((r: { tx?: string }) => (r.tx ? [r.tx] : []));
    assert.deepEqual(fees.runs[id].transactions, txs, `run node tools/measure-fees.mjs again (${id})`);
  }
  assert.equal(fees.demo.count, read("../../../deployments/testnet.json").proofs.length);
});
