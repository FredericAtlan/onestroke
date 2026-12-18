//! Member and escrow events: one name per call, so that a reader can follow the circle.
mod common;

use common::{setup, Setup};
use settlement_core::Payout;
use soroban_sdk::{
    testutils::{Address as _, Events},
    vec,
    xdr::{ContractEventBody, ScVal},
    Address, BytesN,
};

/// Names of the core events emitted by the last call.
fn names(s: &Setup) -> std::vec::Vec<std::string::String> {
    s.env
        .events()
        .all()
        .filter_by_contract(&s.core)
        .events()
        .iter()
        .map(|e| {
            let ContractEventBody::V0(body) = &e.body;
            match &body.topics[0] {
                ScVal::Symbol(name) => name.to_utf8_string().unwrap(),
                other => panic!("unexpected topic : {other:?}"),
            }
        })
        .collect()
}

#[test]
fn each_membership_change_is_published() {
    let s = setup();
    let a = Address::generate(&s.env);
    s.client().invite(&a);
    assert_eq!(names(&s), ["member_invited"]);
    s.client().join(&a, &BytesN::from_array(&s.env, &[1; 32]));
    assert_eq!(names(&s), ["member_joined"]);
    s.client().remove_member(&a);
    assert_eq!(names(&s), ["member_removed"]);
    s.client().prune(&a);
    assert_eq!(names(&s), ["member_pruned"]);
}

#[test]
fn each_escrow_movement_is_published() {
    let s = setup();
    s.client().set_commerce(&Address::generate(&s.env));
    assert_eq!(names(&s), ["commerce_set"]);
    let (a, b) = (s.member(100), s.member(0));
    let parties = vec![&s.env, a.clone(), b.clone()];
    s.client().hold(&parties);
    assert_eq!(names(&s), ["parties_held"]);
    s.client().lock(&1, &a, &100);
    assert_eq!(names(&s), ["funds_locked"]);
    let pay = Payout {
        to: b.clone(),
        amount: 100,
    };
    s.client().release(&1, &vec![&s.env, pay]);
    assert_eq!(names(&s), ["funds_released"]);
    s.client().unhold(&parties);
    assert_eq!(names(&s), ["parties_unheld"]);
}

#[test]
fn a_refused_call_publishes_nothing() {
    let s = setup();
    let a = s.member(0);
    assert!(s.client().try_invite(&a).is_err());
    assert!(names(&s).is_empty());
}
