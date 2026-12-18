// Command-line bot: watches a commerce contract and calls `execute` on whatever is
// due. Its account, drawn at random and funded by Friendbot, only serves to pay the fees.
// Usage: node --experimental-strip-types scripts/keeper.ts --commerce C… [--ids 1,2] [--every 30] [--once]
import { Keypair, scValToNative } from "@stellar/stellar-sdk";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Chain, sleep } from "./lib/chain.ts";
import { keep } from "./lib/keeper.ts";

const option = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const commerce = option("commerce");
if (!commerce) throw new Error("--commerce <contract id> is required");
const wasm = JSON.parse(readFileSync(join(fileURLToPath(new URL(".", import.meta.url)), "..", "deployments", "wasm.json"), "utf8"));
const chain = new Chain();
const target = { id: commerce, spec: await chain.spec(wasm.commerce) };
if (!(await chain.contractExists(commerce))) throw new Error("this contract is not on testnet (testnet reset since it was deployed?)");
const bot = Keypair.random();
await chain.fund(bot.publicKey());

/**
 * Numbers seen in the contract events over roughly the last day. They are drawn
 * from hashes: they cannot be guessed. Beyond that, pass them with --ids.
 */
async function recentIds() {
  const filters = [{ type: "contract" as const, contractIds: [commerce!] }];
  const { sequence } = await chain.server.getLatestLedger();
  // Right after a reset, the server holds less than a day of ledgers.
  const { oldestLedger } = await chain.server.getHealth();
  const ids = new Set<string>();
  let page = await chain.server.getEvents({ startLedger: Math.max(sequence - 17_000, oldestLedger + 1), filters, limit: 1000 });
  for (;;) {
    for (const event of page.events) {
      const id = event.topic[1] && scValToNative(event.topic[1]);
      if (typeof id === "bigint") ids.add(String(id));
    }
    // The server walks the chain in slices: we go on as long as the cursor moves.
    const cursor = page.cursor;
    if (!cursor || BigInt(cursor.split("-")[0]!) >> 32n >= BigInt(sequence)) break;
    page = await chain.server.getEvents({ cursor, filters, limit: 1000 });
    if (page.cursor === cursor && !page.events.length) break;
  }
  return [...ids];
}

const once = process.argv.includes("--once");
const every = Number(option("every") ?? 30);
if (!(every > 0)) throw new Error("--every expects a number of seconds");
const report = (what: string, e: unknown) => {
  console.error(`${new Date().toISOString()} ${what}: ${(e as Error).message.split("\n")[0]}`);
  if (once) process.exitCode = 1;
};
for (;;) {
  try {
    const ids = option("ids")?.split(",") ?? (await recentIds());
    for (const d of await keep(chain, bot, target, ids, undefined, (id, e) => report(`order ${id}`, e))) {
      console.log(`${new Date().toISOString()} execute(${d.id}) ${d.reason} ${d.tx}`);
    }
  } catch (e) {
    // An outage does not stop the bot: the next pass tries again.
    report("pass failed", e);
  }
  if (once) break;
  await sleep(every);
}
