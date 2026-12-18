import type {
  ClearingConfig,
  ClearingInput,
  CreditLine,
  Debt,
  SettlementSimulation,
} from "./types.ts";

export const MAX_DEBTS = 64;
export const DEFAULT_SCORE_BASE = 4n;
export const DEFAULT_AGE_CAP = 12;

export interface PreparedBook {
  readonly nParticipants: number;
  readonly balances: readonly bigint[];
  readonly debts: readonly Debt[];
  readonly weights: readonly bigint[];
  readonly lines: readonly CreditLine[];
  readonly config: ClearingConfig;
}

export function resolveConfig(partial?: Partial<ClearingConfig>): ClearingConfig {
  const scoreBase = partial?.scoreBase ?? DEFAULT_SCORE_BASE;
  const ageCap = partial?.ageCap ?? DEFAULT_AGE_CAP;
  if (scoreBase <= 0n) {
    throw new RangeError("scoreBase must be > 0");
  }
  if (!Number.isInteger(ageCap) || ageCap < 0) {
    throw new RangeError("ageCap must be a non-negative integer");
  }
  return {
    scoreBase,
    ageCap,
    now: partial?.now,
  };
}

/**
 * Filters the debts that can be netted (`eligibleFrom <= now` if `now` is given),
 * strictly preserving the old -> recent order, and validates the bounds.
 */
export function prepareBook(input: ClearingInput): PreparedBook {
  const config = resolveConfig(input.config);
  const nParticipants = input.participants.length;
  const balances = input.participants.map((p, idx) => {
    if (p.balance < 0n) {
      throw new RangeError(`Participant ${idx} has negative balance`);
    }
    return p.balance;
  });

  const eligibleDebts: Debt[] = [];
  for (const d of input.debts) {
    if (config.now !== undefined && d.eligibleFrom > config.now) {
      continue;
    }
    if (d.amount <= 0n) {
      throw new RangeError("Debt amount must be > 0");
    }
    if (d.debtor < 0 || d.debtor >= nParticipants || d.creditor < 0 || d.creditor >= nParticipants) {
      throw new RangeError("Debt participant index out of bounds");
    }
    if (d.debtor === d.creditor) {
      throw new RangeError("Debt debtor and creditor must be distinct");
    }
    if (!Number.isInteger(d.age) || d.age < 0) {
      throw new RangeError("Debt age must be a non-negative integer");
    }
    eligibleDebts.push(d);
  }

  if (eligibleDebts.length > MAX_DEBTS) {
    throw new RangeError(`At most ${MAX_DEBTS} eligible debts supported (got ${eligibleDebts.length})`);
  }

  const weights = eligibleDebts.map(
    (d) => config.scoreBase + BigInt(Math.min(d.age, config.ageCap)),
  );

  const lines: CreditLine[] = [];
  const pairs = new Set<string>();
  for (const l of input.creditLines ?? []) {
    if (l.accepted === false || l.reserve <= 0n) {
      continue;
    }
    if (l.borrower < 0 || l.borrower >= nParticipants || l.creditor < 0 || l.creditor >= nParticipants) {
      throw new RangeError("Credit line participant index out of bounds");
    }
    if (l.lender !== undefined && (l.lender < 0 || l.lender >= nParticipants)) {
      throw new RangeError("Credit line lender index out of bounds");
    }
    // As in the contract (`AlreadySet`): two lines on one pair would count the same payment twice.
    const pair = `${l.borrower}:${l.creditor}`;
    if (pairs.has(pair)) {
      throw new RangeError("Only one credit line per borrower and creditor");
    }
    pairs.add(pair);
    lines.push(l);
  }

  return {
    nParticipants,
    balances,
    debts: eligibleDebts,
    weights,
    lines,
    config,
  };
}

export function fullMask(n: number): bigint {
  if (n <= 0) return 0n;
  return (1n << BigInt(n)) - 1n;
}

export function popcount64(mask: bigint): number {
  let x = mask;
  let count = 0;
  while (x > 0n) {
    x &= x - 1n;
    count++;
  }
  return count;
}

export function computeNet(book: PreparedBook, mask: bigint): bigint[] {
  const net = new Array<bigint>(book.nParticipants).fill(0n);
  const n = book.debts.length;
  for (let i = 0; i < n; i++) {
    if ((mask & (1n << BigInt(i))) !== 0n) {
      const d = book.debts[i];
      net[d.debtor] -= d.amount;
      net[d.creditor] += d.amount;
    }
  }
  return net;
}

/**
 * Checks exactly the solvency condition
 * and that of `clearing.rs::Book::solvent`.
 */
