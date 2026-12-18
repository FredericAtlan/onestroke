export interface Participant {
  /** Readable identifier (optional, e.g. "A" or "joinery"). */
  readonly id?: string;
  /** Internal balance snapshotted at closing (integer ≥ 0). */
  readonly balance: bigint;
}

export interface Debt {
  /** Optional identifier of the debt. */
  readonly id?: string | number | bigint;
  /** Index of the debtor in `participants` (0..N-1). */
  readonly debtor: number;
  /** Index of the creditor in `participants` (0..N-1). */
  readonly creditor: number;
  /** Strictly positive amount. */
  readonly amount: bigint;
  /** Number of rounds not settled since the due date (≥ 0). */
  readonly age: number;
  /** Timestamp from which the debt can be netted. */
  readonly eligibleFrom: bigint;
  /** Due date (optional, informative). */
  readonly due?: bigint;
}

export interface CreditLine {
  /** Optional identifier of the line. */
  readonly id?: string | number | bigint;
  /** Index of the lender in `participants` (optional for solvency, useful for the simulation). */
  readonly lender?: number;
  /** Index of the borrower in `participants`. */
  readonly borrower: number;
  /** Index of the targeted creditor in `participants`. */
  readonly creditor: number;
  /** Reserve snapshotted at closing (≥ 0). */
  readonly reserve: bigint;
  /** Amount already drawn before the round (optional, 0n by default). */
  readonly drawn?: bigint;
  /** Line accepted by the borrower (true by default). */
  readonly accepted?: boolean;
}

export interface ClearingConfig {
  /** Base weight in the score (4). */
  readonly scoreBase: bigint;
  /** Age cap in the score (12). */
  readonly ageCap: number;
  /** Closing timestamp: if given, only debts with `eligibleFrom <= now` are retained. */
  readonly now?: bigint;
}

export interface ClearingInput {
  readonly participants: readonly Participant[];
  /** Debts sorted from oldest to most recent. */
  readonly debts: readonly Debt[];
  readonly creditLines?: readonly CreditLine[];
  readonly config?: Partial<ClearingConfig>;
}

export interface SolveResult {
  /** 64-bit mask (bit 0 = oldest retained debt). */
  readonly mask: bigint;
  /** Total score according to the scoring formula. */
  readonly score: bigint;
  /** Total volume of the settled debts (sum of amounts). */
  readonly settledVolume: bigint;
  /** Number of settled debts (popcount of the mask). */
  readonly settledCount: number;
  /** Total number of debts retained in the round. */
  readonly eligibleCount: number;
  /** True if the result is guaranteed optimal, false if the time limit was reached or for a heuristic. */
  readonly optimal: boolean;
}

export interface ExactOptions {
  /** Time limit in milliseconds (2000 ms by default). */
  readonly timeLimitMs?: number;
}

export interface SettlementSimulation {
  readonly balancesAfter: readonly bigint[];
  readonly linesDrawn: readonly bigint[];
  readonly linesReserveAfter: readonly bigint[];
  readonly linesRepaid: readonly bigint[];
}
