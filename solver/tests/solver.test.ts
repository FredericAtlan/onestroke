import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  computeScore,
  fullMask,
  isBetter,
  isSolvent,
  popcount64,
  prepareBook,
  simulateSettlement,
  solveAll,
  solveAllOrNothing,
  solveExact,
  solveGreedy,
  type ClearingInput,
  type CreditLine,
  type Debt,
  type Participant,
} from "../src/index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VECTORS_DIR = path.resolve(__dirname, "../../vectors");

interface VectorJson {
  name: string;
  description: string;
  config: { score_base: string; age_cap: number; now?: string };
  participants: Array<{ id?: string; balance: string }>;
  debts: Array<{
    id?: number | string;
    debtor: number;
    creditor: number;
    amount: string;
    age: number;
    eligible_from: string;
    due?: string;
  }>;
  credit_lines: Array<{
    id?: number | string;
    lender?: number;
    borrower: number;
    creditor: number;
    reserve: string;
    drawn?: string;
    accepted?: boolean;
  }>;
  expected: {
    eligible_count: number;
    all_or_nothing: { mask: string; score: string; volume: string };
    greedy: { mask: string; score: string; volume: string };
    exact: { mask: string; score: string; volume: string; optimal: boolean };
    balances_after_exact: string[];
    lines_drawn_after_exact: string[];
  };
}

function vectorToInput(v: VectorJson): ClearingInput {
  return {
    config: {
      scoreBase: BigInt(v.config.score_base),
      ageCap: v.config.age_cap,
      now: v.config.now !== undefined ? BigInt(v.config.now) : undefined,
    },
    participants: v.participants.map((p) => ({
      id: p.id,
      balance: BigInt(p.balance),
    })),
    debts: v.debts.map((d) => ({
      id: d.id,
      debtor: d.debtor,
      creditor: d.creditor,
      amount: BigInt(d.amount),
      age: d.age,
      eligibleFrom: BigInt(d.eligible_from),
      due: d.due !== undefined ? BigInt(d.due) : undefined,
    })),
    creditLines: v.credit_lines.map((l) => ({
      id: l.id,
      lender: l.lender,
      borrower: l.borrower,
      creditor: l.creditor,
      reserve: BigInt(l.reserve),
      drawn: l.drawn !== undefined ? BigInt(l.drawn) : undefined,
      accepted: l.accepted,
    })),
  };
}

/** 2^n brute force to validate solveExact on small graphs. */
function solveBruteForce(input: ClearingInput): { mask: bigint; score: bigint } {
  const book = prepareBook(input);
  const n = book.debts.length;
  assert.ok(n <= 16, "Brute force only for n <= 16");
  const total = 1 << n;
  let bestMask = 0n;
  let bestScore = 0n;
  for (let m = 1; m < total; m++) {
    const mask = BigInt(m);
    if (!isSolvent(book, mask)) continue;
    const score = computeScore(book, mask);
    if (isBetter(score, mask, bestScore, bestMask)) {
      bestMask = mask;
      bestScore = score;
    }
  }
  return { mask: bestMask, score: bestScore };
}

