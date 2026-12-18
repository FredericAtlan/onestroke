//! Non-regression of the flaws found in the audit: each test passes when the flaw is closed.
mod common;
use common::*;
use settlement_commerce::{Error, Share, Terms};
use soroban_sdk::Vec;

fn credit(s: &S) -> Terms {
    Terms {
        secured: false,
        ..s.terms()
    }
}

#[test]
fn the_parties_of_a_credit_order_cannot_be_pruned() {
    let s = setup();
    let id = s.declared(&credit(&s));
    s.core().remove_member(&s.buyer);
    s.core().remove_member(&s.seller);
    assert!(s.core().try_prune(&s.buyer).is_err());
    assert!(s.core().try_prune(&s.seller).is_err());
    s.c().accept(&id);
    assert_eq!(s.debts().len(), 1);
    // Finished: no commitment left, the debt alone holds the accounts.
    assert_eq!(s.engagements(&s.buyer), 0);
    assert_eq!(s.engagements(&s.seller), 0);
}

#[test]
fn the_parties_stay_committed_while_money_remains() {
    let s = setup();
    let mut t = s.retained();
    t.shares = Vec::from_array(
        &s.env,
        [Share {
            to: s.carrier.clone(),
            bps: 1_000,
        }],
    );
    let id = s.declared(&t);
    s.c().accept(&id);
    s.core().remove_member(&s.carrier);
    assert!(s.core().try_prune(&s.carrier).is_err());
    assert_eq!(s.engagements(&s.seller), 1);
    s.wait(WARRANTY + 1);
    s.c().execute(&id);
    for who in [&s.seller, &s.buyer, &s.carrier] {
        assert_eq!(s.engagements(who), 0);
    }
}

#[test]
fn a_cancellation_releases_the_parties() {
    let s = setup();
    for secured in [true, false] {
        let t = Terms {
            secured,
            bond: 100,
            ..s.terms()
        };
        let id = s.ordered(&t);
        s.c().settle(&id, &1_000, &0, &100);
        assert_eq!(s.engagements(&s.seller), 0);
        assert_eq!(s.engagements(&s.buyer), 0);
    }
}

#[test]
fn an_expired_offer_returns_the_bond() {
    let s = setup();
    let id = s.c().propose_order(&s.bonded());
    s.conserved(100);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(61);
    err(
        s.c().try_sign_order(&id, &s.hash(&s.bonded())),
        Error::TooLate,
    );
    s.c().execute(&id);
    s.gains(100, 0);
    s.conserved(0);
    assert_eq!(s.engagements(&s.seller), 0);
}

#[test]
fn a_beneficiary_must_sign_the_order_that_commits_them() {
    let s = setup();
    let mut t = s.terms();
    t.shares = Vec::from_array(
        &s.env,
        [Share {
            to: s.carrier.clone(),
            bps: 1_000,
        }],
    );
    s.c().propose_order(&t);
    assert!(s.signers().contains(&s.carrier));
    let id = s.declared(&t);
    s.c().settle(&id, &1_000, &500, &0);
    assert!(s.signers().contains(&s.carrier));
    let id = s.declared(&t);
    s.c().settle(&id, &1_000, &1_000, &0);
    assert!(!s.signers().contains(&s.carrier));
}

#[test]
fn debts_typed_in_by_the_buyer_do_not_prevent_the_order_debt() {
    let s = setup();
    let t = credit(&s);
    let id = s.declared(&t);
    for _ in 0..2 {
        s.core()
            .register_debt(&s.buyer, &s.carrier, &1, &t.reference);
    }
    s.c().accept(&id);
    assert_eq!(s.debts().len(), 3);
}

#[test]
fn the_completion_deadline_is_bounded() {
    let s = setup();
    let mut t = s.late();
    t.end_limit = t.deliver_until + 31_536_001;
    err(s.c().try_propose_order(&t), Error::BadTerms);
    t.end_limit -= 1;
    s.c().propose_order(&t);
}

