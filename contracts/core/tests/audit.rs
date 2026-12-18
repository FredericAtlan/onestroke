//! Non-regression of the flaws found in the audit: each test passes when the flaw is closed.
mod common;

use common::{config, setup, Setup};
use settlement_core::{Error, Line};
use soroban_sdk::{testutils::Address as _, token::StellarAssetClient, Address, BytesN};

const DAY: u64 = 86_400;

fn debt(s: &Setup, from: &Address, to: &Address, amount: i128) -> u64 {
    s.client()
        .register_debt(from, to, &amount, &BytesN::from_array(&s.env, &[7; 32]))
}

fn is_err<T, E>(r: Result<T, Result<soroban_sdk::Error, E>>, e: Error) -> bool {
    matches!(r, Err(Ok(x)) if x == soroban_sdk::Error::from_contract_error(e as u32))
}

fn bal(s: &Setup, who: &Address) -> i128 {
    s.client().member(who).1
}

/// Rounds chained without paying anything.
fn spin(s: &Setup, caller: &Address, rounds: u32) {
    for _ in 0..rounds {
        if s.client().debts().is_empty() {
            return;
        }
        s.wait(180);
        let n = s.client().close_round(caller);
        s.wait(121);
        s.client().finalize(&n);
    }
}

/// A debt of `amount` paid by the fund. Returns (debtor, creditor).
fn defaulted(s: &Setup, amount: i128) -> (Address, Address) {
    let (debtor, creditor) = (s.member(0), s.member(0));
    let id = debt(s, &debtor, &creditor, amount);
    s.wait(DAY + 1);
    s.client().claim_guarantee(&id);
    s.client().approve_claim(&id);
    (debtor, creditor)
}

fn pay_back(s: &Setup, debtor: &Address, amount: i128) {
    StellarAssetClient::new(&s.env, &s.token).mint(debtor, &amount);
    s.client().reimburse(debtor, &amount);
}

fn leave(s: &Setup, who: &Address) {
    s.client().remove_member(who);
    s.client().take_back(who);
}

#[test]
fn chained_rounds_do_not_erase_a_debt_before_the_fund() {
    let s = setup();
    let debtor = s.member(0);
    let creditor = s.member(0);
    let id = debt(&s, &debtor, &creditor, 500);
    spin(&s, &debtor, 13);
    assert_eq!(s.client().debts().len(), 1);
    s.wait(DAY);
    s.client().claim_guarantee(&id);
    // Claimed: it no longer expires, even well after the 30 days.
    s.wait(40 * DAY);
    spin(&s, &debtor, 1);
    assert_eq!(s.client().debts().len(), 1);
}

#[test]
fn an_old_unclaimed_debt_expires_after_30_days() {
    let s = setup();
    let debtor = s.member(0);
    let creditor = s.member(0);
    debt(&s, &debtor, &creditor, 500);
    spin(&s, &debtor, 13);
    s.wait(30 * DAY);
    spin(&s, &debtor, 1);
    assert!(s.client().debts().is_empty());
}

#[test]
fn an_unaccepted_line_blocks_neither_take_back_nor_prune() {
    let s = setup();
    let victim = s.member(10_000);
    let attacker = s.member(2);
    let third = s.member(0);
    s.client().contribute(&victim, &10_000);
    s.client().offer_line(&attacker, &victim, &third, &1);
    leave(&s, &victim);
    assert_eq!(bal(&s, &victim), 10_000);
    assert_eq!(bal(&s, &attacker), 1);
    s.client().withdraw(&victim, &10_000);

    let other = s.member(0);
    s.client().offer_line(&attacker, &third, &other, &1);
    s.client().remove_member(&other);
    s.client().prune(&other);
    assert_eq!(bal(&s, &attacker), 2);
    assert!(s.client().lines().is_empty());
}

