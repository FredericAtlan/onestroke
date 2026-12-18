mod common;

use common::{setup, Setup};
use settlement_core::{Error, Key, Payout};
use soroban_sdk::{testutils::Address as _, vec, Address, BytesN, Vec};

fn refused<T: core::fmt::Debug, E: core::fmt::Debug>(
    r: Result<T, Result<soroban_sdk::Error, E>>,
    e: Error,
) {
    match r {
        Err(Ok(x)) => assert_eq!(
            x,
            soroban_sdk::Error::from_contract_error(e as u32),
            "{e:?}"
        ),
        other => panic!("expected refusal {e:?}, got {other:?}"),
    }
}

/// After due date and grace period of a debt signed now.
const LATE: u64 = 86_401;

fn debt(s: &Setup, debtor: &Address, creditor: &Address, amount: i128) -> u64 {
    let r = BytesN::from_array(&s.env, &[7; 32]);
    s.client().register_debt(debtor, creditor, &amount, &r)
}

/// (fund tokens, remaining dues, claims)
fn fund(s: &Setup) -> (i128, Vec<(u32, i128)>, Vec<u64>) {
    s.env.as_contract(&s.core, || {
        s.env.storage().persistent().get(&Key::Fund).unwrap_or((
            0,
            Vec::new(&s.env),
            Vec::new(&s.env),
        ))
    })
}

/// A member who contributes, a debtor and a creditor, a late and claimed debt.
fn claimed(s: &Setup, contribution: i128, amount: i128) -> (Address, Address, Address, u64) {
    let (donor, a, b) = (s.member(contribution), s.member(1_000_000), s.member(0));
    s.client().contribute(&donor, &contribution);
    let id = debt(s, &a, &b, amount);
    s.wait(LATE);
    s.client().claim_guarantee(&id);
    (donor, a, b, id)
}

/// Tokens held = internal balances + reserves + fund + escrows.
fn conserved(s: &Setup, members: &[&Address], escrow: i128) {
    let balances: i128 = members.iter().map(|a| s.client().member(a).1).sum();
    let reserves: i128 = s.env.as_contract(&s.core, || {
        s.env
            .storage()
            .persistent()
            .get::<_, Vec<settlement_core::Line>>(&Key::Lines)
            .map_or(0, |ls| ls.iter().map(|l| l.reserve).sum())
    });
    assert_eq!(s.balance(&s.core), balances + reserves + fund(s).0 + escrow);
}

#[test]
fn the_fund_pays_in_full_then_is_reimbursed() {
    let s = setup();
    let (donor, a, b, id) = claimed(&s, 500, 300);
    assert_eq!(s.env.auths()[0].0, b);
    let all = [&donor, &a, &b];
    s.client().approve_claim(&id);
    assert_eq!(s.env.auths()[0].0, s.admin);
    assert!(s.client().debts().is_empty());
    assert_eq!(s.client().member(&b).1, 300);
    let m = s.client().member(&a);
    assert_eq!((m.5, m.8), (true, 300));
    assert!(!s.client().can_buy_on_credit(&a));
    assert_eq!(fund(&s), (200, vec![&s.env, (1, 300)], Vec::new(&s.env)));
    conserved(&s, &all, 0);

    let r = BytesN::from_array(&s.env, &[7; 32]);
    refused(
        s.client().try_register_debt(&a, &b, &1, &r),
        Error::Suspended,
    );
    refused(
        s.client().try_offer_line(&donor, &a, &b, &1),
        Error::Suspended,
    );
    refused(s.client().try_reimburse(&a, &0), Error::BadAmount);
    refused(s.client().try_reimburse(&a, &301), Error::BadAmount);
    refused(s.client().try_reimburse(&donor, &1), Error::BadState);

    s.client().reimburse(&a, &100);
    assert_eq!(s.env.auths()[0].0, a);
    assert!(s.client().member(&a).5);
    conserved(&s, &all, 0);
    s.client().reimburse(&a, &200);
    assert!(!s.client().member(&a).5);
    assert!(s.client().can_buy_on_credit(&a));
    assert_eq!(fund(&s), (500, Vec::new(&s.env), Vec::new(&s.env)));
    assert_eq!(s.balance(&a), 1_000_000 - 300);
    refused(s.client().try_reimburse(&a, &1), Error::BadState);
    conserved(&s, &all, 0);
}