/** Deterministic PRNG (Mulberry32) for reproducible random tests. */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("Shared JSON vectors (R1 to R4 and tie-break cases)", () => {
  const files = fs
    .readdirSync(VECTORS_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();
  assert.ok(files.length >= 9, `Expected at least 9 vectors, found ${files.length}`);

  for (const file of files) {
    const raw = fs.readFileSync(path.join(VECTORS_DIR, file), "utf8");
    const vec: VectorJson = JSON.parse(raw);
    const input = vectorToInput(vec);
    const res = solveAll(input, { timeLimitMs: 5_000 });

    assert.equal(res.exact.eligibleCount, vec.expected.eligible_count, `${file}: eligibleCount`);

    assert.equal(res.allOrNothing.mask, BigInt(vec.expected.all_or_nothing.mask), `${file}: aon mask`);
    assert.equal(res.allOrNothing.score, BigInt(vec.expected.all_or_nothing.score), `${file}: aon score`);
    assert.equal(res.allOrNothing.settledVolume, BigInt(vec.expected.all_or_nothing.volume), `${file}: aon vol`);

    assert.equal(res.greedy.mask, BigInt(vec.expected.greedy.mask), `${file}: greedy mask`);
    assert.equal(res.greedy.score, BigInt(vec.expected.greedy.score), `${file}: greedy score`);
    assert.equal(res.greedy.settledVolume, BigInt(vec.expected.greedy.volume), `${file}: greedy vol`);

    assert.equal(res.exact.mask, BigInt(vec.expected.exact.mask), `${file}: exact mask`);
    assert.equal(res.exact.score, BigInt(vec.expected.exact.score), `${file}: exact score`);
    assert.equal(res.exact.settledVolume, BigInt(vec.expected.exact.volume), `${file}: exact vol`);
    assert.equal(res.exact.optimal, vec.expected.exact.optimal, `${file}: exact optimal`);

    const sim = simulateSettlement(input, res.exact.mask);
    assert.deepEqual(
      sim.balancesAfter,
      vec.expected.balances_after_exact.map((x) => BigInt(x)),
      `${file}: balancesAfter`,
    );
    assert.deepEqual(
      sim.linesDrawn,
      vec.expected.lines_drawn_after_exact.map((x) => BigInt(x)),
      `${file}: linesDrawn`,
    );
  }
});

test("Age capped at age_cap and total order rule on bit 63", () => {
  // age 50 capped to age_cap=12 -> weight 4+12=16, same as age 12
  const input: ClearingInput = {
    config: { scoreBase: 4n, ageCap: 12 },
    participants: [{ balance: 100n }, { balance: 0n }, { balance: 0n }],
    debts: [
      { debtor: 0, creditor: 1, amount: 100n, age: 12, eligibleFrom: 0n },
      { debtor: 0, creditor: 2, amount: 100n, age: 50, eligibleFrom: 0n },
    ],
  };
  const exact = solveExact(input);
  assert.equal(exact.score, 1600n);
  // Same score (1600) and same count (1) -> bit 0 (oldest) wins
  assert.equal(exact.mask, 1n);

  // isBetter test on bit 63 vs bit 62
  const b62 = 1n << 62n;
  const b63 = 1n << 63n;
  assert.equal(isBetter(100n, b62, 100n, b63), true);
  assert.equal(isBetter(100n, b63, 100n, b62), false);
  assert.equal(isBetter(100n, b63, 100n, b63), false);
  assert.equal(popcount64(fullMask(64)), 64);
});

test("Comparison with full enumeration on 2,500 random graphs (no credit)", () => {
  const rng = makeRng(20261217);
  for (let trial = 0; trial < 2_500; trial++) {
    const nP = 3 + Math.floor(rng() * 5); // 3..7 participants
    const nD = 1 + Math.floor(rng() * 11); // 1..11 debts
    const participants: Participant[] = Array.from({ length: nP }, () => ({
      balance: BigInt(Math.floor(rng() * 80)),
    }));
    const debts: Debt[] = [];
    for (let i = 0; i < nD; i++) {
      const debtor = Math.floor(rng() * nP);
      let creditor = Math.floor(rng() * (nP - 1));
      if (creditor >= debtor) creditor++;
      debts.push({
        id: i + 1,
        debtor,
        creditor,
        amount: BigInt(10 + Math.floor(rng() * 90)),
        age: Math.floor(rng() * 16),
        eligibleFrom: 0n,
      });
    }
    const input: ClearingInput = {
      participants,
      debts,
      config: { scoreBase: 4n, ageCap: 12 },
    };

    const exact = solveExact(input, { timeLimitMs: 5_000 });
    const brute = solveBruteForce(input);

    assert.equal(exact.optimal, true, `trial ${trial} should be optimal`);
    assert.equal(exact.mask, brute.mask, `trial ${trial}: mask mismatch`);
    assert.equal(exact.score, brute.score, `trial ${trial}: score mismatch`);

    const book = prepareBook(input);
    assert.equal(isSolvent(book, exact.mask), true);

    const greedy = solveGreedy(input);
    assert.equal(isSolvent(book, greedy.mask), true);
    assert.equal(
      greedy.mask === exact.mask || isBetter(exact.score, exact.mask, greedy.score, greedy.mask),
      true,
      `trial ${trial}: exact must be >= greedy`,
    );

    const aon = solveAllOrNothing(input);
    if (aon.mask !== 0n) {
      assert.equal(exact.mask, aon.mask);
    }
  }
});

test("Comparison with full enumeration on 1,500 random graphs with targeted credit lines", () => {
  const rng = makeRng(99887766);
  for (let trial = 0; trial < 1_500; trial++) {
    const nP = 3 + Math.floor(rng() * 5); // 3..7 participants
    const nD = 1 + Math.floor(rng() * 10); // 1..10 debts
    const participants: Participant[] = Array.from({ length: nP }, () => ({
      balance: BigInt(Math.floor(rng() * 50)),
    }));
    const debts: Debt[] = [];
    for (let i = 0; i < nD; i++) {
      const debtor = Math.floor(rng() * nP);
      let creditor = Math.floor(rng() * (nP - 1));
      if (creditor >= debtor) creditor++;
      debts.push({
        id: i + 1,
        debtor,
        creditor,
        amount: BigInt(10 + Math.floor(rng() * 80)),
        age: Math.floor(rng() * 6),
        eligibleFrom: 0n,
      });
    }

    // 1..3 credit lines (one unique (borrower, creditor) pair per line)
    const nL = 1 + Math.floor(rng() * 3);
    const seenPairs = new Set<string>();
    const creditLines: CreditLine[] = [];
    for (let j = 0; j < nL; j++) {
      const borrower = Math.floor(rng() * nP);
      let creditor = Math.floor(rng() * (nP - 1));
      if (creditor >= borrower) creditor++;
      const key = `${borrower}:${creditor}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      let lender = Math.floor(rng() * (nP - 1));
      if (lender >= borrower) lender++;
      creditLines.push({
        id: j + 1,
        lender,
        borrower,
        creditor,
        reserve: BigInt(10 + Math.floor(rng() * 70)),
        accepted: true,
      });
    }

    const input: ClearingInput = {
      participants,
      debts,
      creditLines,
      config: { scoreBase: 4n, ageCap: 12 },
    };

    const exact = solveExact(input, { timeLimitMs: 5_000 });
    const brute = solveBruteForce(input);

    assert.equal(exact.optimal, true, `credit trial ${trial} should be optimal`);
    assert.equal(exact.mask, brute.mask, `credit trial ${trial}: mask mismatch`);
    assert.equal(exact.score, brute.score, `credit trial ${trial}: score mismatch`);

    const sim = simulateSettlement(input, exact.mask);
    for (const b of sim.balancesAfter) {
      assert.ok(b >= 0n, "No negative balance after settlement");
    }
  }
});

test("64 debts: partial settlement over 64 bits (bit 63 included) within the time limit", () => {
  // 8 components of 8 debts each (total = 64 debts), each component has a cycle of 7 + 1 unpayable debt
  const participants: Participant[] = Array.from({ length: 64 }, () => ({ balance: 0n }));
  const debts: Debt[] = [];
  let expectedMask = 0n;

  for (let g = 0; g < 8; g++) {
    const base = g * 8;
    //   Cycle of 7 debts of 100 (bits base+0 .. base+6) -> all solvent together with balance 0!
    for (let k = 0; k < 7; k++) {
      const idx = base + k;
      debts.push({
        id: idx + 1,
        debtor: base + k,
        creditor: base + ((k + 1) % 7),
        amount: 100n,
        age: 0,
        eligibleFrom: 0n,
      });
      expectedMask |= 1n << BigInt(idx);
    }
    //   8th debt (bit base+7): participant base+7 (balance 0, nothing incoming) -> base+0 of 500: unpayable!
    debts.push({
      id: base + 8,
      debtor: base + 7,
      creditor: base,
      amount: 500n,
      age: 0,
      eligibleFrom: 0n,
    });
  }

  assert.equal(debts.length, 64);
  const res = solveExact({ participants, debts }, { timeLimitMs: 2_000 });
  assert.equal(res.optimal, true);
  assert.equal(res.mask, expectedMask);
  assert.equal(res.settledCount, 56);
  assert.equal(res.settledVolume, 5600n);
  // Check that bit 62 is indeed set and bit 63 excluded
  assert.equal((res.mask & (1n << 62n)) !== 0n, true);
  assert.equal((res.mask & (1n << 63n)) !== 0n, false);

  // Hard dense case with 64 debts and a very short time budget (5 ms): must stop cleanly
  const hardParticipants: Participant[] = Array.from({ length: 16 }, () => ({ balance: 150n }));
  const rng = makeRng(424242);
  const hardDebts: Debt[] = [];
  for (let i = 0; i < 64; i++) {
    const debtor = i % 16;
    const creditor = (i + 1 + Math.floor(rng() * 14)) % 16;
    hardDebts.push({
      id: i + 1,
      debtor,
      creditor,
      amount: BigInt(100 + Math.floor(rng() * 150)),
      age: i % 5,
      eligibleFrom: 0n,
    });
  }
  const t0 = performance.now();
  const limited = solveExact({ participants: hardParticipants, debts: hardDebts }, { timeLimitMs: 5 });
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 500, `The time limit must be respected (took ${elapsed} ms)`);
  assert.equal(isSolvent(prepareBook({ participants: hardParticipants, debts: hardDebts }), limited.mask), true);
  assert.equal(limited.optimal, false, "On 64 dense debts in 5 ms, optimal must be false");
});

test("Two credit lines on the same pair are refused, as the contract refuses them", () => {
  const debt = { debtor: 0, creditor: 1, amount: 100n, age: 0, eligibleFrom: 0n };
  const line = { borrower: 0, creditor: 1, reserve: 50n };
  const input = { participants: [{ balance: 0n }, { balance: 0n }], debts: [debt], creditLines: [line, line] };
  assert.throws(() => solveExact(input), RangeError);
  // A spent line (nothing left to draw) does not count.
  assert.equal(solveExact({ ...input, creditLines: [{ ...line, reserve: 0n }, line] }).mask, 0n);
});

test("Extreme amounts: 64 debts of the largest amount the contract accepts", () => {
  const max = 10n ** 27n;
  const participants = Array.from({ length: 64 }, () => ({ balance: 0n }));
  const debts = participants.map((_, i) => ({ debtor: i, creditor: (i + 1) % 64, amount: max, age: 1_000, eligibleFrom: 0n }));
  const res = solveExact({ participants, debts });
  assert.equal(res.mask, fullMask(64));
  assert.equal(res.score, 64n * max * 16n);
  assert.equal(res.optimal, true);
});
