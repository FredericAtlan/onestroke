mod common;

use common::{setup, Setup};
use settlement_core::{Debt, Error, Key};
use soroban_sdk::{
    testutils::{Address as _, Events as _},
    Address, BytesN, Vec,
};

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

fn debt(s: &Setup, debtor: &Address, creditor: &Address, amount: i128) -> u64 {
    let r = BytesN::from_array(&s.env, &[7; 32]);
    s.client().register_debt(debtor, creditor, &amount, &r)
}

fn edit_debts(s: &Setup, f: impl FnOnce(&mut Vec<Debt>)) {
    s.env.as_contract(&s.core, || {
        let store = s.env.storage().persistent();
        let mut ds: Vec<Debt> = store.get(&Key::Debts).unwrap();
        f(&mut ds);
        store.set(&Key::Debts, &ds);
    });
}

#[test]
fn a_financer_buys_a_claim_and_is_paid_by_clearing() {
    let s = setup();
    let (a, b, f) = (s.member(100), s.member(0), s.member(500));
    let id = debt(&s, &a, &b, 100);
    s.client().offer_claim(&id, &90);
    assert_eq!(s.env.auths()[0].0, b);
    s.client().buy_claim(&id, &f, &90);
    assert_eq!(s.env.auths()[0].0, f);
    assert_eq!(
        s.env
            .events()
            .all()
            .filter_by_contract(&s.core)
            .events()
            .len(),
        1
    );

    let d = s.client().debts().get_unchecked(0);
    assert_eq!((d.creditor, d.ceded, d.asking_price), (2, true, 0));
    assert_eq!(s.client().member(&b).1, 90);
    assert_eq!(s.balance(&f), 410);
    assert_eq!(s.balance(&s.core), 90);

    s.client().deposit(&a, &100);
    s.client().close_round(&a);
    assert_eq!(s.client().member(&f).1, 100);
    assert_eq!(s.client().member(&a).1, 0);
    assert_eq!(s.balance(&s.core), 190);
}

#[test]
fn offer_and_buy_refusals() {
    let s = setup();
    let (a, b, f) = (s.member(0), s.member(0), s.member(100));
    let id = debt(&s, &a, &b, 100);
    let stranger = Address::generate(&s.env);

    refused(s.client().try_offer_claim(&99, &10), Error::BadState);
    refused(s.client().try_offer_claim(&id, &-1), Error::BadAmount);
    refused(
        s.client().try_offer_claim(&id, &1_000_000_001),
        Error::BadAmount,
    );
    refused(s.client().try_buy_claim(&id, &f, &10), Error::BadState);

    s.client().offer_claim(&id, &80);
    refused(s.client().try_buy_claim(&id, &f, &79), Error::Mismatch);
    refused(s.client().try_buy_claim(&id, &f, &81), Error::Mismatch);
    refused(s.client().try_buy_claim(&id, &a, &80), Error::NotAllowed);
    refused(s.client().try_buy_claim(&id, &b, &80), Error::NotAllowed);
    refused(
        s.client().try_buy_claim(&id, &stranger, &80),
        Error::NotMember,
    );
    let poor = s.member(79);
    assert!(s.client().try_buy_claim(&id, &poor, &80).is_err());
    s.client().remove_member(&f);
    refused(s.client().try_buy_claim(&id, &f, &80), Error::NotMember);

    // A zero price withdraws the offer.
    s.client().offer_claim(&id, &0);
    let g = s.member(100);
    refused(s.client().try_buy_claim(&id, &g, &80), Error::BadState);
    refused(s.client().try_buy_claim(&id, &g, &0), Error::BadState);
    assert_eq!(s.balance(&s.core), 0);
    assert!(!s.client().debts().get_unchecked(0).ceded);
}

#[test]
fn creditor_and_buyer_must_sign() {
    let s = setup();
    let (a, b, f) = (s.member(0), s.member(0), s.member(100));
    let id = debt(&s, &a, &b, 100);
    s.env.set_auths(&[]);
    assert!(s.client().try_offer_claim(&id, &50).is_err());
    s.env.mock_all_auths();
    s.client().offer_claim(&id, &50);
    s.env.set_auths(&[]);
    assert!(s.client().try_buy_claim(&id, &f, &50).is_err());
}

/// A owes 10 to B, B owes 10 to A, C owes 100 without a penny: the round stays open and
/// the best proposal is the A-B cycle.
fn open_round(s: &Setup) -> (u32, u64, Address) {
    let (a, b, c, f) = (s.member(0), s.member(0), s.member(0), s.member(100));
    debt(s, &a, &b, 10);
    let back = debt(s, &b, &a, 10);
    debt(s, &c, &a, 100);
    s.client().offer_claim(&back, &5);
    let n = s.client().close_round(&a);
    s.client().propose(&f, &n, &0b011);
    (n, back, f)
}

#[test]
fn a_retained_claim_cannot_be_sold() {
    let s = setup();
    let (n, back, f) = open_round(&s);
    refused(s.client().try_buy_claim(&back, &f, &5), Error::Frozen);
    s.wait(121);
    s.client().finalize(&n);
}

/// What the refusal avoids: creditor changed after the proposal, `finalize` fails on
/// every call and the round never closes again.
#[test]
fn changing_the_creditor_of_a_retained_debt_would_block_the_period_forever() {
    let s = setup();
    let (n, _, _) = open_round(&s);
    edit_debts(&s, |ds| {
        let mut d = ds.get_unchecked(1);
        d.creditor = 3;
        ds.set(1, d);
    });
    s.wait(121);
    refused(s.client().try_finalize(&n), Error::Insolvent);
    s.wait(1_000_000);
    refused(s.client().try_finalize(&n), Error::Insolvent);
    assert!(s.client().round().is_some());
}

#[test]
fn a_debt_outside_the_round_can_be_sold_during_the_window() {
    let s = setup();
    let (n, _, f) = open_round(&s);
    let (x, y) = (s.member(0), s.member(0));
    let later = debt(&s, &x, &y, 20);
    s.client().offer_claim(&later, &15);
    s.client().buy_claim(&later, &f, &15);
    s.wait(121);
    s.client().finalize(&n);
}