#[test]
fn a_credit_order_above_the_core_ceiling_is_refused() {
    let s = setup();
    let mut t = credit(&s);
    t.amount = 1_000_000_001;
    err(s.c().try_propose_order(&t), Error::BadTerms);
    t.amount = 1_000_000_000;
    s.c().propose_order(&t);
}

#[test]
fn an_agreement_signed_for_one_amount_does_not_hold_for_another() {
    let s = setup();
    let id = s.declared(&s.terms());
    s.c().validate(&id, &900);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    // The agreement signed on 1,000 cannot be replayed on the remaining 100.
    err(s.c().try_settle(&id, &1_000, &600, &0), Error::Mismatch);
}

#[test]
fn the_foreman_and_the_owner_cannot_block_for_ever() {
    let s = setup();
    let id = s.declared(&s.terms());
    for _ in 0..2 {
        s.wait(30);
        s.c().validate(&id, &1_000);
    }
    s.c().contest(&id);
    let end = s.order(id).resolve_at;
    s.c().validate(&id, &900);
    err(s.c().try_contest(&id), Error::BadState);
    assert_eq!(s.order(id).resolve_at, end);
    s.at(end + 1);
    s.c().execute(&id);
    s.gains(900, 100);
}

#[test]
fn dangerous_terms_are_refused() {
    let s = setup();
    let cases: [fn(&S, &mut Terms); 14] = [
        |_, t| t.seller = t.buyer.clone(),
        |_, t| t.foreman = Some(t.buyer.clone()),
        |_, t| t.foreman = Some(t.seller.clone()),
        |_, t| t.amount = 0,
        |_, t| t.bond = -1,
        |_, t| t.advance = 1_000,
        |_, t| t.offer_until = START - 1,
        |_, t| t.deliver_until = t.offer_until,
        |_, t| t.end_limit = t.deliver_until - 1,
        |_, t| t.block_delay = 0,
        |_, t| t.late_cap_bps = 10_000,
        |_, t| {
            t.late_bps = 1;
            t.late_period = 0
        },
        |_, t| t.retention_bps = 500,
        |s, t| {
            t.shares = Vec::from_array(
                &s.env,
                [Share {
                    to: s.foreman.clone(),
                    bps: 10,
                }],
            )
        },
    ];
    for f in cases {
        let mut t = s.terms();
        f(&s, &mut t);
        err(s.c().try_propose_order(&t), Error::BadTerms);
    }
}

#[test]
fn every_actor_must_sign() {
    let s = setup();
    let t = s.retained();
    let proposed = s.c().propose_order(&t);
    let ordered = s.ordered(&t);
    let declared = s.declared(&t);
    let validated = s.declared(&t);
    s.c().validate(&validated, &1_000);
    let held = s.declared(&t);
    s.c().accept(&held);
    let flow = s.c().open_stream(&s.stream_terms(100));
    let c = s.c();
    s.env.set_auths(&[]);
    assert!(c.try_propose_order(&t).is_err());
    assert!(c.try_sign_order(&proposed, &s.hash(&t)).is_err());
    assert!(c.try_declare_delivery(&ordered, &s.proof()).is_err());
    assert!(c.try_extend(&ordered, &(DEADLINE + 1)).is_err());
    assert!(c.try_validate(&declared, &1_000).is_err());
    assert!(c.try_reject(&declared).is_err());
    assert!(c.try_accept(&declared).is_err());
    assert!(c.try_replace_foreman(&declared, &s.carrier).is_err());
    assert!(c.try_settle(&declared, &1_000, &0, &0).is_err());
    assert!(c.try_contest(&validated).is_err());
    assert!(c.try_flag_defect(&held).is_err());
    assert!(c.try_open_stream(&s.stream_terms(100)).is_err());
    assert!(c.try_stop(&flow, &s.buyer).is_err());
    assert!(c.try_resume(&flow).is_err());
}
