//! Whose signature moves the money: cases where one party signs and another one should have.
//! Each refusal is followed by the same call with the right signature, so that the refusal can
//! only come from the missing one.
mod common;

use common::{setup, Setup};
use settlement_core::{Error, ACTIVE, INVITED, REMOVED};
use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    Address, BytesN, Env, IntoVal, Val, Vec,
};

/// Only `who` signs the next call.
fn only<A: IntoVal<Env, Vec<Val>>>(s: &Setup, who: &Address, fn_name: &str, args: A) {
    s.env.mock_auths(&[MockAuth {
        address: who,
        invoke: &MockAuthInvoke {
            contract: &s.core,
            fn_name,
            args: args.into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
}

fn reference(s: &Setup) -> BytesN<32> {
    BytesN::from_array(&s.env, &[7; 32])
}

#[test]
fn the_commerce_contract_cannot_lock_money_without_the_payer_signature() {
    let s = setup();
    let commerce = Address::generate(&s.env);
    s.client().set_commerce(&commerce);
    let payer = s.member(100);
    s.client().deposit(&payer, &40);

    only(&s, &commerce, "lock", (1u64, payer.clone(), 50i128));
    assert!(s.client().try_lock(&1, &payer, &50).is_err());
    assert_eq!((s.balance(&payer), s.balance(&s.core)), (60, 40));

    // Signed by both: the money comes from the wallet, the balance inside the circle is untouched.
    s.env.mock_all_auths();
    s.client().lock(&1, &payer, &50);
    assert_eq!((s.balance(&payer), s.client().member(&payer).1), (10, 40));
    // And the commerce contract cannot release what was never locked.
    assert_eq!(
        s.client().try_release(&2, &Vec::new(&s.env)),
        Err(Ok(Error::BadState.into()))
    );
}

#[test]
fn the_circle_manager_cannot_move_the_money_or_sign_the_debts_of_a_member() {
    let s = setup();
    let (a, b) = (s.member(100), s.member(0));
    s.client().deposit(&a, &60);

    only(&s, &s.admin, "withdraw", (a.clone(), 60i128));
    assert!(s.client().try_withdraw(&a, &60).is_err());
    only(&s, &s.admin, "deposit", (a.clone(), 40i128));
    assert!(s.client().try_deposit(&a, &40).is_err());
    only(
        &s,
        &s.admin,
        "register_debt",
        (a.clone(), b.clone(), 10i128, reference(&s)),
    );
    assert!(s
        .client()
        .try_register_debt(&a, &b, &10, &reference(&s))
        .is_err());
    assert_eq!((s.client().member(&a).1, s.balance(&a)), (60, 40));
    assert!(s.client().debts().is_empty());

    only(&s, &a, "withdraw", (a.clone(), 60i128));
    s.client().withdraw(&a, &60);
    assert_eq!(s.balance(&a), 100);
}

#[test]
fn joining_and_removing_need_the_right_signature() {
    let s = setup();
    let who = Address::generate(&s.env);
    s.client().invite(&who);
    let convention = BytesN::from_array(&s.env, &[1; 32]);

    only(&s, &s.admin, "join", (who.clone(), convention.clone()));
    assert!(s.client().try_join(&who, &convention).is_err());
    assert_eq!(s.client().member(&who).2, INVITED);
    only(&s, &who, "join", (who.clone(), convention.clone()));
    s.client().join(&who, &convention);
    assert_eq!(s.client().member(&who).2, ACTIVE);

    only(&s, &who, "remove_member", (who.clone(),));
    assert!(s.client().try_remove_member(&who).is_err());
    only(&s, &s.admin, "remove_member", (who.clone(),));
    s.client().remove_member(&who);
    assert_eq!(s.client().member(&who).2, REMOVED);
}

#[test]
fn reimbursing_the_fund_and_declining_a_line_need_the_member_signature() {
    let s = setup();
    let (donor, debtor, creditor) = (s.member(101), s.member(100), s.member(0));
    s.client().contribute(&donor, &100);
    let id = s
        .client()
        .register_debt(&debtor, &creditor, &50, &reference(&s));
    s.wait(86_401);
    s.client().claim_guarantee(&id);
    s.client().approve_claim(&id);

    s.env.set_auths(&[]);
    assert!(s.client().try_reimburse(&debtor, &50).is_err());
    assert_eq!(s.balance(&debtor), 100);
    s.env.mock_all_auths();
    s.client().reimburse(&debtor, &50);
    assert_eq!(s.balance(&debtor), 50);

    let line = s.client().offer_line(&donor, &creditor, &debtor, &1);
    s.env.set_auths(&[]);
    assert!(s.client().try_decline_line(&line).is_err());
    s.env.mock_all_auths();
    s.client().decline_line(&line);
}
