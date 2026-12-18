import type { ClearingInput, ExactOptions, SolveResult } from "./types.ts";
import {
  computeScore,
  computeSettledVolume,
  fullMask,
  isBetter,
  isSolvent,
  popcount64,
  prepareBook,
  type PreparedBook,
} from "./verify.ts";

function makeResult(
  book: PreparedBook,
  mask: bigint,
  optimal: boolean,
): SolveResult {
  return {
    mask,
    score: computeScore(book, mask),
    settledVolume: computeSettledVolume(book, mask),
    settledCount: popcount64(mask),
    eligibleCount: book.debts.length,
    optimal,
  };
}

/**
 * Method 1: all or nothing.
 * Returns all retained debts if the whole set is solvent, otherwise 0.
 */
export function solveAllOrNothing(input: ClearingInput): SolveResult {
  const book = prepareBook(input);
  const n = book.debts.length;
  if (n === 0) {
    return makeResult(book, 0n, true);
  }
  const all = fullMask(n);
  if (isSolvent(book, all)) {
    return makeResult(book, all, true);
  }
  return makeResult(book, 0n, false);
}

/**
 * Method 2: greedy (largest amount first, then oldest debt on ties).
 * Adds each debt as long as the set stays solvent.
 */
export function solveGreedy(input: ClearingInput): SolveResult {
  const book = prepareBook(input);
  return solveGreedyOnBook(book);
}

function solveGreedyOnBook(book: PreparedBook, allowedIndices?: readonly number[]): SolveResult {
  const indices = allowedIndices
    ? [...allowedIndices]
    : Array.from({ length: book.debts.length }, (_, i) => i);

  // Sort by decreasing amount, then increasing index (oldest first)
  indices.sort((a, b) => {
    const diff = book.debts[b].amount - book.debts[a].amount;
    if (diff !== 0n) return diff > 0n ? 1 : -1;
    return a - b;
  });

  let mask = 0n;
  for (const idx of indices) {
    const candidate = mask | (1n << BigInt(idx));
    if (isSolvent(book, candidate)) {
      mask = candidate;
    }
  }
  return makeResult(book, mask, false);
}

/**
 * Iteratively discards the debts that cannot be paid even if every possible
 * incoming payment and credit line were used.
 */
function pruneUnpayable(book: PreparedBook): number[] {
  const alive = new Array<boolean>(book.debts.length).fill(true);
  let changed = true;

  while (changed) {
    changed = false;
    const maxIn = new Array<bigint>(book.nParticipants).fill(0n);
    for (let i = 0; i < book.debts.length; i++) {
      if (alive[i]) {
        maxIn[book.debts[i].creditor] += book.debts[i].amount;
      }
    }

    const maxCredit = new Array<bigint>(book.nParticipants).fill(0n);
    for (const line of book.lines) {
      let potential = 0n;
      for (let i = 0; i < book.debts.length; i++) {
        if (
          alive[i] &&
          book.debts[i].debtor === line.borrower &&
          book.debts[i].creditor === line.creditor
        ) {
          potential += book.debts[i].amount;
        }
      }
      maxCredit[line.borrower] += potential < line.reserve ? potential : line.reserve;
    }

    for (let i = 0; i < book.debts.length; i++) {
      if (!alive[i]) continue;
      const d = book.debts[i];
      const maxCap = book.balances[d.debtor] + maxIn[d.debtor] + maxCredit[d.debtor];
      if (d.amount > maxCap) {
        alive[i] = false;
        changed = true;
      }
    }
  }

  const kept: number[] = [];
  for (let i = 0; i < alive.length; i++) {
    if (alive[i]) kept.push(i);
  }
  return kept;
}

/**
 * Splits the candidate debts into independent connected components.
 */
function connectedComponents(book: PreparedBook, indices: readonly number[]): number[][] {
  if (indices.length === 0) return [];
  const parent = Array.from({ length: book.nParticipants }, (_, i) => i);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (const idx of indices) {
    const d = book.debts[idx];
    unite(d.debtor, d.creditor);
  }

  const groups = new Map<number, number[]>();
  for (const idx of indices) {
    const root = find(book.debts[idx].debtor);
    let arr = groups.get(root);
    if (!arr) {
      arr = [];
      groups.set(root, arr);
    }
    arr.push(idx);
  }
  return Array.from(groups.values());
}

