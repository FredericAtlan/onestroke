// State of the "Deposit from another chain" screen. The run is written to this device before and
// after every send, so that a page closed between the burn and the mint picks up where it was.
import "./network.ts";
import { useSyncExternalStore } from "react";
import { Chain, txUrl } from "../../../scripts/lib/chain.ts";
import {
  CHAINS, Refused, TOKEN_MESSENGER, allowance, authorised, unauthorized, approveData, burnData, findWallets, maxFee, mined, pocket, send, show6, usdc6,
  type Pocket, type SourceChain, type WalletChoice,
} from "./depositEvm.ts";
import { build, guests, newRun, prepare, receive, seedFrom, settle, signInText, type Context, type Run, type StepKey } from "./depositFlow.ts";
import { deployment } from "./recorded.ts";
import { alone } from "./tabs.ts";

export const MIN = 100_000n; // 0.1 USDC
export const MAX = 100_000_000n; // 100 USDC
/** Kept aside on Arc, where gas is paid in USDC. */
export const ARC_GAS = 100_000n;

export interface DepositState {
  wallets?: WalletChoice[];
  wallet?: string;
  address?: string;
  chain: SourceChain["key"];
  amount: string;
  pocket?: Pocket;
  run?: Run;
  owner?: string;
  /** What is happening now; nothing when idle. */
  busy?: StepKey | "connecting";
  error?: string;
  /** A deposit is remembered on this device for this address. */
  remembered?: string;
}

interface Saved { last?: string; accounts: Record<string, { seed: string; run?: Run }> }
const KEY = "onestroke.deposit.v1";

function read(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return saved?.accounts ? saved : { accounts: {} };
  } catch {
    return { accounts: {} };
  }
}

let memory = read();
/** Another tab may have written since: what it saved wins, so that no deposit of its is erased. */
function reread() {
  const kept = read();
  memory = { last: kept.last ?? memory.last, accounts: { ...memory.accounts, ...kept.accounts } };
}
/** True while a task of this tab holds the lock: it works on the run in memory, which stays in place. */
let working = false;
const rereadIfIdle = () => {
  if (!working) reread();
};
/** False if the browser refuses to write: no burn is then allowed. */
function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
    return true;
  } catch {
    return false;
  }
}

const last = () => (memory.last ? memory.accounts[memory.last] : undefined);
let state: DepositState = {
  chain: last()?.run?.chain ?? "arc", amount: "5",
  remembered: last()?.run?.burnTx && !last()?.run?.done.withdraw ? memory.last : undefined,
};
const listeners = new Set<() => void>();
function set(patch: Partial<DepositState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const useDeposit = () =>
  useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => state);

let choice: WalletChoice | undefined;
let engine: Chain | undefined;

const account = () => memory.accounts[state.address!.toLowerCase()]!;
const persist = () => {
  write();
  // A new object so that the screen sees the change.
  set({ run: account().run && { ...account().run! } });
};

function context(run: Run): Context {
  engine ??= new Chain();
  return {
    chain: engine, wasm: deployment.wasm, source: CHAINS[run.chain], seed: account().seed, run, save: persist,
    onStep: (busy) => set({ busy }),
  };
}

const explain = (e: any) =>
  unauthorized(e) ? "Your wallet has not authorised this page for this account. In the wallet, open the connected sites, connect the account to this page, then try again."
    : e?.code === 4001 || /user rejected|denied/i.test(e?.message ?? "") ? "You declined in your wallet. Nothing was sent."
    : String(e?.data?.message ?? e?.shortMessage ?? e?.message ?? e).slice(0, 400);

/** One action at a time, in one tab at a time. */
async function act(first: DepositState["busy"], task: () => Promise<void>) {
  if (state.busy) return;
  set({ busy: first, error: undefined });
  try {
    const locked = async () => {
      reread();
      const run = state.address ? account().run : undefined;
      if (state.address) set({ run: run && { ...run } });
      working = true;
      try {
        await task();
      } finally {
        working = false;
      }
    };
    if (!(await alone("deposit", locked))) set({ error: "This deposit is working in another tab." });
  } catch (e) {
    set({ error: explain(e) });
  } finally {
    set({ busy: undefined });
  }
}

async function refresh() {
  if (!state.address) return;
  const { address, chain } = state;
  const found = await pocket(CHAINS[chain], address).catch(() => undefined);
  if (state.address === address && state.chain === chain) set({ pocket: found });
}
export { refresh as refreshPocket };

function open(address: string, found: WalletChoice) {
  choice = found;
  rereadIfIdle();
  memory.last = address.toLowerCase();
  write();
  const mine = memory.accounts[memory.last]!;
  set({ address, wallet: found.name, remembered: undefined, run: mine.run && { ...mine.run }, chain: mine.run?.chain ?? state.chain, owner: guests(mine.seed).owner.publicKey(), pocket: undefined });
  void refresh();
}

/** Looks for wallets, and takes back a connection the visitor had already granted, with no popup. */
export async function look() {
  const wallets = await findWallets();
  set({ wallets });
  if (state.address || !memory.last) return;
  for (const found of wallets) {
    const accounts: string[] = await found.provider.request({ method: "eth_accounts" }).catch(() => []);
    if (accounts[0]?.toLowerCase() === memory.last) {
      open(accounts[0]!, found);
      watch(found);
      void resume();
      return;
    }
  }
}

function watch(found: WalletChoice) {
  found.provider.on?.("accountsChanged", (accounts: string[]) => {
    if (choice === found && accounts[0]?.toLowerCase() !== state.address?.toLowerCase()) {
      set({ address: undefined, wallet: undefined, run: undefined, owner: undefined, pocket: undefined, error: "Your wallet switched account: connect again." });
    }
  });
}

