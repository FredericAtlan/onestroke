// "Sign with Face ID": the visitor is the site manager, with a passkey and no wallet. Runs on the
// page itself because the browser only opens the passkey prompt for the window, not for a worker.
// Loaded on demand with its screen.
import "./network.ts";
import { useSyncExternalStore } from "react";
import { Contract, Keypair, Operation, TransactionBuilder, rpc, xdr } from "@stellar/stellar-sdk";
import { Chain, PASSPHRASE, type Deployed } from "../../../scripts/lib/chain.ts";
import { Session, amount, type SessionState } from "../../../scripts/lib/session.ts";
import { ARTISAN, OWNER, call, declare, id, terms } from "../../../scripts/lib/scenarios/steps.ts";
import type { Scenario } from "../../../scripts/lib/types.ts";
import { deployment } from "./recorded.ts";
import {
  ACCOUNT_WASM, VERIFIER, deployAccount, digestOf, hex, isFor, signEntry, unhex, type Passkey,
} from "./smartAccount.ts";
import { plain, txUrl } from "./text.ts";
import { alone } from "./tabs.ts";

export const PRICE = 1_000;
const BOND = 100;

export interface Faceid {
  phase: "start" | "creating" | "preparing" | "ready" | "signing" | "sending" | "done" | "revoking" | "revoked";
  /** A passkey of this page is remembered on this device. */
  saved?: boolean;
  message?: string;
  error?: string;
  /** The device prompt is open, and can be given up. */
  prompting?: boolean;
  account?: string;
  links: { label: string; url: string }[];
  builder?: number;
  owner?: number;
  held?: number;
}

export const supported = () => typeof window !== "undefined" && "PublicKeyCredential" in window && window.isSecureContext;

// Remembered on this device: the public half of the passkey and its account (nothing secret), and,
// for this tab only, the throwaway test account needed to finish a job left half-way.
const KEY = "onestroke.faceid.key";
const JOB = "onestroke.faceid.job";

interface Remembered {
  credentialId: string;
  publicKey: string;
  account?: string;
  links: Faceid["links"];
  done?: boolean;
  builder?: number;
  owner?: number;
  held?: number;
}