/**
 * Solves a connected component by branch and bound,
 * with an upper bound on score/count and solvency pruning.
 */
function solveComponent(
  book: PreparedBook,
  compIndices: readonly number[],
  deadlineMs: number,
): { mask: bigint; optimal: boolean } {
  // Component fast path: if the whole component is solvent, it is optimal at once!
  let compFullMask = 0n;
  for (const idx of compIndices) {
    compFullMask |= 1n << BigInt(idx);
  }
  if (isSolvent(book, compFullMask)) {
    return { mask: compFullMask, optimal: true };
  }

  // Remap participants to local indexes for compact arrays
  const localParticipants: number[] = [];
  const pToLocal = new Map<number, number>();
  for (const idx of compIndices) {
    const d = book.debts[idx];
    if (!pToLocal.has(d.debtor)) {
      pToLocal.set(d.debtor, localParticipants.length);
      localParticipants.push(d.debtor);
    }
    if (!pToLocal.has(d.creditor)) {
      pToLocal.set(d.creditor, localParticipants.length);
      localParticipants.push(d.creditor);
    }
  }
  const P = localParticipants.length;
  const localBal = localParticipants.map((p) => book.balances[p]);

  // Credit lines relevant to this component
  interface LocalLine {
    readonly borrower: number;
    readonly creditor: number;
    readonly reserve: bigint;
  }
  const localLines: LocalLine[] = [];
  const linesByBorrower: number[][] = Array.from({ length: P }, () => []);
  for (const l of book.lines) {
    const lb = pToLocal.get(l.borrower);
    const lc = pToLocal.get(l.creditor);
    if (lb !== undefined && lc !== undefined) {
      const li = localLines.length;
      localLines.push({ borrower: lb, creditor: lc, reserve: l.reserve });
      linesByBorrower[lb].push(li);
    }
  }
  const L = localLines.length;

  // Order the debts by decreasing contribution to the score (then increasing index)
  const ordered = [...compIndices].sort((a, b) => {
    const sa = book.debts[a].amount * book.weights[a];
    const sb = book.debts[b].amount * book.weights[b];
    if (sa !== sb) return sb > sa ? 1 : -1;
    return a - b;
  });

  const K = ordered.length;
  const dBit = new Array<bigint>(K);
  const dDebtor = new Int32Array(K);
  const dCreditor = new Int32Array(K);
  const dAmount = new Array<bigint>(K);
  const dScore = new Array<bigint>(K);
  const dLineIdx = new Int32Array(K).fill(-1);

  for (let k = 0; k < K; k++) {
    const origIdx = ordered[k];
    const d = book.debts[origIdx];
    dBit[k] = 1n << BigInt(origIdx);
    const lb = pToLocal.get(d.debtor)!;
    const lc = pToLocal.get(d.creditor)!;
    dDebtor[k] = lb;
    dCreditor[k] = lc;
    dAmount[k] = d.amount;
    dScore[k] = d.amount * book.weights[origIdx];
    for (const li of linesByBorrower[lb]) {
      if (localLines[li].creditor === lc) {
        dLineIdx[k] = li;
        break;
      }
    }
  }

  // Suffix sums for the upper bounds
  const remScore = new Array<bigint>(K + 1).fill(0n);
  const remIn: bigint[][] = Array.from({ length: K + 1 }, () => new Array<bigint>(P).fill(0n));
  const remLine: bigint[][] = Array.from({ length: K + 1 }, () => new Array<bigint>(L).fill(0n));

  for (let k = K - 1; k >= 0; k--) {
    remScore[k] = remScore[k + 1] + dScore[k];
    for (let p = 0; p < P; p++) remIn[k][p] = remIn[k + 1][p];
    remIn[k][dCreditor[k]] += dAmount[k];
    for (let l = 0; l < L; l++) remLine[k][l] = remLine[k + 1][l];
    if (dLineIdx[k] >= 0) {
      remLine[k][dLineIdx[k]] += dAmount[k];
    }
  }

  // Initialisation with the greedy result on the component
  const greedy = solveGreedyOnBook(book, compIndices);
  let bestMask = greedy.mask;
  let bestScore = greedy.score;
  let bestCount = greedy.settledCount;

  const curNet = new Array<bigint>(P).fill(0n);
  const curLinePaid = new Array<bigint>(L).fill(0n);

  let timedOut = false;
  let nodes = 0;

  const isCurrentSolvent = (): boolean => {
    for (let p = 0; p < P; p++) {
      if (curNet[p] >= 0n) continue;
      let cred = 0n;
      for (const li of linesByBorrower[p]) {
        const res = localLines[li].reserve;
        const paid = curLinePaid[li];
        cred += paid < res ? paid : res;
      }
      if (localBal[p] + curNet[p] + cred < 0n) {
        return false;
      }
    }
    return true;
  };

  const canStillRecover = (nextIdx: number): boolean => {
    const rIn = remIn[nextIdx];
    const rLine = remLine[nextIdx];
    for (let p = 0; p < P; p++) {
      if (curNet[p] >= 0n) continue;
      let maxCred = 0n;
      for (const li of linesByBorrower[p]) {
        const res = localLines[li].reserve;
        const maxPaid = curLinePaid[li] + rLine[li];
        maxCred += maxPaid < res ? maxPaid : res;
      }
      if (localBal[p] + curNet[p] + rIn[p] + maxCred < 0n) {
        return false;
      }
    }
    return true;
  };

  const dfs = (k: number, curMask: bigint, curScore: bigint, curCount: number): void => {
    if (timedOut) return;
    if ((++nodes & 1023) === 0 && performance.now() >= deadlineMs) {
      timedOut = true;
      return;
    }

    // Upper bound on score and number of debts
    const maxScore = curScore + remScore[k];
    if (maxScore < bestScore) return;
    if (maxScore === bestScore && curCount + (K - k) < bestCount) return;

    // Update if the current subset is already better and solvent
    if (
      curMask !== 0n &&
      isBetter(curScore, curMask, bestScore, bestMask) &&
      isCurrentSolvent()
    ) {
      bestMask = curMask;
      bestScore = curScore;
      bestCount = curCount;
    }

    if (k === K) return;

    const debtor = dDebtor[k];
    const creditor = dCreditor[k];
    const amt = dAmount[k];
    const li = dLineIdx[k];

    // Branch 1: include debt k
    curNet[debtor] -= amt;
    curNet[creditor] += amt;
    if (li >= 0) curLinePaid[li] += amt;

    if (canStillRecover(k + 1)) {
      dfs(k + 1, curMask | dBit[k], curScore + dScore[k], curCount + 1);
    }

    // Backtrack
    curNet[debtor] += amt;
    curNet[creditor] -= amt;
    if (li >= 0) curLinePaid[li] -= amt;

    if (timedOut) return;

    // Branch 2: exclude debt k
    if (canStillRecover(k + 1)) {
      dfs(k + 1, curMask, curScore, curCount);
    }
  };

  dfs(0, 0n, 0n, 0);
  return { mask: bestMask, optimal: !timedOut };
}