#[test]
fn an_accepted_never_drawn_line_does_not_hold_a_removed_member_contribution() {
    let s = setup();
    let victim = s.member(100);
    let lender = s.member(1);
    let third = s.member(0);
    s.client().contribute(&victim, &100);
    let id = s.client().offer_line(&lender, &victim, &third, &1);
    s.client().accept_line(&id);
    leave(&s, &victim);
    assert_eq!((bal(&s, &victim), bal(&s, &lender)), (100, 1));
}

#[test]
fn the_borrower_declines_a_line_and_the_lender_is_repaid() {
    let s = setup();
    let lender = s.member(20);
    let (b, c) = (s.member(0), s.member(0));
    let id = s.client().offer_line(&lender, &b, &c, &10);
    s.client().decline_line(&id);
    assert_eq!(s.env.auths()[0].0, b);
    assert_eq!(bal(&s, &lender), 10);
    assert!(s.client().lines().is_empty());
    let id = s.client().offer_line(&lender, &b, &c, &10);
    s.client().accept_line(&id);
    assert!(is_err(s.client().try_decline_line(&id), Error::BadState));
}

#[test]
fn a_circle_full_of_unaccepted_lines_lets_a_new_offer_in() {
    let s = setup();
    let others: std::vec::Vec<Address> = (0..16).map(|_| s.member(0)).collect();
    let lenders: std::vec::Vec<Address> = (0..8).map(|_| s.member(5)).collect();
    for i in 0..32usize {
        s.client()
            .offer_line(&lenders[i / 4], &others[i / 4], &others[8 + i % 4], &1);
    }
    assert!(is_err(
        s.client()
            .try_offer_line(&lenders[0], &others[15], &others[0], &1),
        Error::Quota
    ));
    let lender = s.member(10_000);
    let (b, c) = (s.member(0), s.member(0));
    s.client().offer_line(&lender, &b, &c, &10_000);
    let lines: soroban_sdk::Vec<Line> = s.client().lines();
    assert_eq!(lines.len(), 32);
    // The oldest offer is gone, its lender repaid.
    assert_eq!(bal(&s, &lenders[0]), 1);
}

#[test]
fn a_new_contribution_does_not_absorb_earlier_losses() {
    let s = setup();
    let early = s.member(1_000);
    s.client().contribute(&early, &1_000);
    let (debtor, _) = defaulted(&s, 1_000); // the pot is empty
    let newcomer = s.member(1_000);
    s.client().contribute(&newcomer, &1_000);
    assert_eq!(s.client().member(&newcomer).4, 1_000);
    assert_eq!(s.client().member(&early).4, 0);
    // The reimbursement goes back to the one who lost.
    pay_back(&s, &debtor, 400);
    pay_back(&s, &debtor, 600);
    assert_eq!(s.client().member(&early).4, 1_000);
    leave(&s, &early);
    leave(&s, &newcomer);
    assert_eq!((bal(&s, &early), bal(&s, &newcomer)), (1_000, 1_000));
    assert_eq!(s.client().fund().0, 0);
}

#[test]
fn a_contributor_removed_then_pruned_recovers_their_reimbursed_share() {
    let s = setup();
    let (x, y, z) = (s.member(100), s.member(100), s.member(100));
    for m in [&x, &y, &z] {
        s.client().contribute(m, &100);
    }
    let (debtor, _) = defaulted(&s, 100);
    // Rounding: the shares taken add up exactly to the amount paid.
    let parts: std::vec::Vec<i128> = [&x, &y, &z]
        .iter()
        .map(|m| s.client().member(m).4)
        .collect();
    assert_eq!(parts.iter().sum::<i128>(), 200);
    leave(&s, &x); // removed: reimbursed on their balance
    leave(&s, &y);
    let held = bal(&s, &y);
    s.client().withdraw(&y, &held);
    s.client().prune(&y); // purged: share kept in their name
    pay_back(&s, &debtor, 100);
    let lost = |i: usize| 100 - parts[i];
    assert_eq!(bal(&s, &x), 100);
    assert_eq!(s.client().member(&z).4, 100);
    let wallet = s.balance(&y);
    s.client().claim_recovery(&y);
    assert_eq!(s.env.auths()[0].0, y);
    assert_eq!(s.balance(&y) - wallet, lost(1));
    assert!(is_err(s.client().try_claim_recovery(&y), Error::BadState));
    // Tokens held = internal balances + pot.
    let inside: i128 = s.client().members().iter().map(|m| m.1).sum();
    assert_eq!(s.balance(&s.core), inside + s.client().fund().0);
}

