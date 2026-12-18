//! Corner cases: boundary dates, extreme amounts, double calls, frozen asset.
mod common;

use common::*;
use settlement_commerce::{Error, Share, State, StreamTerms, Terms};
use soroban_sdk::{token::StellarAssetClient, Vec};

/// Once late, the owner can still forgive part of the delay: a new due date that is already
/// past is a normal answer, not a crash.
#[test]
fn a_due_date_pushed_back_but_still_past_lowers_the_penalty() {
    let s = setup();
    let id = s.ordered(&s.late());
    s.at(DEADLINE + 200);
    s.c().extend(&id, &(DEADLINE + 150));
    assert_eq!(s.order(id).terms.deliver_until, DEADLINE + 150);
    assert_eq!(s.order(id).terms.end_limit, DEADLINE + 150 + 900);
    s.c().declare_delivery(&id, &s.proof());
    // One period late instead of four.
    assert_eq!(s.order(id).penalty, 50);
}

#[test]
fn an_extension_refuses_bad_dates_with_a_contract_error() {
    let s = setup();
    let id = s.ordered(&s.late());
    for bad in [0, DEADLINE, u64::MAX] {
        err(s.c().try_extend(&id, &bad), Error::BadTerms);
    }
}

#[test]
fn every_deadline_is_inclusive_for_the_actor_and_exclusive_for_execute() {
    let s = setup();
    // Offer: signable at `offer_until`, executable one second later.
    let id = s.c().propose_order(&s.terms());
    s.at(START + 60);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.c().sign_order(&id, &s.hash(&s.terms()));
    // Completion: declarable at `end_limit`.
    s.at(DEADLINE);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.c().declare_delivery(&id, &s.proof());
    // Foreman: may speak at `resolve_at`.
    let end = s.order(id).resolve_at;
    s.at(end);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.c().validate(&id, &1_000);
    // Contest: possible on the last second of the delay.
    s.at(end + CONTEST);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.c().contest(&id);
}

#[test]
fn the_warranty_boundary() {
    let s = setup();
    let id = s.declared(&s.retained());
    s.c().accept(&id);
    s.at(s.order(id).held_until);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.c().flag_defect(&id);
    let end = s.order(id).defect_until;
    s.at(end);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.c().clear_defect(&id);
    s.wait(1);
    s.c().execute(&id);
    s.gains(1_000, 0);
    err(s.c().try_execute(&id), Error::BadState);
}

#[test]
fn double_calls_have_no_effect() {
    let s = setup();
    let t = s.bonded();
    let id = s.c().propose_order(&t);
    s.c().sign_order(&id, &s.hash(&t));
    err(s.c().try_sign_order(&id, &s.hash(&t)), Error::BadState);
    s.c().declare_delivery(&id, &s.proof());
    err(s.c().try_declare_delivery(&id, &s.proof()), Error::BadState);
    s.c().accept(&id);
    err(s.c().try_accept(&id), Error::BadState);
    err(s.c().try_settle(&id, &0, &0, &0), Error::BadState);
    err(s.c().try_execute(&id), Error::BadState);
    err(s.c().try_reject(&id), Error::BadState);
    err(s.c().try_validate(&id, &1_000), Error::BadState);
    s.gains(1_100, 0);
    s.conserved(0);
}

#[test]
fn extreme_amounts_are_refused_without_a_crash() {
    let s = setup();
    for amount in [i128::MIN, -1, 0, i128::MAX] {
        let t = Terms {
            amount,
            ..s.terms()
        };
        err(s.c().try_propose_order(&t), Error::BadTerms);
        let st = StreamTerms {
            cap: amount,
            ..s.stream_terms(1)
        };
        err(s.c().try_open_stream(&st), Error::BadTerms);
    }
    for bond in [i128::MIN, i128::MAX] {
        let t = Terms { bond, ..s.terms() };
        err(s.c().try_propose_order(&t), Error::BadTerms);
    }
    let id = s.declared(&s.terms());
    for x in [i128::MIN, -1, 0, i128::MAX] {
        err(s.c().try_validate(&id, &x), Error::BadAmount);
    }
    err(s.c().try_settle(&id, &i128::MAX, &0, &0), Error::Mismatch);
    err(
        s.c().try_settle(&id, &1_000, &i128::MIN, &0),
        Error::BadAmount,
    );
    err(
        s.c().try_settle(&id, &1_000, &0, &i128::MIN),
        Error::BadAmount,
    );
    let flow = s.c().open_stream(&s.stream_terms(100));
    for x in [i128::MIN, 0, i128::MAX] {
        err(s.c().try_raise_cap(&flow, &x), Error::BadAmount);
    }
}

/// An order of one unit, with every percentage: rounding never creates or loses money.
#[test]
fn one_unit_goes_to_exactly_one_party() {
    let s = setup();
    let mut t = Terms {
        amount: 1,
        bond: 1,
        late_bps: 10_000,
        late_cap_bps: 9_999,
        end_limit: DEADLINE + 900,
        retention_bps: 9_999,
        retention_delay: WARRANTY,
        ..s.terms()
    };
    t.shares = Vec::from_array(
        &s.env,
        [Share {
            to: s.carrier.clone(),
            bps: 10_000,
        }],
    );
    let id = s.ordered(&t);
    s.at(DEADLINE + 1);
    s.c().declare_delivery(&id, &s.proof());
    s.c().validate(&id, &1);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    // The bond back to the artisan, the unit to the beneficiary with the whole share.
    s.gains(1, 0);
    assert_eq!(s.internal(&s.carrier), 1);
    s.conserved(0);
    assert_eq!(s.engagements(&s.carrier), 0);
}

