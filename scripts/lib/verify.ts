// Reads back on the chain every transaction of a run. What cannot be read back is called
// "unverifiable", never "successful".
//
// A report does not certify itself: the code installed behind each of its contracts is
// compared with that of the current deployment (deployments/wasm.json), and each call with the step of
// the same name in the story.
import { Address, TransactionBuilder, hash, rpc } from "@stellar/stellar-sdk";
import current from "../../deployments/wasm.json" with { type: "json" };
import { scenarios } from "./catalog.ts";
import { PASSPHRASE, RPC_URL, authFailure } from "./chain.ts";
import type { Report, StepResult } from "./session.ts";
import type { Step } from "./types.ts";

const HORIZON_URL = "https://horizon-testnet.stellar.org";
const TIMEOUT_MS = 30_000;

export interface Verification {
  /** Rank in `report.results`. */
  position: number;
  tx?: string;
  verdict: "verified" | "mismatch" | "unverifiable";
  detail: string;
}

type Verdict = Pick<Verification, "verdict" | "detail">;

/** The RPC only keeps a few days; Horizon takes over. */
async function fetchTransaction(server: rpc.Server, tx: string) {
  try {
    const found = (await within(server.getTransaction(tx))) as any;
    if (found.status !== "NOT_FOUND") {
      return {
        successful: found.status === "SUCCESS",
        envelope: found.envelopeXdr.toXDR("base64") as string,
        authError: authFailure(found.diagnosticEventsXdr),
      };
    }
  } catch {
    // Horizon below.
  }
  const response = await fetch(`${HORIZON_URL}/transactions/${tx}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) return;
  const body: any = await response.json();
  return { successful: body.successful as boolean, envelope: body.envelope_xdr as string, authError: undefined };
}

/** Why this contract is not that of the current deployment; nothing if it is. */
async function stale(server: rpc.Server, contract: string, expected: string): Promise<Verdict | undefined> {
  let code;
  try {
    code = await within(server.getContractWasmByContractId(contract));
  } catch {
    return { verdict: "unverifiable", detail: "the contract can no longer be read on testnet" };
  }
  const found = Array.from(hash(code), (b: number) => b.toString(16).padStart(2, "0")).join("");
  if (found !== expected) return { verdict: "mismatch", detail: "this contract runs another code than the current deployment" };
}

/** The story steps bearing this name; none for an action added by the visitor. */
function storySteps(report: Report, label: string): Step[] {
  const flat = (steps: Step[]): Step[] => steps.flatMap((s) => (s.kind === "group" ? flat(s.steps) : [s]));
  return flat(scenarios.find((s) => s.id === report.id)?.steps ?? []).filter(
    (s) => s.label === label || (s.kind === "keeper" && label.startsWith(`${s.label} (`)),
  );
}

/** How the cited call departs from this step; empty if it plays it. */
function departures(story: Step, result: StepResult): string[] {
  if (story.kind !== "call" && story.kind !== "refused") return [];
  return [
    story.fn !== result.fn && `the story calls ${story.fn}, not ${result.fn}`,
    story.by !== result.role && `the story has ${story.by} acting, not ${result.role}`,
    story.contract !== result.contract && "the story calls the other contract",
    (story.kind === "refused") !== (result.kind === "refused") && "the story and the report disagree on the refusal",
    story.kind === "refused" && story.reason === "authorization" && !result.tx && "this refusal must be a failed transaction on the chain",
  ].filter((x): x is string => !!x);
}

async function check(server: rpc.Server, report: Report, result: StepResult): Promise<Verdict> {
  const matches = storySteps(report, result.label).map((story) => departures(story, result));
  if (matches.length && matches.every((d) => d.length)) return { verdict: "mismatch", detail: matches[0]!.join("; ") };
  if (!result.tx) {
    return result.kind === "refused"
      ? { verdict: "unverifiable", detail: "refused before sending: nothing on the chain to read" }
      : { verdict: "mismatch", detail: "a call said to be done cites no transaction" };
  }
  if (!/^[0-9a-f]{64}$/.test(result.tx)) return { verdict: "mismatch", detail: "this is not a transaction hash" };
  let found;
  try {
    found = await fetchTransaction(server, result.tx);
  } catch {
    found = undefined;
  }
  if (!found) return { verdict: "unverifiable", detail: "the transaction could not be read back" };
  const transaction = TransactionBuilder.fromXDR(found.envelope, PASSPHRASE) as any;
  const id = Array.from(transaction.hash() as Uint8Array, (b) => b.toString(16).padStart(2, "0")).join("");
  const operation = transaction.operations?.[0];
  const call = operation?.func?.invokeContract;
  if (!call) return { verdict: "unverifiable", detail: "the call could not be decoded" };
  const contract = Address.fromScAddress(call.contractAddress).toString();
  const fn = String(call.functionName);
  const expected = result.kind !== "refused";
  // Refusal for a missing signature: an authorisation requested, left without a signature.
  const unsigned = (operation.auth ?? []).some((a: any) => /"signature":"void"/.test(JSON.stringify(a.toJSON?.() ?? a, (_, v) => (typeof v === "bigint" ? String(v) : v))));
  const wrong = [
    id !== result.tx && "the server returned another transaction",
    found.successful !== expected && `the transaction ${found.successful ? "succeeded" : "failed"}`,
    contract !== report.contracts[result.contract!] && "another contract was called",
    fn !== result.fn && `another function was called: ${fn}`,
    transaction.source !== report.accounts[result.role!] && "sent by another account",
    !expected && !unsigned && "no signature was missing",
    !expected && found.authError === false && "it failed for another reason than a signature",
  ].filter(Boolean);
  return wrong.length
    ? { verdict: "mismatch", detail: wrong.join("; ") }
    : { verdict: "verified", detail: `${found.successful ? "succeeded" : "refused for a missing signature"}: ${result.fn} sent by ${result.role}` };
}

function within<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

const flat = (steps: Step[]): Step[] => steps.flatMap((s) => (s.kind === "group" ? flat(s.steps) : [s]));

/** The story calls that no entry of the report plays; each entry counts for one call only. */
function missingSteps(story: Step[], results: StepResult[]): string[] {
  const free = results.filter((r) => r.kind !== "checked").map((r) => r.label);
  return flat(story)
    .filter((s) => s.kind !== "check" && s.kind !== "pause")
    .filter((s) => {
      // The bot writes one entry per order, with its reason after the label.
      const i = free.findIndex((l) => l === s.label || (s.kind === "keeper" && l.startsWith(`${s.label} (`)));
      if (i < 0) return true;
      free.splice(i, 1);
      return false;
    })
    .map((s) => s.label);
}

/** A report that cannot even be read: said so, never an empty list that would look clean. */
const unreadable = (detail: string): Verification[] => [{ position: 0, verdict: "mismatch", detail }];

export async function verify(report: Report, rpcUrl: string = RPC_URL, wasm: { core: string; commerce: string } = current): Promise<Verification[]> {
  const object = (x: unknown) => !!x && typeof x === "object";
  if (!object(report) || !Array.isArray(report.results) || !report.results.every(object) || !object(report.contracts) || !object(report.accounts)) {
    return unreadable("the report is incomplete or damaged");
  }
  const server = new rpc.Server(rpcUrl);
  const contracts = new Map<string, Promise<Verdict | undefined>>();
  const deployment = (target: "core" | "commerce") => {
    let found = contracts.get(target);
    if (!found) {
      const id = report.contracts[target];
      found = id ? stale(server, id, wasm[target]) : Promise.resolve({ verdict: "mismatch" as const, detail: "the report names no contract" });
      contracts.set(target, found);
    }
    return found;
  };
  const out: Verification[] = [];
  const seen = new Set<string>();
  for (const [position, result] of report.results.entries()) {
    if (result.kind === "checked") continue;
    let verdict: Verdict;
    if (result.contract !== "core" && result.contract !== "commerce") verdict = { verdict: "mismatch", detail: "the entry names no contract of the story" };
    else {
      try {
        // The contract called, but also the core, which holds the money.
        verdict = (await deployment("core")) ?? (await deployment(result.contract)) ?? (await check(server, report, result));
      } catch {
        verdict = { verdict: "unverifiable", detail: "the transaction could not be decoded" };
      }
    }
    if (result.tx && seen.has(result.tx)) verdict = { verdict: "mismatch", detail: "this transaction is already cited by another step" };
    if (result.tx) seen.add(result.tx);
    out.push({ position, tx: result.tx, ...verdict });
  }
  // A story said to have succeeded must show each of its calls.
  const story = scenarios.find((s) => s.id === report.id);
  if (report.status === "passed") {
    const missing = story ? missingSteps(story.steps, report.results) : [];
    const detail = missing.length ? `steps of the story are missing: ${missing.join(", ")}` : undefined;
    const last = out.at(-1);
    if (!last) return unreadable(detail ?? "the report shows no call at all");
    if (detail) Object.assign(last, { verdict: "mismatch", detail });
  }
  return out;
}