export async function connect(found: WalletChoice) {
  await act("connecting", async () => {
    const [address]: string[] = await found.provider.request({ method: "eth_requestAccounts" });
    if (!address) throw new Error("the wallet gave no account");
    const key = address.toLowerCase();
    let seed: string | undefined;
    if (!memory.accounts[key]) {
      const hex = "0x" + Array.from(new TextEncoder().encode(signInText(address)), (b) => b.toString(16).padStart(2, "0")).join("");
      const signature: string = await authorised(found.provider, address, () => found.provider.request({ method: "personal_sign", params: [hex, address] }));
      seed = seedFrom(signature);
    }
    // The signature takes as long as the visitor likes: read again before writing.
    reread();
    if (seed) memory.accounts[key] ??= { seed };
    open(address, found);
    watch(found);
  });
  await resume();
}

export function setChain(chain: SourceChain["key"]) {
  if (state.busy) return;
  set({ chain, pocket: undefined, error: undefined });
  void refresh();
}
export const setAmount = (amount: string) => set({ amount, error: undefined });

/** Burn on the source chain, then everything that follows on Stellar up to the foreman. */
export async function start() {
  await act("account", async () => {
    const source = CHAINS[state.chain];
    const from = state.address!;
    const amount = usdc6(state.amount);
    if (amount === undefined || amount < MIN || amount > MAX) throw new Error("choose between 0.1 and 100 USDC");
    const held = await pocket(source, from);
    const needed = amount + (source.key === "arc" ? ARC_GAS : 0n);
    if (held.usdc < needed) throw new Error(`your wallet holds ${show6(held.usdc)} USDC on ${source.name}: ${show6(needed)} are needed`);
    if (held.gas === 0n) throw new Error(`your wallet needs some ${source.native.symbol} on ${source.name} to pay the gas`);
    if (account().run?.burnTx && !account().run?.done.withdraw) throw new Error("finish the deposit in progress first");

    const run = newRun(source.key, amount);
    account().run = run;
    if (!write()) throw new Error("this browser refuses to remember the deposit (private window?): nothing was sent");
    persist();
    const c = context(run);
    await prepare(c);

    set({ busy: "burn" });
    const fee = await maxFee(source, amount);
    if ((await allowance(source, from)) < amount) {
      await mined(source, await send(choice!.provider, source, from, source.usdc, approveData(TOKEN_MESSENGER, amount)));
    }
    run.asked = true;
    persist();
    try {
      run.burnTx = await send(choice!.provider, source, from, TOKEN_MESSENGER, burnData(source, amount, guests(c.seed).owner.publicKey(), fee));
    } catch (e: any) {
      if (e?.code === 4001) run.asked = false;
      persist();
      throw e;
    }
    persist();
    await follow(c);
  });
  void refresh();
}

async function follow(c: Context) {
  const { run, source } = c;
  if (!run.done.mint) {
    const hash = run.burnTx!;
    await mined(source, hash, 120, () => run.burnTx !== hash).catch((e) => {
      if (!(e instanceof Refused)) return; // Slow or unreachable: Circle's answer will tell.
      run.burnTx = undefined;
      run.asked = false;
      persist();
      throw e;
    });
    if (!run.burnTx) return;
    await prepare(c);
    if (!(await receive(c))) return;
  }
  await (run.approved ? settle(c) : build(c));
}

/** Carries on with whatever is on record. Needs no signature from the wallet. */
export async function resume() {
  rereadIfIdle();
  const known = state.address ? account().run : undefined;
  if (!known?.burnTx || known.done.withdraw) return;
  await act(known.done.mint ? "core" : "attest", async () => {
    const run = account().run;
    if (run?.burnTx && !run.done.withdraw) await follow(context(run));
  });
  void refresh();
}

export async function approveWork() {
  await act("validate", async () => {
    const run = account().run!;
    run.approved = true;
    persist();
    await settle(context(run));
  });
}

/** For a burn whose hash the page never received (closed wallet popup, sped-up transaction). */
export function resumeFrom(hash: string) {
  const found = /0x[0-9a-fA-F]{64}/.exec(hash)?.[0];
  if (!found) return set({ error: "That is not a transaction hash (0x followed by 64 characters)." });
  rereadIfIdle();
  const mine = account();
  if (mine.run?.done.mint && !mine.run.done.withdraw) return set({ error: "Finish the deposit in progress first." });
  if (!mine.run || mine.run.done.withdraw) mine.run = newRun(state.chain, 0n);
  // Mutated in place: a wait already going on picks the new hash up.
  mine.run.burnTx = found;
  mine.run.chain = state.chain;
  set({ error: undefined });
  persist();
  void resume();
}

/** Drops a hash Circle never attested, typed or recorded by mistake. A wait going on stops by itself. */
export function forgetHash() {
  rereadIfIdle();
  const run = account().run;
  if (!run?.burnTx || run.done.attest) return;
  run.burnTx = undefined;
  run.asked = false;
  set({ error: undefined });
  persist();
}

export function startOver() {
  if (state.busy) return;
  rereadIfIdle();
  const mine = account();
  if (mine.run?.burnTx && !mine.run.done.withdraw && !/already (been )?used/.test(state.error ?? "")) return;
  mine.run = undefined;
  set({ error: undefined });
  persist();
  void refresh();
}

export const links = {
  stellar: txUrl,
  contract: (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`,
  account: (id: string) => `https://stellar.expert/explorer/testnet/account/${id}`,
  source: (chain: SourceChain["key"], tx: string) => `${CHAINS[chain].explorer}/tx/${tx}`,
};
