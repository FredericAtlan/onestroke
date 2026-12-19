// Shape of the scenarios: data, which the engine (session.ts) executes one step at a time.
import type { Run } from "./session.ts";

/** Role held by a test account of the private circle. */
export interface Role {
  key: string;
  label: string;
  /** Member of the circle (invited then joined). */
  member: boolean;
  /** Starting EURT balance in the wallet; 0: none. */
  funds: number;
  /** Account with no money for fees (D5). */
  broke?: boolean;
  /** Test XLM for fees; 15 by default. */
  xlm?: number;
}

export type Target = "commerce" | "core";

/** Wait before a step: `seconds` is the displayable estimate, `until` the exact (chain) date. */
export interface Wait {
  seconds: number;
  why: string;
  until: (run: Run) => number | Promise<number>;
}

interface Base {
  label: string;
  wait?: Wait;
}

export type Args = (run: Run) => object | Promise<object>;

export type Step = Base &
  (
    | { kind: "call"; by: string; contract: Target; fn: string; args: Args; save?: string }
    /** Expected refusal: name of a contract error, missing signature or unpayable fees. */
    | { kind: "refused"; by: string; contract: Target; fn: string; args: Args; reason: Reason; missing?: string }
    /** The bot reads these orders and calls `execute` on those that are due. */
    | { kind: "keeper"; by: string; orders: string[] }
    /** Steps launched together (different signers). */
    | { kind: "group"; steps: Step[] }
    /** Check on the chain; returns a sentence if it has something to show. */
    | { kind: "check"; verify: (run: Run) => Promise<string | void> }
    | { kind: "pause"; seconds: number }
  );

/** Refusals the contracts name. */
export type ContractReason =
  | "NotAllowed" | "BadState" | "TooEarly" | "TooLate" | "BadAmount"
  | "NotMember" | "Frozen" | "Insolvent" | "NotBetter";

export type Reason = "authorization" | "fee" | ContractReason;

export interface Scenario {
  id: string;
  group: "F" | "D" | "C" | "B" | "L";
  title: string;
  /** What the judge looks at, in English. */
  explanation: string;
  expected: string;
  roles: Role[];
  /** Expected balances in the core at the end (EURT units), by role. */
  balances: Record<string, number>;
  /**
   * State expected at the end, besides balances: locked, guarantee fund, open debts (0 by
   * default). When present, it also checks that every member absent from `balances` finishes at 0.
   */
  end?: { locked?: number; fund?: number; debts?: number };
  /** Minimum proposal window of a round, in seconds. */
  window?: number;
  /** True if the commerce contract is needed. */
  commerce: boolean;
  steps: Step[];
}
