// Upkeep and bootstrap: installs both contracts if they have disappeared (testnet reset)
// and pays the rent of their code in advance. A throwaway account funded by Friendbot pays; nothing
// needs to be kept. Run after a reset, then whenever wanted: with no rent due, it only
// reads. Usage: node --experimental-strip-types scripts/keep-alive.ts
import { Keypair } from "@stellar/stellar-sdk";
import { readFileSync } from "node:fs";
import { Chain } from "./lib/chain.ts";
import { wasmHashes } from "./lib-node/wasm.ts";

const chain = new Chain();
const installed = await wasmHashes();
const published = JSON.parse(readFileSync(new URL("../deployments/wasm.json", import.meta.url), "utf8"));
for (const [name, hash] of Object.entries(installed)) {
  if (published[name] !== hash) {
    console.log(`Warning: the local ${name} build differs from deployments/wasm.json, which the application reads. Replay with scripts/scenarios.ts to publish it.`);
  }
}
const hashes = Object.values(installed);
const days = (ledgers: number) => Math.floor(ledgers / 17_280);
if (await chain.codeNeedsRent(hashes)) {
  const payer = Keypair.random();
  await chain.fund(payer.publicKey());
  const spent = await chain.keepCode(payer, hashes);
  console.log(`Rent paid: at most ${spent.toFixed(1)} test XLM.`);
} else console.log("No rent is due.");
for (const hash of hashes) console.log(`${hash.slice(0, 12)}…  ${days(await chain.codeLife(hash))} days left`);