/// A frozen trustline only stops the frozen account's own transfers: orders still end, the money
/// waits on its internal balance.
#[test]
fn a_frozen_account_blocks_nobody_else() {
    let s = setup();
    let id = s.declared(&s.bonded());
    let sac = StellarAssetClient::new(&s.env, &s.token);
    sac.set_authorized(&s.seller, &false);
    s.c().validate(&id, &1_000);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Accepted);
    assert_eq!(s.internal(&s.seller), 1_100);
    assert!(s.core().try_withdraw(&s.seller, &1_100).is_err());
    assert_eq!(s.internal(&s.seller), 1_100);
    sac.set_authorized(&s.seller, &true);
    s.core().withdraw(&s.seller, &1_100);
}

#[test]
fn one_address_in_both_roles_is_refused_as_bad_terms() {
    let s = setup();
    let st = StreamTerms {
        worker: s.buyer.clone(),
        ..s.stream_terms(100)
    };
    err(s.c().try_open_stream(&st), Error::BadTerms);
}

/// Lifted reservations have their own full contest delay: contested within it, they stay blocked
/// for a full blocking delay, even when lifted on the last second.
#[test]
fn a_late_contest_of_lifted_reservations_blocks_them() {
    let s = setup();
    let id = s.declared(&s.terms());
    s.c().validate(&id, &900);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    let end = s.order(id).resolve_at;
    s.at(end);
    s.c().validate(&id, &1_000);
    // Nothing pays before the end of the new delay, although the blocking delay is over.
    s.at(end + 30);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.c().contest(&id);
    s.wait(1);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.gains(900, 0);
    s.conserved(100);
    let resolve = s.order(id).resolve_at;
    assert_eq!(resolve, end + 30 + BLOCK);
    s.at(resolve);
    err(s.c().try_execute(&id), Error::TooEarly);
    // Without an agreement, the foreman's last word applies.
    s.wait(1);
    s.c().execute(&id);
    s.gains(1_000, 0);
    s.conserved(0);
}

#[test]
fn lifted_reservations_left_uncontested_pay_after_their_delay() {
    let s = setup();
    let id = s.declared(&s.terms());
    s.c().validate(&id, &900);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    let end = s.order(id).resolve_at;
    s.at(end);
    s.c().validate(&id, &1_000);
    s.at(end + CONTEST);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    err(s.c().try_contest(&id), Error::TooLate);
    s.c().execute(&id);
    s.gains(1_000, 0);
    s.conserved(0);
}

#[test]
fn without_a_contest_delay_lifting_reservations_pays_at_once() {
    let s = setup();
    let t = Terms {
        contest_delay: 0,
        ..s.terms()
    };
    let id = s.declared(&t);
    s.c().validate(&id, &900);
    let end = s.order(id).resolve_at;
    s.at(end);
    s.c().validate(&id, &1_000);
    s.gains(1_000, 0);
    s.conserved(0);
}

/// 900 approved, 45 kept, a defect recorded, then the reservations lifted: 5 more kept.
fn defect_before_lifting(s: &S) -> u64 {
    let t = Terms {
        contest_delay: 0,
        ..s.retained()
    };
    let id = s.declared(&t);
    s.c().validate(&id, &900);
    assert_eq!(s.order(id).held, 45);
    s.c().flag_defect(&id);
    s.wait(10);
    s.c().validate(&id, &1_000);
    let o = s.order(id);
    assert_eq!((o.held, o.disputed), (50, 45));
    id
}

#[test]
fn a_defect_only_blocks_the_retention_held_when_it_was_recorded() {
    let s = setup();
    let id = defect_before_lifting(&s);
    // The warranty of the later 5 ends first: the artisan gets them, the 45 stay blocked.
    s.at(s.order(id).held_until);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    s.c().execute(&id);
    s.gains(955, 0);
    s.conserved(45);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.at(s.order(id).defect_until + 1);
    s.c().execute(&id);
    s.gains(955, 45);
    s.conserved(0);
    assert_eq!(s.order(id).forfeited, 45);
    assert_eq!(s.state(id), State::Accepted);
    assert_eq!(s.engagements(&s.seller), 0);
    err(s.c().try_execute(&id), Error::BadState);
}

#[test]
fn an_overdue_defect_and_the_end_of_warranty_settle_in_one_call() {
    let s = setup();
    let id = defect_before_lifting(&s);
    s.wait(1_000);
    s.c().execute(&id);
    s.gains(955, 45);
    s.conserved(0);
    assert_eq!((s.order(id).held, s.order(id).disputed), (0, 0));
    err(s.c().try_execute(&id), Error::BadState);
}

#[test]
fn a_lifted_defect_releases_both_retentions_once() {
    let s = setup();
    let id = defect_before_lifting(&s);
    s.c().clear_defect(&id);
    assert_eq!(s.order(id).disputed, 0);
    s.at(s.order(id).held_until + 1);
    s.c().execute(&id);
    s.gains(1_000, 0);
    s.conserved(0);
    err(s.c().try_execute(&id), Error::BadState);
}

#[test]
fn an_agreement_on_a_partly_blocked_retention_shares_all_of_it() {
    let s = setup();
    let id = defect_before_lifting(&s);
    s.c().settle(&id, &50, &20, &0);
    s.gains(970, 30);
    s.conserved(0);
    assert_eq!((s.order(id).held, s.order(id).disputed), (0, 0));
}