export function isSolvent(book: PreparedBook, mask: bigint): boolean {
  const n = book.debts.length;
  if (mask < 0n || (mask & ~fullMask(n)) !== 0n) {
    return false;
  }
  const net = computeNet(book, mask);
  const credit = new Array<bigint>(book.nParticipants).fill(0n);

  for (const line of book.lines) {
    let paid = 0n;
    for (let i = 0; i < n; i++) {
      if ((mask & (1n << BigInt(i))) !== 0n) {
        const d = book.debts[i];
        if (d.debtor === line.borrower && d.creditor === line.creditor) {
          paid += d.amount;
        }
      }
    }
    const usable = paid < line.reserve ? paid : line.reserve;
    credit[line.borrower] += usable;
  }

  for (let s = 0; s < book.nParticipants; s++) {
    if (net[s] < 0n && book.balances[s] + net[s] + credit[s] < 0n) {
      return false;
    }
  }
  return true;
}

export function computeScore(book: PreparedBook, mask: bigint): bigint {
  let score = 0n;
  const n = book.debts.length;
  for (let i = 0; i < n; i++) {
    if ((mask & (1n << BigInt(i))) !== 0n) {
      score += book.debts[i].amount * book.weights[i];
    }
  }
  return score;
}

export function computeSettledVolume(book: PreparedBook, mask: bigint): bigint {
  let vol = 0n;
  const n = book.debts.length;
  for (let i = 0; i < n; i++) {
    if ((mask & (1n << BigInt(i))) !== 0n) {
      vol += book.debts[i].amount;
    }
  }
  return vol;
}

/**
 * Ordre total strict (`clearing.rs::better`) :
 * 1. Highest score.
 * 2. Largest number of debts.
 * 3. Oldest debt by which the two masks differ (least significant bit).
 */
export function isBetter(
  scoreA: bigint,
  maskA: bigint,
  scoreB: bigint,
  maskB: bigint,
): boolean {
  if (scoreA !== scoreB) {
    return scoreA > scoreB;
  }
  const countA = popcount64(maskA);
  const countB = popcount64(maskB);
  if (countA !== countB) {
    return countA > countB;
  }
  if (maskA === maskB) {
    return false;
  }
  const diff = maskA ^ maskB;
  const lowestBit = diff & -diff;
  return (maskA & lowestBit) !== 0n;
}

/**
 * Simulates the application of a settlement to balances and credit lines
 * (`credit.rs::settle_lines`).
 */
export function simulateSettlement(
  input: ClearingInput,
  mask: bigint,
): SettlementSimulation {
  const book = prepareBook(input);
  if (mask !== 0n && !isSolvent(book, mask)) {
    throw new Error("Cannot simulate insolvent mask");
  }
  const net = computeNet(book, mask);
  const balances = book.balances.map((b, i) => b + net[i]);

  const rawLines = (input.creditLines ?? []).filter((l) => l.accepted !== false);
  const reserves = rawLines.map((l) => l.reserve);
  const drawn = rawLines.map((l) => l.drawn ?? 0n);
  const repaid = new Array<bigint>(rawLines.length).fill(0n);

  // 1. Draws to cover negative balances (from the oldest line to the most recent)
  for (let idx = 0; idx < rawLines.length; idx++) {
    const l = rawLines[idx];
    const b = l.borrower;
    if (balances[b] >= 0n || reserves[idx] <= 0n) continue;
    let toCreditor = 0n;
    for (let i = 0; i < book.debts.length; i++) {
      if ((mask & (1n << BigInt(i))) !== 0n) {
        const d = book.debts[i];
        if (d.debtor === l.borrower && d.creditor === l.creditor) {
          toCreditor += d.amount;
        }
      }
    }
    const need = -balances[b];
    let take = reserves[idx] < toCreditor ? reserves[idx] : toCreditor;
    if (need < take) take = need;
    reserves[idx] -= take;
    drawn[idx] += take;
    balances[b] += take;
  }

  for (let s = 0; s < balances.length; s++) {
    if (balances[s] < 0n) {
      throw new Error(`Invariant violated: negative balance for participant ${s}`);
    }
  }

  // 2. Automatic repayments from net surpluses
  const surplus = [...net];
  for (let idx = 0; idx < rawLines.length; idx++) {
    const l = rawLines[idx];
    const b = l.borrower;
    if (surplus[b] <= 0n || drawn[idx] <= 0n) continue;
    const amount = surplus[b] < drawn[idx] ? surplus[b] : drawn[idx];
    surplus[b] -= amount;
    balances[b] -= amount;
    if (l.lender !== undefined) {
      balances[l.lender] += amount;
    }
    drawn[idx] -= amount;
    repaid[idx] += amount;
  }

  return {
    balancesAfter: balances,
    linesDrawn: drawn,
    linesReserveAfter: reserves,
    linesRepaid: repaid,
  };
}
