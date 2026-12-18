mod common;

use common::{setup, Setup};
use settlement_core::{Error, Key, Line, Member};
use soroban_sdk::{testutils::Address as _, Address, BytesN, Vec};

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

fn debt(s: &Setup, from: &Address, to: &Address, amount: i128) -> u64 {
    s.client()
        .register_debt(from, to, &amount, &BytesN::from_array(&s.env, &[7; 32]))
}

fn lines(s: &Setup) -> std::vec::Vec<Line> {
    s.env.as_contract(&s.core, || {
        let v: Option<Vec<Line>> = s.env.storage().persistent().get(&Key::Lines);
        v.map_or_else(Default::default, |v| v.iter().collect())
    })
}

fn bal(s: &Setup, who: &Address) -> i128 {
    s.client().member(who).1
}

/// Tokens held = internal balances + credit reserves.
fn conserved(s: &Setup, m: &[Address]) {
    let inside: i128 = m.iter().map(|a| bal(s, a)).sum();
    let reserves: i128 = lines(s).iter().map(|l| l.reserve).sum();
    assert_eq!(s.balance(&s.core), inside + reserves);
}

/// The pilot case with its financer (last in the list), before closing.
fn pilot(s: &Setup) -> std::vec::Vec<Address> {
    let m: std::vec::Vec<Address> = [10_000, 1_000, 0, 0, 0, 6_000]
        .iter()
        .map(|&w| s.member(w))
        .collect();
    s.client().deposit(&m[0], &10_000);
    s.client().deposit(&m[1], &1_000);
    for (d, c, a) in [
        (0, 1, 9_000),
        (0, 2, 6_000),
        (2, 3, 6_000),
        (3, 4, 6_000),
        (4, 0, 4_000),
        (1, 3, 15_000),
    ] {
        debt(s, &m[d], &m[c], a);
    }
    m
}

#[test]
fn r4_two_credit_lines_settle_the_six_invoices() {
    let s = setup();
    let m = pilot(&s);
    let a = s.client().offer_line(&m[5], &m[0], &m[2], &1_000);
    assert_eq!(s.env.auths()[0].0, m[5]);
    let b = s.client().offer_line(&m[5], &m[1], &m[3], &5_000);
    s.client().accept_line(&a);
    assert_eq!(s.env.auths()[0].0, m[0]);
    s.client().accept_line(&b);
    conserved(&s, &m);
    s.client().close_round(&m[0]);
    assert!(s.client().round().is_none());
    assert!(s.client().debts().is_empty());
    let after: std::vec::Vec<i128> = m.iter().map(|a| bal(&s, a)).collect();
    // Joinery, wholesaler, timber merchant, haulier, workshop, financer.
    assert_eq!(after, [0, 0, 0, 15_000, 2_000, 0]);
    assert_eq!(s.client().last_settlement().unwrap().mask, 0b111111);
    let owed: std::vec::Vec<(i128, i128)> =
        lines(&s).iter().map(|l| (l.reserve, l.drawn)).collect();
    assert_eq!(owed, [(0, 1_000), (0, 5_000)]);
    conserved(&s, &m);
    refused(s.client().try_withdraw(&m[0], &1), Error::CreditOwed);
    refused(s.client().try_close_line(&a), Error::BadState);
}

#[test]
fn a_surplus_repays_the_lender_first_then_the_line_disappears() {
    let s = setup();
    let m = pilot(&s);
    let a = s.client().offer_line(&m[5], &m[0], &m[2], &1_000);
    let b = s.client().offer_line(&m[5], &m[1], &m[3], &5_000);
    s.client().accept_line(&a);
    s.client().accept_line(&b);
    s.client().close_round(&m[0]);
    s.wait(180);
    // The haulier (15,000) pays 3,000 to the wholesaler and 400 to the joinery.
    debt(&s, &m[3], &m[1], 3_000);
    debt(&s, &m[3], &m[0], 400);
    s.client().close_round(&m[0]);
    assert_eq!(
        (bal(&s, &m[0]), bal(&s, &m[1]), bal(&s, &m[5])),
        (0, 0, 3_400)
    );
    let owed: std::vec::Vec<i128> = lines(&s).iter().map(|l| l.drawn).collect();
    assert_eq!(owed, [600, 2_000]);
    conserved(&s, &m);
    // Manual repayment of the rest.
    s.client().deposit(&mint(&s, &m[0], 600), &600);
    refused(s.client().try_repay(&a, &601), Error::BadAmount);
    refused(s.client().try_repay(&a, &0), Error::BadAmount);
    s.client().repay(&a, &600);
    assert_eq!(s.env.auths()[0].0, m[0]);
    assert_eq!(lines(&s).len(), 1);
    assert_eq!(bal(&s, &m[5]), 4_000);
    refused(s.client().try_repay(&a, &1), Error::BadLine);
    refused(s.client().try_repay(&b, &1), Error::Insufficient);
    conserved(&s, &m);
}

