//! Credit mode: nothing is locked for the owner, payment creates a debt.
mod common;
use common::*;
use settlement_commerce::{Error, State, Terms};
use settlement_core::{Debt, Key};

fn credit(s: &S) -> Terms {
    Terms {
        secured: false,
        ..s.bonded()
    }
}

#[test]
fn the_payment_becomes_a_debt_that_netting_settles() {
    let s = setup();
    let id = s.declared(&credit(&s));
    s.conserved(100);
    // The owner is removed before accepting: the debt is born all the same.
    s.core().remove_member(&s.buyer);
    s.c().accept(&id);
    assert_eq!(s.debts(), [(1_000, START, START)]);
    s.gains(100, 0);
    s.core().deposit(&s.buyer, &1_000);
    s.core().close_round(&s.seller);
    assert!(s.debts().is_empty());
    s.gains(1_100, 0);
    s.conserved(0);
}

#[test]
fn the_retention_becomes_a_debt_at_the_end_of_the_warranty() {
    let s = setup();
    let t = Terms {
        secured: false,
        ..s.retained()
    };
    let id = s.declared(&t);
    s.c().accept(&id);
    assert_eq!(s.debts(), [(950, START, START)]);
    s.wait(WARRANTY + 1);
    s.c().execute(&id);
    assert_eq!(s.debts()[1], (50, s.now(), s.now()));
    assert_eq!(s.engagements(&s.seller), 0);
}

#[test]
fn a_refused_debt_waits_without_holding_money() {
    let s = setup();
    let t = credit(&s);
    // Quota of 2 debts: the third one waits.
    for _ in 0..2 {
        let id = s.declared(&t);
        s.c().accept(&id);
    }
    let id = s.declared(&t);
    s.c().accept(&id);
    assert_eq!(s.state(id), State::Accepted);
    assert_eq!(s.debts().len(), 2);
    s.conserved(0);
    err(s.c().try_execute(&id), Error::BadState);
    s.env.as_contract(&s.core, || {
        let mut ds: soroban_sdk::Vec<Debt> = s.env.storage().persistent().get(&Key::Debts).unwrap();
        ds.pop_front();
        s.env.storage().persistent().set(&Key::Debts, &ds);
    });
    s.c().execute(&id);
    assert_eq!(s.debts().len(), 2);
    assert_eq!(s.order(id).pending.len(), 0);
    assert_eq!(s.engagements(&s.seller), 0);
}
