// Contract hashes, for Node scripts only (reads the build folder).
import { Keypair, Operation, hash } from "@stellar/stellar-sdk";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Chain, NetworkError } from "../lib/chain.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Hashes of the compiled contracts; installs on the network those that are not there. */
export async function wasmHashes() {
  const known = join(ROOT, "deployments", "wasm.json");
  const chain = new Chain();
  const hashes: Record<string, string> = existsSync(known) ? JSON.parse(readFileSync(known, "utf8")) : {};
  let uploader: Keypair | undefined;
  for (const name of ["core", "commerce"]) {
    const file = join(ROOT, "target", "wasm32v1-none", "release", `settlement_${name}.wasm`);
    const code = existsSync(file) ? readFileSync(file) : undefined;
    if (code) hashes[name] = Buffer.from(hash(code)).toString("hex");
    else if (!hashes[name]) throw new Error("run `stellar contract build` first");
    try {
      await chain.spec(hashes[name]!);
      await chain.codeLife(hashes[name]!);
    } catch (e) {
      // An outage says nothing about the contract.
      if (e instanceof NetworkError) throw e;
      if (!code) throw new Error(`the ${name} contract is no longer on testnet: run \`stellar contract build\``);
      if (!uploader) await chain.fund((uploader = Keypair.random()).publicKey());
      console.log(`Uploading the ${name} contract…`);
      await chain.send(uploader, () => Operation.uploadContractWasm({ wasm: code }));
    }
  }
  return { core: hashes.core!, commerce: hashes.commerce! };
}
