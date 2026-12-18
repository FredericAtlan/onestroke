mod common;

use common::setup;
use settlement_core::{ACTIVE, FREE, REMOVED};
use soroban_sdk::{testutils::Address as _, Address, BytesN};

#[test]
fn a_member_joins_with_the_right_convention() {
    let s = setup();
    let a = s.member(10);
    assert_eq!(s.client().member(&a).2, ACTIVE);
}

#[test]
fn wrong_convention_double_invite_and_stranger_are_refused() {
    let s = setup();
    let a = Address::generate(&s.env);
    assert!(s
        .client()
        .try_join(&a, &BytesN::from_array(&s.env, &[1; 32]))
        .is_err());
    s.client().invite(&a);
    assert!(s.client().try_invite(&a).is_err());
    assert!(s
        .client()
        .try_join(&a, &BytesN::from_array(&s.env, &[2; 32]))
        .is_err());
}

#[test]
fn removed_then_pruned_frees_the_slot() {
    let s = setup();
    let a = s.member(0);
    assert!(s.client().try_prune(&a).is_err());
    s.client().remove_member(&a);
    assert_eq!(s.client().member(&a).2, REMOVED);
    s.client().prune(&a);
    assert!(s.client().try_member(&a).is_err());
    let b = s.member(0);
    assert_ne!(s.client().member(&b).2, FREE);
}

#[test]
fn only_the_admin_invites() {
    let s = setup();
    s.env.set_auths(&[]);
    let a = Address::generate(&s.env);
    assert!(s.client().try_invite(&a).is_err());
}