#[test]
fn claim_only_after_due_date_and_grace_by_the_creditor() {
    let s = setup();
    let (a, b) = (s.member(0), s.member(0));
    let id = debt(&s, &a, &b, 10);
    refused(s.client().try_claim_guarantee(&99), Error::BadState);
    s.wait(86_400);
    refused(s.client().try_claim_guarantee(&id), Error::TooEarly);
    s.wait(1);
    s.env.set_auths(&[]);
    assert!(s.client().try_claim_guarantee(&id).is_err());
    s.env.mock_all_auths();
    s.client().claim_guarantee(&id);
    refused(s.client().try_claim_guarantee(&id), Error::AlreadySet);
}

#[test]
fn approval_refusals_pay_nothing() {
    let s = setup();
    let (donor, a, b) = (s.member(100), s.member(0), s.member(0));
    s.client().contribute(&donor, &100);
    let id = debt(&s, &a, &b, 101);
    s.wait(LATE);
    refused(s.client().try_approve_claim(&id), Error::BadState); // not claimed
    s.client().claim_guarantee(&id);
    s.env.set_auths(&[]);
    assert!(s.client().try_approve_claim(&id).is_err());
    s.env.mock_all_auths();
    // The whole debt or nothing.
    refused(s.client().try_approve_claim(&id), Error::Insufficient);
    assert_eq!(fund(&s).0, 100);
    assert_eq!(s.client().debts().len(), 1);
    assert!(!s.client().member(&a).5);
}

#[test]
fn the_cap_applies_to_the_total_owed_by_one_debtor() {
    let s = setup();
    let (donor, a, b) = (s.member(300_000), s.member(100_000), s.member(0));
    s.client().contribute(&donor, &300_000);
    let first = debt(&s, &a, &b, 60_000);
    let second = debt(&s, &a, &b, 40_001);
    let third = debt(&s, &a, &b, 40_000);
    s.wait(LATE);
    for id in [first, second, third] {
        s.client().claim_guarantee(&id);
    }
    s.client().approve_claim(&first);
    refused(s.client().try_approve_claim(&second), Error::Quota);
    s.client().approve_claim(&third); // exactly the cap
    assert_eq!(fund(&s).1, vec![&s.env, (1, 100_000)]);
    refused(s.client().try_approve_claim(&second), Error::Quota);
    s.client().reimburse(&a, &1);
    refused(s.client().try_approve_claim(&second), Error::Quota);
    s.client().reimburse(&a, &40_000);
    s.client().approve_claim(&second);
}

#[test]
fn a_ceded_claim_loses_the_coverage() {
    let s = setup();
    let (_, a, _, id) = claimed(&s, 500, 100);
    let f = s.member(10);
    s.client().offer_claim(&id, &10);
    s.client().buy_claim(&id, &f, &10);
    refused(s.client().try_claim_guarantee(&id), Error::NotAllowed);
    refused(s.client().try_approve_claim(&id), Error::NotAllowed);
    assert_eq!(fund(&s).0, 500);
    assert!(!s.client().member(&a).5);
}

#[test]
fn a_retained_debt_is_not_paid_by_the_fund() {
    let s = setup();
    let (_, a, b, id) = claimed(&s, 500, 100);
    let n = s.client().close_round(&b);
    refused(s.client().try_approve_claim(&id), Error::Frozen);
    s.client().deposit(&a, &100);
    s.wait(121);
    s.client().finalize(&n);
    s.wait(180);
    s.client().close_round(&b);
    refused(s.client().try_approve_claim(&id), Error::BadState); // settled in the meantime
}

/// What the refusal avoids: a retained debt withdrawn during the window.
#[test]
fn removing_a_retained_debt_would_block_the_period_forever() {
    let s = setup();
    let (a, b, c) = (s.member(0), s.member(0), s.member(0));
    debt(&s, &a, &b, 10);
    debt(&s, &b, &a, 10);
    debt(&s, &c, &a, 100);
    let n = s.client().close_round(&a);
    s.client().propose(&a, &n, &0b011);
    s.env.as_contract(&s.core, || {
        let store = s.env.storage().persistent();
        let mut ds: Vec<settlement_core::Debt> = store.get(&Key::Debts).unwrap();
        ds.remove(1);
        store.set(&Key::Debts, &ds);
    });
    s.wait(121);
    refused(s.client().try_finalize(&n), Error::Insolvent);
    assert!(s.client().round().is_some());
}