/**
 * Method 3: exact search with a time limit.
 * 1. Quick all-or-nothing test.
 * 2. Iterative pruning of unpayable debts.
 * 3. Decomposition into connected components.
 * 4. Branch and bound starting from the greedy result.
 */
export function solveExact(
  input: ClearingInput,
  options?: ExactOptions,
): SolveResult {
  const book = prepareBook(input);
  const n = book.debts.length;
  if (n === 0) {
    return makeResult(book, 0n, true);
  }

  const all = fullMask(n);
  if (isSolvent(book, all)) {
    return makeResult(book, all, true);
  }

  const timeLimitMs = options?.timeLimitMs ?? 2_000;
  const deadlineMs = performance.now() + timeLimitMs;

  const candidates = pruneUnpayable(book);
  if (candidates.length === 0) {
    return makeResult(book, 0n, true);
  }

  const components = connectedComponents(book, candidates);
  // Handle small components first to secure their optimality quickly
  components.sort((a, b) => a.length - b.length);

  let totalMask = 0n;
  let allOptimal = true;

  for (const comp of components) {
    const res = solveComponent(book, comp, deadlineMs);
    totalMask |= res.mask;
    if (!res.optimal) {
      allOptimal = false;
    }
  }

  return makeResult(book, totalMask, allOptimal);
}

/**
 * Runs the three methods and returns their results side by side.
 */
export function solveAll(
  input: ClearingInput,
  options?: ExactOptions,
): {
  readonly allOrNothing: SolveResult;
  readonly greedy: SolveResult;
  readonly exact: SolveResult;
} {
  return {
    allOrNothing: solveAllOrNothing(input),
    greedy: solveGreedy(input),
    exact: solveExact(input, options),
  };
}