fn mint(s: &Setup, who: &Address, amount: i128) -> Address {
    soroban_sdk::token::StellarAssetClient::new(&s.env, &s.token).mint(who, &amount);
    who.clone()
}

#[test]
fn a_line_only_covers_its_creditor_and_at_most_what_is_paid_to_him() {
    let s = setup();
    let lender = s.member(100);
    let (b, x, y) = (s.member(0), s.member(0), s.member(0));
    let m = [lender.clone(), b.clone(), x.clone(), y.clone()];
    let id = s.client().offer_line(&lender, &b, &x, &100);
    s.client().accept_line(&id);
    debt(&s, &b, &y, 40);
    debt(&s, &b, &x, 30);
    let n = s.client().close_round(&b);
    refused(s.client().try_propose(&y, &n, &0b01), Error::Insolvent);
    refused(s.client().try_propose(&y, &n, &0b11), Error::Insolvent);
    s.client().propose(&y, &n, &0b10);
    s.wait(121);
    s.client().finalize(&n);
    assert_eq!((bal(&s, &x), bal(&s, &y), bal(&s, &b)), (30, 0, 0));
    assert_eq!((lines(&s)[0].reserve, lines(&s)[0].drawn), (70, 30));
    conserved(&s, &m);
    // The rest of the reserve goes back to the lender; the credit debt remains.
    s.client().close_line(&id);
    assert_eq!(s.env.auths()[0].0, lender);
    assert_eq!(bal(&s, &lender), 70);
    assert_eq!((lines(&s)[0].reserve, lines(&s)[0].drawn), (0, 30));
    conserved(&s, &m);
}

#[test]
fn a_line_not_accepted_before_the_close_does_not_count_and_the_debtor_is_frozen() {
    let s = setup();
    let lender = s.member(50);
    let (b, x) = (s.member(0), s.member(0));
    let id = s.client().offer_line(&lender, &b, &x, &50);
    debt(&s, &b, &x, 30);
    let n = s.client().close_round(&b);
    s.client().accept_line(&id);
    refused(s.client().try_propose(&x, &n, &1), Error::Insolvent);
    refused(s.client().try_close_line(&id), Error::Frozen);
    s.wait(121);
    s.client().finalize(&n);
    s.wait(180);
    s.client().close_round(&b);
    assert_eq!(bal(&s, &x), 30);
}

#[test]
fn repay_is_frozen_while_the_borrower_is_retained() {
    let s = setup();
    let lender = s.member(50);
    let (b, x) = (s.member(0), s.member(0));
    let id = s.client().offer_line(&lender, &b, &x, &50);
    s.client().accept_line(&id);
    debt(&s, &b, &x, 30);
    s.client().close_round(&b);
    s.wait(180);
    s.client().deposit(&mint(&s, &b, 10), &10);
    debt(&s, &b, &x, 100);
    s.client().close_round(&b);
    refused(s.client().try_repay(&id, &10), Error::Frozen);
    refused(s.client().try_close_line(&id), Error::Frozen);
}

