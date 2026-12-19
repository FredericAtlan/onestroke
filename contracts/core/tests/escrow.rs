mod common;

use common::{setup, Setup};
use settlement_core::{Error, Key, Payout, ACTIVE};
use soroban_sdk::{testutils::Address as _, vec, Address, BytesN};

/// The commerce contract is here a plain address: authorisations are simulated.
fn wired() -> (Setup, Address) {
    let s = setup();
    let commerce = Address::generate(&s.env);
    s.client().set_commerce(&commerce);
    (s, commerce)
}

fn pay(to: &Address, amount: i128) -> Payout {
    Payout {
        to: to.clone(),
        amount,
    }
}

#[test]
fn commerce_is_set_once_and_by_the_admin() {
    let s = setup();
    let c = Address::generate(&s.env);
    s.env.set_auths(&[]);
    assert!(s.client().try_set_commerce(&c).is_err());
    s.env.mock_all_auths();
    s.client().set_commerce(&c);
    assert_eq!(
        s.client().try_set_commerce(&c),
        Err(Ok(Error::AlreadySet.into()))
    );
}

#[test]
fn anyone_can_read_the_wired_commerce_address() {
    let s = setup();
    assert_eq!(s.client().commerce(), None);
    let c = Address::generate(&s.env);
    s.client().set_commerce(&c);
    s.env.set_auths(&[]);
    assert_eq!(s.client().commerce(), Some(c));
}

#[test]
fn nothing_works_before_commerce_is_set() {
    let s = setup();
    let a = s.member(10);
    assert_eq!(
        s.client().try_lock(&1, &a, &5),
        Err(Ok(Error::NotAllowed.into()))
    );
}

#[test]
fn a_direct_call_without_commerce_fails() {
    let (s, _) = wired();
    let a = s.member(10);
    let b = s.member(0);
    s.client().lock(&1, &a, &5);
    s.env.set_auths(&[]);
    let r = BytesN::from_array(&s.env, &[0; 32]);
    assert!(s.client().try_lock(&2, &a, &5).is_err());
    assert!(s
        .client()
        .try_release(&1, &vec![&s.env, pay(&b, 5)])
        .is_err());
    assert!(s.client().try_add_debt(&a, &b, &5, &0, &0, &r).is_err());
    let parties = vec![&s.env, a, b];
    assert!(s.client().try_hold(&parties).is_err());
    assert!(s.client().try_unhold(&parties).is_err());
}

#[test]
fn release_must_match_exactly_and_can_keep_a_part() {
    let (s, _) = wired();
    let a = s.member(100);
    let b = s.member(0);
    s.client().lock(&1, &a, &100);
    assert_eq!((s.balance(&a), s.balance(&s.core)), (0, 100));
    assert_eq!(s.client().member(&a).3, 1);
    assert!(s.client().try_lock(&1, &a, &1).is_err());
    assert!(s
        .client()
        .try_release(&1, &vec![&s.env, pay(&b, 99)])
        .is_err());
    assert!(s
        .client()
        .try_release(&1, &vec![&s.env, pay(&b, 101)])
        .is_err());
    assert!(s
        .client()
        .try_release(&1, &vec![&s.env, pay(&b, 101), pay(&a, -1)])
        .is_err());

    s.client()
        .release(&1, &vec![&s.env, pay(&b, 60), pay(&s.core, 40)]);
    assert_eq!(s.client().member(&b).1, 60);
    assert_eq!(s.client().member(&a).3, 1);
    s.client().release(&1, &vec![&s.env, pay(&a, 40)]);
    assert_eq!(s.client().member(&a).1, 40);
    assert_eq!(s.client().member(&a).3, 0);
    // The tokens stay in escrow: they have become internal balances.
    assert_eq!(s.balance(&s.core), 100);
    assert!(s
        .client()
        .try_release(&1, &vec![&s.env, pay(&a, 0)])
        .is_err());
    s.env.as_contract(&s.core, || {
        assert!(!s.env.storage().persistent().has(&Key::Escrow(1)));
    });
}

#[test]
fn lock_refuses_strangers_and_empty_amounts() {
    let (s, _) = wired();
    let a = s.member(10);
    assert!(s.client().try_lock(&1, &a, &0).is_err());
    assert!(s
        .client()
        .try_lock(&1, &Address::generate(&s.env), &5)
        .is_err());
}

#[test]
fn a_removed_payer_still_locks_and_cannot_be_pruned() {
    let (s, _) = wired();
    let a = s.member(10);
    s.client().remove_member(&a);
    s.client().lock(&1, &a, &10);
    assert!(s.client().try_prune(&a).is_err());
}

#[test]
fn a_pruned_recipient_is_paid_on_its_wallet() {
    let (s, _) = wired();
    let a = s.member(10);
    let b = s.member(0);
    s.client().lock(&1, &a, &10);
    s.client().remove_member(&b);
    s.client().prune(&b);
    s.client().release(&1, &vec![&s.env, pay(&b, 10)]);
    assert_eq!((s.balance(&b), s.balance(&s.core)), (10, 0));
}

#[test]
fn debt_credit_right_and_passport() {
    let (s, _) = wired();
    let a = s.member(0);
    let b = s.member(0);
    assert!(s.client().can_buy_on_credit(&a));
    assert!(!s.client().can_buy_on_credit(&Address::generate(&s.env)));
    let r = BytesN::from_array(&s.env, &[7; 32]);
    let id = s.client().add_debt(&a, &b, &50, &2_000_000, &1_500_000, &r);
    s.env.as_contract(&s.core, || {
        let ds: soroban_sdk::Vec<settlement_core::Debt> =
            s.env.storage().persistent().get(&Key::Debts).unwrap();
        let d = ds.get_unchecked(0);
        assert_eq!((d.id, d.amount, d.manual), (id, 50, false));
        assert_eq!((d.due, d.eligible_from), (2_000_000, 1_500_000));
    });
    assert_eq!(s.client().member(&a).2, ACTIVE);
    s.client().remove_member(&a);
    assert!(!s.client().can_buy_on_credit(&a));
}