#[test]
fn contribute_refusals() {
    let s = setup();
    let a = s.member(10);
    refused(s.client().try_contribute(&a, &0), Error::BadAmount);
    refused(s.client().try_contribute(&a, &-1), Error::BadAmount);
    refused(
        s.client().try_contribute(&Address::generate(&s.env), &1),
        Error::NotMember,
    );
    assert!(s.client().try_contribute(&a, &11).is_err());
    s.env.set_auths(&[]);
    assert!(s.client().try_contribute(&a, &1).is_err());
    s.env.mock_all_auths();
    s.client().remove_member(&a);
    refused(s.client().try_contribute(&a, &1), Error::NotMember);
}

#[test]
fn take_back_needs_a_removed_member_with_nothing_open() {
    let s = setup();
    let (a, b, c) = (s.member(100), s.member(100), s.member(0));
    s.client().contribute(&a, &50);
    refused(s.client().try_take_back(&a), Error::BadState); // still a member
    let id = debt(&s, &a, &b, 10);
    let line = s.client().offer_line(&a, &c, &b, &5);
    let commerce = Address::generate(&s.env);
    s.client().set_commerce(&commerce);
    s.client().lock(&1, &a, &7);
    s.client().remove_member(&a);

    refused(s.client().try_take_back(&a), Error::BadState); // debt, line, escrow
    s.client().cancel_debt(&id);
    refused(s.client().try_take_back(&a), Error::BadState); // line, escrow
    s.client().close_line(&line);
    refused(s.client().try_take_back(&a), Error::BadState); // escrow
    conserved(&s, &[&a, &b, &c], 7);
    s.client().release(
        &1,
        &vec![
            &s.env,
            Payout {
                to: a.clone(),
                amount: 7,
            },
        ],
    );

    s.env.set_auths(&[]);
    assert!(s.client().try_take_back(&a).is_err());
    s.env.mock_all_auths();
    s.client().take_back(&a);
    let m = s.client().member(&a);
    assert_eq!((m.1, m.4), (62, 0));
    refused(s.client().try_take_back(&a), Error::BadState);
    conserved(&s, &[&a, &b, &c], 0);
}

#[test]
fn a_debtor_of_the_fund_cannot_take_back_his_contribution() {
    let s = setup();
    let (_, a, _, id) = claimed(&s, 500, 300);
    s.client().contribute(&a, &50);
    s.client().approve_claim(&id);
    s.client().remove_member(&a);
    refused(s.client().try_take_back(&a), Error::BadState);
    refused(s.client().try_prune(&a), Error::BadState);
    s.client().reimburse(&a, &300); // a removed member still reimburses
    s.client().take_back(&a);
    assert_eq!(s.client().member(&a).1, 50);
}

#[test]
fn losses_are_shared_in_proportion_when_members_leave() {
    let s = setup();
    let (x, y, a, b) = (s.member(300), s.member(100), s.member(0), s.member(0));
    s.client().contribute(&x, &300);
    s.client().contribute(&y, &100);
    let id = debt(&s, &a, &b, 200);
    s.wait(LATE);
    s.client().claim_guarantee(&id);
    s.client().approve_claim(&id);
    s.client().remove_member(&x);
    s.client().remove_member(&y);
    s.client().take_back(&x);
    s.client().take_back(&y);
    assert_eq!(
        (s.client().member(&x).1, s.client().member(&y).1),
        (150, 50)
    );
    assert_eq!(fund(&s).0, 0);
    conserved(&s, &[&x, &y, &a, &b], 0);
}

#[test]
fn tokens_match_balances_reserves_fund_and_escrow() {
    let s = setup();
    let (a, b, f) = (s.member(1_000), s.member(0), s.member(1_000));
    let all = [&a, &b, &f];
    let commerce = Address::generate(&s.env);
    s.client().set_commerce(&commerce);
    s.client().contribute(&f, &400);
    s.client().deposit(&a, &100);
    s.client().lock(&1, &a, &70);
    s.client().offer_line(&f, &a, &b, &60);
    conserved(&s, &all, 70);
    let sold = debt(&s, &a, &b, 80);
    s.client().offer_claim(&sold, &75);
    s.client().buy_claim(&sold, &f, &75);
    let unpaid = debt(&s, &a, &b, 250);
    s.wait(LATE);
    s.client().claim_guarantee(&unpaid);
    s.client().approve_claim(&unpaid);
    conserved(&s, &all, 70);
    s.client().reimburse(&a, &250);
    conserved(&s, &all, 70);
}
