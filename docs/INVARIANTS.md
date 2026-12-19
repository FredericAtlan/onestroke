# Invariants and their proofs

Each safety promise of the product, the `cargo test` that checks it and, where one plays it on
testnet, the scenario. Run the tests with `cargo test`; re-check the scenarios with
`node --experimental-strip-types scripts/verify.ts`.

Test files are under `contracts/core/tests` (`core/`) and `contracts/commerce/tests`
(`commerce/`). Unit tests run on the Soroban test host with simulated authorisations. They are not
a formal proof, and no third party has audited the contracts.

## Money

| Promise | Test | Scenario |
|---|---|---|
| The contract holds exactly what it owes, and no balance goes negative | `core/random.rs` `random_sequences_never_lose_money_nor_block_a_round` (20 seeds of 300 operations) | all 51 (conservation is re-read on chain) |
| A debt is paid whole or not at all, by a settlement that leaves nobody short | `core/clearing.rs` `r1_everything_payable_is_settled_at_close`, `r2_the_best_of_all_masks_is_c_b_d`; `core/vectors.rs` `the_contract_agrees_with_the_solver_vectors` | B1, B2, B3, B7 |
| Only a strictly better proposal replaces the current one | `core/clearing.rs` `equal_scores_are_broken_by_count_then_oldest_debt`, `r3_the_exact_solver_beats_the_greedy_one` | B8 |
| A settlement whose window has passed can always be finished, by anyone | `core/random.rs` (same test); `core/clearing.rs` `r3_the_exact_solver_beats_the_greedy_one`; `core/claims.rs` `a_retained_claim_cannot_be_sold` | B9 |
| Money retained by an open settlement cannot leave | `core/clearing.rs` `the_retained_debtor_is_frozen_until_the_end`; `core/credit.rs` `repay_is_frozen_while_the_borrower_is_retained`; `core/guarantee.rs` `a_retained_debt_is_not_paid_by_the_fund` | B10 |
| A credit line only covers its creditor, up to what is paid to him | `core/credit.rs` `a_line_only_covers_its_creditor_and_at_most_what_is_paid_to_him`, `a_surplus_repays_the_lender_first_then_the_line_disappears` | B4 |
| Locked money is released in full, to the exact amount | `core/escrow.rs` `release_must_match_exactly_and_can_keep_a_part` | F1, F7 |
| The guarantee fund pays at most the cap for one debtor | `core/guarantee.rs` `the_cap_applies_to_the_total_owed_by_one_debtor` | B6 (payment; the cap is unit-tested only) |
| A new contribution does not absorb earlier losses; losses are shared in proportion | `core/audit.rs` `a_new_contribution_does_not_absorb_earlier_losses`; `core/guarantee.rs` `losses_are_shared_in_proportion_when_members_leave` | unit tests only |

## Who must sign

| Promise | Test | Scenario |
|---|---|---|
| Nobody moves a member's money or signs a debt for them | `core/clearing.rs` `every_actor_must_sign`; `core/signatures.rs` `the_circle_manager_cannot_move_the_money_or_sign_the_debts_of_a_member` | B11 |
| The commerce contract cannot lock money without the payer's signature | `core/signatures.rs` `the_commerce_contract_cannot_lock_money_without_the_payer_signature` | F1 (nominal signature) |
| Only the wired commerce contract can lock, release, hold or release parties, or create order debts; it is set once, by the manager, and anyone can read its address | `core/escrow.rs` `a_direct_call_without_commerce_fails`, `commerce_is_set_once_and_by_the_admin`, `anyone_can_read_the_wired_commerce_address` | unit tests only; `scripts/verify.ts` reads the wired address of each circle |
| A removed member who still owes or is owed cannot be pruned | `core/members.rs` `a_removed_debtor_is_not_pruned_while_the_debt_stands`, `a_removed_creditor_is_not_pruned_while_the_debt_stands` | unit tests only |
| Joining needs the member, inviting and removing need the manager | `core/members.rs` `only_the_admin_invites`; `core/signatures.rs` `joining_and_removing_need_the_right_signature` | B12 |
| Credit lines, claim sales and the fund need the party concerned | `core/credit.rs` `every_actor_must_sign`; `core/claims.rs` `creditor_and_buyer_must_sign`; `core/guarantee.rs` `claim_only_after_due_date_and_grace_by_the_creditor`, `approval_refusals_pay_nothing`; `core/signatures.rs` `reimbursing_the_fund_and_declining_a_line_need_the_member_signature`; `core/audit.rs` `a_contributor_removed_then_pruned_recovers_their_reimbursed_share` (checks the signer of `claim_recovery`) | B5, B6 |
| Every order and pay-by-time action needs its actor | `commerce/audit.rs` `every_actor_must_sign`; `commerce/pay_by_time.rs` `c06_wrong_person` | C6, D1 |
| A beneficiary signs the order that names them | `commerce/audit.rs` `a_beneficiary_must_sign_the_order_that_commits_them` | F7 |
| A staged plan locks nothing without all three signatures | `commerce/works.rs` `f10_without_the_three_signatures_nothing_is_locked` | F10 |