const stored = <T>(area: "localStorage" | "sessionStorage", name: string): T | undefined => {
  try {
    return JSON.parse(window[area].getItem(name) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
};
const store = (area: "localStorage" | "sessionStorage", name: string, value: unknown) => {
  try {
    if (value === undefined) window[area].removeItem(name);
    else window[area].setItem(name, JSON.stringify(value));
  } catch {
    // Private browsing: the key lasts as long as the page.
  }
};

const known = stored<Remembered>("localStorage", KEY);
let state: Faceid = known
  ? {
      phase: known.done ? "done" : "start", saved: true, account: known.account, links: known.links,
      builder: known.builder, owner: known.owner, held: known.held,
    }
  : { phase: "start", links: [] };
const listeners = new Set<() => void>();
const set = (patch: Partial<Faceid>) => {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
};
export const useFaceid = () =>
  useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state);

/** How long the device gets to answer: some browsers never do, and never say so. */
const PROMPT_MS = 60_000;
let asking: AbortController | undefined;

/** One device prompt, which ends for sure: answered, cancelled by the visitor or timed out. */
async function prompt<T>(ask: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = (asking = new AbortController());
  const { signal } = controller;
  const given = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  const timer = setTimeout(() => controller.abort(new DOMException("No answer", "TimeoutError")), PROMPT_MS);
  set({ prompting: true });
  try {
    // The race covers a browser that ignores the signal.
    return await Promise.race([ask(signal), given]);
  } finally {
    clearTimeout(timer);
    asking = undefined;
    set({ prompting: false });
  }
}

export const cancelPrompt = () => asking?.abort(new DOMException("Cancelled", "AbortError"));

/** Whether this device has Face ID, a fingerprint reader or the like. A phone or a key may still sign. */
export const hasSensor = async () => {
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
};

const contract = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

interface Prepared {
  key: Passkey;
  chain: Chain;
  payer: Keypair;
  session: Session;
  commerce: Deployed;
  /** The unsigned authorization of the approval, built before the click so the prompt opens at once. */
  operation?: { func: xdr.HostFunction; entry: xdr.SorobanAuthorizationEntry; expiration: number; digest: Uint8Array };
}
let prepared: Prepared | undefined;
let kept: Passkey | undefined = known ? { credentialId: unhex(known.credentialId), publicKey: unhex(known.publicKey) } : undefined;

function remember() {
  if (!kept) return;
  const { account, links, builder, owner, held, phase } = state;
  store("localStorage", KEY, {
    credentialId: hex(kept.credentialId), publicKey: hex(kept.publicKey),
    account, links, builder, owner, held, done: phase === "done",
  } satisfies Remembered);
}

const fail = (phase: Faceid["phase"], error: unknown) => {
  const e = error as Error;
  const message = e?.name === "AbortError" ? "Cancelled. Nothing was signed."
    : e?.name === "TimeoutError" ? "Your device did not answer within a minute. Nothing was signed."
    : e?.name === "NotAllowedError" ? "The Face ID / Touch ID request was cancelled or timed out. Nothing was signed."
    : e?.name === "NotSupportedError" || e?.name === "SecurityError" ? "This device cannot create or use a passkey here. Nothing was signed."
    : /fetch failed|Friendbot|not answering/i.test(e?.message ?? "") ? "The test network is not answering. Try again in a minute."
    : /Error\(Auth/.test(e?.message ?? "") ? "The contract refused this signature. Nothing was paid."
    : /simulation failed|HostError/.test(e?.message ?? "") ? "The contract refused this action. Nothing moved."
    : (e?.message ?? String(error)).split("\n")[0]!.slice(0, 220);
  set({ phase, message: undefined, error: message });
};

const JOB_STORY: Scenario = {
  id: "FACEID", group: "F", commerce: true, title: "Approve with Face ID", explanation: "", expected: "",
  roles: [OWNER, ARTISAN], balances: {}, steps: [],
};

const said = (label: string) => plain(label.replace("Order: artisan", "The builder"));

/** Creates the passkey (one prompt) unless one is remembered, then the worksite on testnet. */
async function makeKey() {
  if (state.phase !== "start" && state.phase !== "done" && state.phase !== "revoked") return;
  set({ phase: "creating", error: undefined, links: [] });
  try {
    if (!kept) {
      const credential = (await prompt((signal) => navigator.credentials.create({
        signal,
        publicKey: {
          rp: { name: "OneStroke (testnet)" },
          user: { id: random(16), name: "OneStroke site manager", displayName: "OneStroke site manager (test)" },
          challenge: random(32),
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
          timeout: PROMPT_MS,
        },
      }))) as PublicKeyCredential;
      const spki = new Uint8Array((credential.response as AuthenticatorAttestationResponse).getPublicKey()!);
      kept = { credentialId: new Uint8Array(credential.rawId), publicKey: spki.slice(-65) };
      set({ saved: true, account: undefined });
      remember();
    }
    await setUp(kept);
  } catch (error) {
    fail("start", error);
  }
}

async function setUp(key: Passkey) {
  set({ phase: "preparing", message: "Creating your smart account", builder: undefined, owner: undefined, held: undefined });
  const chain = new Chain();
  const payer = Keypair.random();
  await chain.fund(payer.publicKey());
  // The account code and the verifier were uploaded by others: keep them alive if they are close to expiry.
  if (await chain.codeNeedsRent([ACCOUNT_WASM])) await chain.keepCode(payer, [ACCOUNT_WASM]);
  // One key, one account: a second job reuses the account already on the chain.
  let account = state.account;
  if (!account) {
    const made = await chain.deployed(payer, deployAccount(payer, key));
    account = made.id;
    set({ account, links: [{ label: "Your smart account was created", url: txUrl(made.tx) }] });
    remember();
  }

  // The same engine as the stories; only the site manager is the visitor's account.
  const scenario: Scenario = {
    ...JOB_STORY,
    steps: [
      call(ARTISAN.key, "propose_order", (r) => {
        const t = { ...terms(r, { noForeman: true, deliver: 1_800, block: 1_800 }), foreman: account };
        r.saved.a = { terms: t };
        return { terms: t };
      }, "The builder proposes the work", { save: "a" }),
      call(OWNER.key, "sign_order", async (r) => ({ id: id(r, "a"), terms_hash: await r.read("commerce", "terms_hash", { terms: r.saved.a.terms }) }), "The owner sets the money aside"),
      declare("a"),
    ],
  };
  const session = new Session(scenario, deployment, { chain, stepByStep: false });
  await session.setup((message) => set({ message }));
  for (const step of scenario.steps) {
    set({ message: said(step.label!) });
    for (const r of await session.next()) if (r.url) state = { ...state, links: [...state.links, { label: said(step.label!), url: r.url }] };
  }
  const commerce = { id: session.contracts.commerce!, spec: await chain.spec(deployment.wasm.commerce) };
  prepared = { key, chain, payer, session, commerce };
  await prepareApproval(prepared);
  await refresh(prepared);
  set({ phase: "ready", message: undefined });
  remember();
  store("sessionStorage", JOB, { payer: payer.secret(), session: session.serialize(), commerce: commerce.id });
}

/** Simulates a call and computes what the passkey has to sign for it. */
async function authorise(chain: Chain, payer: Keypair, operation: xdr.Operation, account: string) {
  // Two minutes on the clock of the chain: the clock of this device may be wrong.
  await chain.sync();
  const tx = new TransactionBuilder(await chain.server.getAccount(payer.publicKey()), {
    fee: "10000", networkPassphrase: PASSPHRASE, timebounds: { minTime: 0, maxTime: chain.now() + 120 },
  }).addOperation(operation).build();
  const sim = await chain.server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error("The contract refuses this now: start again.");
  const entry = sim.result?.auth.find((a) => isFor(a, account));
  if (!entry) throw new Error("The contract did not ask for your signature.");
  const expiration = (await chain.server.getLatestLedger()).sequence + 360;
  return { func: (tx.operations[0] as any).func as xdr.HostFunction, entry, expiration, digest: digestOf(entry, account, expiration, PASSPHRASE) };
}

async function prepareApproval(p: Prepared) {
  const operation = new Contract(p.commerce.id).call(
    "validate", ...p.commerce.spec.funcArgsToScVals("validate", { id: p.session.saved.a.id, amount: amount(PRICE) }),
  );
  p.operation = await authorise(p.chain, p.payer, operation, state.account!);
}

/** One Face ID prompt: it signs these 32 bytes and nothing else. */
async function askDevice(key: Passkey, digest: Uint8Array) {
  const credential = (await prompt((signal) => navigator.credentials.get({
    signal,
    publicKey: {
      challenge: digest as BufferSource,
      allowCredentials: [{ type: "public-key", id: key.credentialId as BufferSource }],
      userVerification: "required",
      timeout: PROMPT_MS,
    },
  }))) as PublicKeyCredential;
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    authenticatorData: new Uint8Array(response.authenticatorData),
    clientData: new Uint8Array(response.clientDataJSON),
    signature: new Uint8Array(response.signature),
  };
}

async function refresh(p: Prepared) {
  const money = await p.session.money();
  const total = (who: "artisan" | "owner") => (money.balances[who] ?? 0) + (money.wallets[who] ?? 0);
  set({ builder: total("artisan"), owner: total("owner"), held: money.locked });
}

/** After a reload or a way back: the job left half-way in this tab is taken up again. */
export async function resume() {
  const job = stored<{ payer: string; session: SessionState; commerce: string }>("sessionStorage", JOB);
  if (!job || !kept || prepared || state.phase !== "start" || !state.account) return;
  set({ phase: "preparing", message: "Finding your job on the chain" });
  try {
    const chain = new Chain();
    const session = new Session(JOB_STORY, deployment, { chain, state: job.session, stepByStep: false });
    await session.setup();
    const commerce = { id: job.commerce, spec: await chain.spec(deployment.wasm.commerce) };
    prepared = { key: kept, chain, payer: Keypair.fromSecret(job.payer), session, commerce };
    await prepareApproval(prepared);
    await refresh(prepared);
    set({ phase: "ready", message: undefined });
  } catch (error) {
    console.warn("The job left in this tab cannot be resumed:", error);
    prepared = undefined;
    store("sessionStorage", JOB, undefined);
    set({ phase: "start", message: undefined, builder: undefined, owner: undefined, held: undefined });
  }
}

const BUSY = "This key is working in another tab. Nothing was signed here.";

let working = false;

/** One tab at a time signs or sends with this key. */
async function onlyHere(task: () => Promise<void>) {
  // A double click: this page is at it already.
  if (working) return;
  working = true;
  try {
    if (!(await alone("faceid", task))) set({ error: BUSY });
  } finally {
    working = false;
  }
}

export const createKey = () => onlyHere(makeKey);
export const approve = () => onlyHere(sign);
export const revoke = () => onlyHere(remove);

/** One Face ID prompt: it signs this approval and nothing else. */
async function sign() {
  const p = prepared;
  if (!p?.operation || state.phase !== "ready") return;
  const { func, entry, expiration, digest } = p.operation;
  set({ phase: "signing", error: undefined });
  try {
    const signed = signEntry(entry, expiration, p.key, await askDevice(p.key, digest));
    set({ phase: "sending" });
    const done = await p.chain.send(p.payer, () => Operation.invokeHostFunction({ func, auth: [signed] }));
    set({ links: [...state.links, { label: "Your Face ID approval paid the builder", url: txUrl(done.tx) }] });
    await refresh(p).catch(() => {});
    set({ phase: "done" });
    remember();
    store("sessionStorage", JOB, undefined);
  } catch (error) {
    // A new authorization: an expired or half-used one is never sent again.
    await prepareApproval(p).catch(() => {});
    fail("ready", error);
  }
}

/** Another job, same key and same account. */
export function startOver() {
  prepared = undefined;
  store("sessionStorage", JOB, undefined);
  set({ phase: "start", message: undefined, error: undefined, links: [], builder: undefined, owner: undefined, held: undefined });
  remember();
}

/** For a key that no longer exists on the device: only this page forgets it, then a new one can be made. */
export function forgetHere() {
  if (state.phase !== "start" && state.phase !== "ready" && state.phase !== "done") return;
  forget();
  set({
    phase: "start", saved: false, account: undefined, error: undefined, links: [],
    builder: undefined, owner: undefined, held: undefined,
  });
}

function forget() {
  const credentialId = kept?.credentialId;
  kept = undefined;
  prepared = undefined;
  store("localStorage", KEY, undefined);
  store("sessionStorage", JOB, undefined);
  // Browsers that can are told to drop the passkey from the password manager.
  const signal = (PublicKeyCredential as unknown as { signalUnknownCredential?: (o: object) => Promise<void> }).signalUnknownCredential;
  if (credentialId && signal) {
    const base64url = btoa(String.fromCharCode(...credentialId)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    void signal.call(PublicKeyCredential, { rpId: location.hostname, credentialId: base64url }).catch(() => {});
  }
}

/** Removes the key from the account on the chain (the key signs its own removal), then forgets it here. */
async function remove() {
  if (state.phase !== "start" && state.phase !== "ready" && state.phase !== "done") return;
  const before = state.phase;
  const account = state.account;
  set({ phase: "revoking", error: undefined });
  try {
    if (!account) {
      forget();
      set({ phase: "revoked", saved: false, links: [] });
      return;
    }
    const chain = new Chain();
    const payer = Keypair.random();
    await chain.fund(payer.publicKey());
    const spec = await chain.spec(ACCOUNT_WASM);
    const operation = new Contract(account).call("remove_context_rule", ...spec.funcArgsToScVals("remove_context_rule", { context_rule_id: 0 }));
    const signature = await authorise(chain, payer, operation, account);
    const credential = await askDevice(kept!, signature.digest);
    const done = await chain.send(payer, () => Operation.invokeHostFunction({
      func: signature.func, auth: [signEntry(signature.entry, signature.expiration, kept!, credential)],
    }));
    forget();
    set({
      phase: "revoked", saved: false, account: undefined, builder: undefined, owner: undefined, held: undefined,
      links: [{ label: "Your key was removed from the account", url: txUrl(done.tx) }],
    });
  } catch (error) {
    fail(before, error);
  }
}

export const facts = { verifier: VERIFIER, contract, bond: BOND };
