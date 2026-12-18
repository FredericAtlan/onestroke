//! Cases raised in review.
mod common;

use common::setup;
use soroban_sdk::BytesN;

#[test]
fn an_unaccepted_line_closes_even_during_a_round() {
    let s = setup();
    let (lender, debtor, creditor) = (s.member(100), s.member(0), s.member(0));
    let r = BytesN::from_array(&s.env, &[0; 32]);
    let c = s.client();
    let line = c.offer_line(&lender, &debtor, &creditor, &50);
    c.register_debt(&debtor, &creditor, &50, &r);
    c.close_round(&creditor);
    assert!(c.round().is_some());
    c.close_line(&line);
    assert_eq!(c.member(&lender).1, 50);
    assert_eq!(c.lines().len(), 0);
}

#[test]
fn readings_give_the_solver_what_it_needs() {
    let s = setup();
    let a = s.member(0);
    assert_eq!(s.client().members().get_unchecked(0).0, a);
    assert_eq!(s.client().config().score_base, 4);
    assert_eq!(s.client().fund().0, 0);
}

#[test]
fn a_suspended_borrower_draws_nothing() {
    let s = setup();
    let (lender, debtor, creditor, other) =
        (s.member(100), s.member(0), s.member(0), s.member(100));
    let r = BytesN::from_array(&s.env, &[0; 32]);
    let c = s.client();
    let line = c.offer_line(&lender, &debtor, &creditor, &50);
    c.accept_line(&line);
    // The fund pays a debt of the debtor: they are suspended.
    let unpaid = c.register_debt(&debtor, &other, &30, &r);
    c.contribute(&other, &30);
    c.register_debt(&debtor, &creditor, &50, &r);
    s.wait(c.config().grace + 1);
    c.claim_guarantee(&unpaid);
    c.approve_claim(&unpaid);
    c.close_round(&creditor);
    assert_eq!(c.round().unwrap().reserves.len(), 0);
}

#[test]
fn a_ceded_manual_debt_does_not_expire() {
    let s = setup();
    let (debtor, creditor, buyer) = (s.member(0), s.member(0), s.member(100));
    let r = BytesN::from_array(&s.env, &[0; 32]);
    let c = s.client();
    let id = c.register_debt(&debtor, &creditor, &50, &r);
    c.offer_claim(&id, &40);
    c.buy_claim(&id, &buyer, &40);
    s.wait(31 * 86_400);
    for _ in 0..c.config().ttl_rounds + 1 {
        s.wait(c.config().min_gap + 1);
        let n = c.close_round(&buyer);
        s.wait(c.config().window + 1);
        c.finalize(&n);
    }
    assert_eq!(c.debts().len(), 1);
}