## Building work

| Promise | Test | Scenario |
|---|---|---|
| The price is locked before work starts and paid only after validation | `commerce/works.rs` `f01_normal_path`, `f02_the_owner_validates_alone` | F1, F2 |
| Nobody but the named validator can validate or refuse | `commerce/failures.rs` `d01_fake_validation`, `d02_fraud_then_validation` | D1, D2 |
| The site manager never receives money and cannot be a party | `commerce/audit.rs` `dangerous_terms_are_refused`; `commerce/common` `conserved` | all with a site manager |
| Replacing the site manager takes owner, worker and beneficiaries | `commerce/failures.rs` `d14_unilateral_replacement`; `commerce/audit_works.rs` `changing_the_foreman_also_requires_the_beneficiaries_signature` | F13, D14 |
| `execute` is open to anyone, early or repeated calls change nothing | `commerce/works.rs` `f03_deadline_with_nothing_done`; `commerce/failures.rs` `d04_bot_down`, `d10_too_early_or_twice` | F3, F4, D4, D10 |
| Locked money cannot be taken back by the owner alone | `commerce/failures.rs` `d11_withdrawing_locked_money` | D11 |
| Every blocked situation has a written outcome after the delay | `commerce/failures.rs` `d08_blocked_after_validation`, `d09_foreman_refusal_owner_1000_and_bond_100`, `d09bis_silent_foreman_owner_1000_artisan_takes_back_bond_100` | D8, D9, D9 bis |
| Owner and site manager cannot block for ever | `commerce/audit.rs` `the_foreman_and_the_owner_cannot_block_for_ever` | unit test only |
| Advance plus the highest penalty stays below the price | `commerce/audit_works.rs` `the_advance_always_leaves_something_to_approve_after_the_penalty` | F11, D12 |
| Retention stays held during the warranty and follows the defect rules | `commerce/works.rs` `f08_warranty_retention`; `commerce/failures.rs` `d15_defect_during_the_warranty`, `d15_defect_lifted_or_settled` | F8, D15 |
| A defect only blocks the retention held when it is recorded; nothing is paid twice or left over | `commerce/corners.rs` `a_defect_only_blocks_the_retention_held_when_it_was_recorded`, `an_overdue_defect_and_the_end_of_warranty_settle_in_one_call`, `a_lifted_defect_releases_both_retentions_once`, `an_agreement_on_a_partly_blocked_retention_shares_all_of_it` | unit tests only |
| Lifted reservations have their own contest delay; contested, they stay blocked | `commerce/corners.rs` `a_late_contest_of_lifted_reservations_blocks_them`, `lifted_reservations_left_uncontested_pay_after_their_delay`, `without_a_contest_delay_lifting_reservations_pays_at_once` | unit tests only |
| A removed lender's contribution is only held for the credit drawn on their lines; other contributors keep their share | `core/credit.rs` `a_removed_lender_keeps_only_the_drawn_amount_in_the_fund`, `an_undrawn_accepted_line_does_not_hold_the_contribution` | unit tests only |
| Pay by the time: nothing for a lapsed check-in, pause bounded | `commerce/pay_by_time.rs` `c02_the_artisan_stops_checking_in`, `c05_the_pause_is_bounded_in_total` | C2, C5 |
| Approved work bought on credit becomes a debt that netting settles | `commerce/credit.rs` `the_payment_becomes_a_debt_that_netting_settles`, `a_refused_debt_waits_without_holding_money` | L1, L2 |
| Other people's activity cannot invalidate signatures being collected | `commerce/audit_works.rs` `creations_by_others_change_no_number` | unit test only |

## Promises without a test

| Promise | How to check it |
|---|---|
| No pause switch, no upgrade function, nobody can replace the code | By reading `contracts/*/src`: there is no call to `update_current_contract_wasm` and no such function. |
| The code on testnet is the code of this repository | `scripts/verify.ts` compares the deployed code with `deployments/wasm.json`. Matching it with the sources needs a build with the same toolchain; the `release` workflow records that link ([ops/release.md](../ops/release.md)). |
| The token issuer's freeze and clawback rights | A property of the asset, outside the contracts. Not tested. |
| The solver finds the best settlement | Not promised: the contract checks validity and improvement, not optimality. |

Known limits of the design are listed in the [README](../README.md#known-limits).
