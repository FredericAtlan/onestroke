// Engine of the OneStroke scenarios on Stellar testnet. Uses only @stellar/stellar-sdk: no
// Node, no window, no storage; it runs in a browser, a Web Worker or Node. Whatever
// the caller wants to keep goes through the functions it provides.
//
// INTERFACE
//
//   scenarios: Scenario[]            { id, group F|D|C|B|L, title, explanation, expected,
//                                      roles[{key,label,member,funds}], steps[{label,kind,by,wait?,reason?}],
//                                      balances, commerce }
//   getScenario(id), estimate(scenario) (seconds)
//
// A scenario, step by step or in one go:
//
//   const s = createSession("F1", { wasm }, { stepByStep: true, onSent: (index, hash) => {},
//                                             state: s0, onChange: () => save(s.serialize()) });
//   await s.setup(message => …)      // ~45 s; fills s.start
//   await s.readyAt()                // (chain) date before which the step waits, or null
//   await s.expiresAt()              // date after which it would be TooLate, or null
//   await s.next((seconds, why) => …)   // StepResult[]; only one at a time per session
//   await s.runAll(onStep, onWait)   // Report
//   s.position, s.done, s.status, s.results, s.start, s.contracts, s.accounts, s.report()
//
//   stepByStep: delays that no step waits for go to 30 min (rounds: 5 min); in the
//   scenarios that wait for a deadline, 5 min instead of 3 (rounds: 90 s).
//
// Errors of next():
//   ContractError  refused by a contract: `code`, and `contract` to read it with `ERRORS`.
//   NetworkError   unknown (e.hash if a transaction may have been sent); status stays
//                  "running"; call next() again (or resume with `state`) without sending twice.
//   other          status "failed"; start over with a new session.
//
// FORMAT OF A RUN (Report), the same for deployments/scenarios.json (`scenarios[]`),
// s.report() and the reports of a replay:
//
//   { id, group, title, explanation, expected, obtained, status "passed"|"failed"|"running",
//     contracts{core,commerce?,token}, accounts{role: address}, start: Money, results: StepResult[], notes }
//   Money      = { at, balances{role}, wallets{role}, locked, fund, debts[{debtor,creditor,amount}] }
//   StepResult = Money after the step + { index, label, role?, kind "done"|"refused"|"checked",
//                contract?, fn?, tx?, url?, detail?, refusal?{error, code?, message, onChain} }
//   Calls launched together (same index) carry the money read back after the last one.
//
//   await verify(report)             // [{ position, tx, verdict "verified"|"mismatch"|"unverifiable", detail }]
//
// "Replay all on Stellar":
//
//   const r = createReplay({ wasm }, { onEvent, onState: text => save(text), state: saved });
//   const summary = await r.run();   // { total, passed, failed, unknown, complete, seconds,
//                                    //   transactions, friendbotCalls, reports }
//   r.stop();                        // interrupts; restarting with `state` resumes without sending twice
//   onEvent: { type: "scenario-start" | "wait" | "step" | "scenario-end", id, … }
//
// A single Friendbot call funds the whole replay. 8 scenarios side by side by default (option
// `parallel`). The states (serialize, onState) contain the secrets of the throwaway testnet
// accounts: do not publish them.
import { getScenario } from "./catalog.ts";
import { Session, type Deployment, type SessionOptions } from "./session.ts";

export const createSession = (id: string, deployment: Deployment, options?: SessionOptions) =>
  new Session(getScenario(id), deployment, options);

export { Session };
export { ERRORS } from "./session.ts";
export { estimate, getScenario, scenarios } from "./catalog.ts";
export { ContractError, EXPLORER, NetworkError, txUrl } from "./chain.ts";
export { verify } from "./verify.ts";
export type { Verification } from "./verify.ts";
export { keep } from "./keeper.ts";
export { createReplay } from "./replay.ts";
export type { ReplayEvent, ReplayOptions, ReplayState, ReplaySummary } from "./replay.ts";
export type { Deployment, Money, Refusal, Report, SessionOptions, SessionState, StepResult } from "./session.ts";
export type { ContractReason, Reason, Role, Scenario, Step, Target } from "./types.ts";
