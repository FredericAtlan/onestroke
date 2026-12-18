# Shared test vectors (`vectors/`)

JSON reference cases shared between the TypeScript solver (`solver/`) and the Rust contract (`contracts/core/`).

## Format conventions

- All amounts (`i128` / `bigint`), scores (`i128` / `bigint`), timestamps (`u64`) and masks (`u64`) are serialised as **decimal strings** (e.g. `"18446744073709551615"`) to avoid any loss of JSON precision (53-bit limit of IEEE 754 floats).
- Participants are referred to by their index `0..N-1` in the `participants` array.
- Debts in `debts` are ordered from oldest to most recent. After the `eligible_from <= config.now` filter, the `i`-th retained debt is bit `i` of the `u64` mask (`bit 0` = oldest).
- Credit lines (`credit_lines`) are optional (empty list by default) and carry `lender`, `borrower`, `creditor`, `reserve`, `accepted` (all `true` unless stated otherwise).

## Schema of a vector file

```json
{
  "name": "r3_pilot_wood",
  "description": "R3 pilot case: timber supply chain without credit",
  "config": {
    "score_base": "4",
    "age_cap": 12,
    "now": "1000"
  },
  "participants": [
    { "id": "joinery", "balance": "10000" }
  ],
  "debts": [
    {
      "id": 1,
      "debtor": 0,
      "creditor": 4,
      "amount": "9000",
      "age": 0,
      "eligible_from": "0",
      "due": "0"
    }
  ],
  "credit_lines": [],
  "expected": {
    "eligible_count": 6,
    "all_or_nothing": { "mask": "0", "score": "0", "volume": "0" },
    "greedy": { "mask": "1", "score": "36000", "volume": "9000" },
    "exact": { "mask": "30", "score": "88000", "volume": "22000", "optimal": true },
    "balances_after_exact": ["8000", "0", "0", "2000", "1000"],
    "lines_drawn_after_exact": []
  }
}
```

## Files provided

| File | Case covered |
|---|---|
| `r1_full_solvent.json` | R1: everything is payable at closing (immediate settlement without a window) |
| `r2_d_illiquid.json` | R2: D has no cash, optimal partial settlement at 160 |
| `r3_pilot_wood.json` | R3: timber supply chain (all-or-nothing 0, greedy 9,000, exact 22,000) |
| `r4_pilot_credit.json` | R4: R3 + two targeted credit lines, all 6 invoices settled (46,000) |
| `t1_tie_score_more_debts.json` | Tie-break 2: same score, the larger number of debts wins |
| `t2_tie_oldest_bit.json` | Tie-break 3: same score and count, the oldest differing debt wins |
| `t3_aged_debt_priority.json` | Priority to age and cap at `age_cap` |
| `t4_eligible_from_filter.json` | `eligible_from <= now` filter before the mask bits are indexed |
| `t5_64_debts_bit63.json` | 64 debts and bit 63 (`u64::MAX`) without overflow |
