# Netting solver (TypeScript, Node 22)

Off-chain reference solver for the `contracts/core` contract.
No runtime dependency; runs directly under Node 22 (`node >= 22.6`).

## Run the tests

```bash
cd solver
npm test
```

## Exposed methods (`src/index.ts`)

- `solveAllOrNothing(input)`: tries the full mask; returns `0n` otherwise.
- `solveGreedy(input)`: adds debts by decreasing amount (then oldest first on ties) as long as the set stays solvent.
- `solveExact(input, { timeLimitMs })`: quick all-or-nothing test, iterative pruning of unpayable debts, decomposition into connected components, then branch and bound starting from the greedy result, with a time limit. Reports `optimal: true` if the search completed, `false` otherwise.
- `isSolvent`, `computeScore`, `isBetter`, `simulateSettlement`: verifier and simulator aligned with `clearing.rs` and `credit.rs`.