#[test]
fn fund_worst_case_64_contributors_including_pruned_accounts() {
    fund_worst_case(&setup());
}

/// Real cost, on the WASM: `stellar contract build` then
/// `cargo test -p settlement-core --test audit -- --ignored --nocapture`.
#[test]
#[ignore]
fn fund_worst_case_wasm() {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../target/wasm32v1-none/release/settlement_core.wasm"
    );
    let wasm = std::fs::read(path).expect("run first: stellar contract build");
    let mut s = setup();
    s.core = s
        .env
        .register(wasm.as_slice(), (s.admin.clone(), config(&s.env, &s.token)));
    fund_worst_case(&s);
}

fn fund_worst_case(s: &Setup) {
    let donors: std::vec::Vec<Address> = (0..62).map(|_| s.member(100)).collect();
    for d in &donors {
        s.client().contribute(d, &100);
    }
    let (debtor, creditor) = (s.member(0), s.member(0));
    let id = debt(s, &debtor, &creditor, 6_200);
    s.wait(DAY + 1);
    s.client().claim_guarantee(&id);
    s.env.cost_estimate().disable_resource_limits();
    s.client().approve_claim(&id);
    let approve = s.env.cost_estimate().resources();
    for d in &donors[..31] {
        s.client().remove_member(d);
        s.client().prune(d);
    }
    pay_back(s, &debtor, 6_200);
    let back = s.env.cost_estimate().resources();
    for r in [approve, back] {
        println!(
            "{} instructions, {} entries written",
            r.instructions, r.write_entries
        );
        assert!(r.instructions < 100_000_000 && r.write_entries < 20);
    }
}

#[test]
fn a_prune_then_a_reinvitation_keep_the_record() {
    let s = setup();
    let giver = s.member(1_000);
    s.client().contribute(&giver, &1_000);
    let (debtor, _) = defaulted(&s, 500);
    pay_back(&s, &debtor, 500);
    s.client().remove_member(&debtor);
    s.client().prune(&debtor);
    s.client().invite(&debtor);
    assert_eq!(s.client().member(&debtor).8, 500);
}

#[test]
fn typed_in_debts_leave_16_slots_to_commerce() {
    let s = setup();
    let m: std::vec::Vec<Address> = (0..7).map(|_| s.member(0)).collect();
    for i in 0..48usize {
        debt(&s, &m[i / 8], &m[6], 1);
    }
    let r = BytesN::from_array(&s.env, &[0; 32]);
    assert!(is_err(
        s.client().try_register_debt(&m[6], &m[0], &1, &r),
        Error::Full
    ));
    s.client().set_commerce(&Address::generate(&s.env));
    // Quota of typed-in debts reached: the order debt still goes through.
    s.client().add_debt(&m[0], &m[1], &1_000, &0, &0, &r);
    for _ in 0..7 {
        s.client().add_debt(&m[0], &m[1], &1, &0, &0, &r);
    }
    assert!(is_err(
        s.client().try_add_debt(&m[0], &m[1], &1, &0, &0, &r),
        Error::Quota
    ));
    // The commerce quota is per pair: another seller is not hampered.
    s.client().add_debt(&m[0], &m[2], &1, &0, &0, &r);
}

/// Known limit, stated in the README: the payment record counts payments without money.
#[test]
fn known_limit_two_penniless_accounts_inflate_their_record() {
    let s = setup();
    let a = s.member(0);
    let b = s.member(0);
    debt(&s, &a, &b, 1_000_000_000);
    debt(&s, &b, &a, 1_000_000_000);
    s.client().close_round(&a);
    assert_eq!(s.client().member(&a).6, 1_000_000_000);
}