#[test]
fn offer_and_accept_refusals() {
    let s = setup();
    let lender = s.member(1_000);
    let (b, x) = (s.member(0), s.member(0));
    let stranger = Address::generate(&s.env);
    let c = s.client();
    refused(
        c.try_offer_line(&lender, &lender, &x, &10),
        Error::NotAllowed,
    );
    refused(c.try_offer_line(&lender, &b, &b, &10), Error::NotAllowed);
    refused(c.try_offer_line(&stranger, &b, &x, &10), Error::NotMember);
    refused(
        c.try_offer_line(&lender, &b, &stranger, &10),
        Error::NotMember,
    );
    refused(c.try_offer_line(&lender, &b, &x, &0), Error::BadAmount);
    assert!(c.try_offer_line(&lender, &b, &x, &1_001).is_err()); // wallet
    let id = c.offer_line(&lender, &b, &x, &10);
    refused(c.try_offer_line(&lender, &b, &x, &10), Error::AlreadySet);
    for _ in 0..3 {
        c.offer_line(&lender, &b, &s.member(0), &10);
    }
    refused(
        c.try_offer_line(&lender, &b, &s.member(0), &10),
        Error::Quota,
    );
    refused(c.try_accept_line(&999), Error::BadLine);
    refused(c.try_close_line(&999), Error::BadLine);
    c.accept_line(&id);
    refused(c.try_accept_line(&id), Error::BadState);
    // A line withdrawn in full disappears.
    c.close_line(&id);
    assert_eq!(lines(&s).len(), 3);
    assert_eq!(bal(&s, &lender), 10);

    // A debtor for whom the fund has paid can no longer borrow.
    s.env.as_contract(&s.core, || {
        let store = s.env.storage().persistent();
        let mut ms: Vec<Member> = store.get(&Key::Members).unwrap();
        let mut m = ms.get_unchecked(1);
        m.5 = true;
        ms.set(1, m);
        store.set(&Key::Members, &ms);
    });
    refused(
        s.client().try_offer_line(&lender, &b, &x, &10),
        Error::Suspended,
    );
    let pending = lines(&s)[0].id;
    refused(s.client().try_accept_line(&pending), Error::Suspended);
}

#[test]
fn every_actor_must_sign() {
    let s = setup();
    let lender = s.member(100);
    let (b, x) = (s.member(0), s.member(0));
    let offered = s.client().offer_line(&lender, &b, &x, &10);
    s.env.set_auths(&[]);
    assert!(s.client().try_offer_line(&lender, &x, &b, &10).is_err());
    assert!(s.client().try_accept_line(&offered).is_err());
    assert!(s.client().try_close_line(&offered).is_err());
    assert!(s.client().try_repay(&offered, &1).is_err());
}

/// A removed lender takes back at once what does not cover drawn credit, the rest once repaid,
/// and the other contributors keep their whole share.
#[test]
fn a_removed_lender_keeps_only_the_drawn_amount_in_the_fund() {
    let s = setup();
    let (lender, borrower, creditor) = (s.member(1_000), s.member(100), s.member(0));
    let other = s.member(300);
    s.client().contribute(&lender, &500);
    s.client().contribute(&other, &300);
    let id = s.client().offer_line(&lender, &borrower, &creditor, &100);
    s.client().accept_line(&id);
    debt(&s, &borrower, &creditor, 100);
    s.client().close_round(&borrower);
    s.client().remove_member(&lender);

    s.client().take_back(&lender);
    assert_eq!(bal(&s, &lender), 400);
    assert_eq!(s.client().member(&lender).4, 100);
    assert_eq!(s.client().member(&other).4, 300);
    assert_eq!(s.client().fund().0, 400);
    refused(s.client().try_take_back(&lender), Error::BadState);
    refused(s.client().try_prune(&lender), Error::BadState);

    s.client().deposit(&borrower, &40);
    s.client().repay(&id, &40);
    s.client().take_back(&lender);
    assert_eq!(s.client().member(&lender).4, 60);

    s.client().deposit(&borrower, &60);
    s.client().repay(&id, &60);
    s.client().take_back(&lender);
    assert_eq!(s.client().member(&lender).4, 0);
    // 500 of contribution and the 100 lent, all back.
    assert_eq!(bal(&s, &lender), 600);
    assert_eq!(s.client().fund().0, 300);
    assert_eq!(s.client().member(&other).4, 300);
    s.client().remove_member(&other);
    s.client().take_back(&other);
    assert_eq!(bal(&s, &other), 300);
}

/// An undrawn reserve is the lender's own money: it does not hold their contribution.
#[test]
fn an_undrawn_accepted_line_does_not_hold_the_contribution() {
    let s = setup();
    let (lender, borrower, creditor) = (s.member(1_000), s.member(0), s.member(0));
    s.client().contribute(&lender, &500);
    let id = s.client().offer_line(&lender, &borrower, &creditor, &100);
    s.client().accept_line(&id);
    s.client().remove_member(&lender);
    s.client().take_back(&lender);
    assert_eq!(bal(&s, &lender), 500);
    s.client().close_line(&id);
    assert_eq!(bal(&s, &lender), 600);
}
