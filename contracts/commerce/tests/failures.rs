//! Building work, failure scenarios D1 to D15, D9 bis.
mod common;
use common::*;
use settlement_commerce::{Error, State, Terms};
use soroban_sdk::{testutils::Address as _, Address};

fn fake_validation(s: &S, id: u64) {
    for who in [Address::generate(&s.env), s.seller.clone(), s.buyer.clone()] {
        s.only(&who, "validate", (id, 1_000i128));
        assert!(s.c().try_validate(&id, &1_000).is_err());
        s.only(&who, "reject", (id,));
        assert!(s.c().try_reject(&id).is_err());
    }
}

#[test]
fn d01_fake_validation() {
    let s = setup();
    let t = Terms {
        contest_delay: 0,
        ..s.bonded()
    };
    let id = s.declared(&t);
    fake_validation(&s, id);
    assert_eq!(s.state(id), State::Declared);
    s.gains(0, 0);
    s.conserved(1_100);
}

#[test]
fn d02_fraud_then_validation() {
    let s = setup();
    let t = Terms {
        contest_delay: 0,
        ..s.bonded()
    };
    let id = s.declared(&t);
    fake_validation(&s, id);
    s.only(&s.foreman, "validate", (id, 1_000i128));
    s.c().validate(&id, &1_000);
    s.gains(1_100, 0);
    s.env.mock_all_auths();
    err(s.c().try_validate(&id, &1_000), Error::BadState);
    err(s.c().try_accept(&id), Error::BadState);
    s.wait(1_000);
    err(s.c().try_execute(&id), Error::BadState);
    s.gains(1_100, 0);
    s.conserved(0);
}

#[test]
fn d03_too_late() {
    let s = setup();
    let id = s.ordered(&s.bonded());
    s.at(DEADLINE + 1);
    err(s.c().try_declare_delivery(&id, &s.proof()), Error::TooLate);
    s.c().execute(&id);
    s.gains(0, 1_100);
    s.conserved(0);
    // Just before: the declaration wins the race, `execute` no longer refunds.
    let s = setup();
    let id = s.ordered(&s.bonded());
    s.at(DEADLINE);
    s.c().declare_delivery(&id, &s.proof());
    s.wait(1);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.conserved(1_100);
}

#[test]
fn d04_bot_down() {
    let s = setup();
    let id = s.ordered(&s.bonded());
    s.at(DEADLINE + 10_000);
    s.env.set_auths(&[]);
    s.c().execute(&id);
    s.gains(0, 1_100);
    s.conserved(0);
}

#[test]
fn d05_bot_without_funds() {
    // Without a call, nothing moves and nothing is lost; another one calls later, with no rights.
    let s = setup();
    let id = s.ordered(&s.bonded());
    s.at(DEADLINE + 86_400);
    s.conserved(1_100);
    s.env.set_auths(&[]);
    s.c().execute(&id);
    assert!(s.env.auths().is_empty());
    s.gains(0, 1_100);
    s.conserved(0);
}

#[test]
fn d06_avalanche() {
    let s = setup();
    let t = s.bonded();
    let ids: std::vec::Vec<u64> = (0..25).map(|_| s.ordered(&t)).collect();
    s.conserved(27_500);
    s.at(DEADLINE + 1);
    for id in ids {
        s.c().execute(&id);
        assert_eq!(s.state(id), State::Cancelled);
    }
    s.gains(0, 27_500);
    s.conserved(0);
    assert_eq!(s.engagements(&s.buyer), 0);
}

#[test]
fn d07_contest_then_agreement() {
    let s = setup();
    let id = s.declared(&s.bonded());
    s.c().validate(&id, &1_000);
    s.c().contest(&id);
    assert_eq!(s.signers(), std::slice::from_ref(&s.buyer));
    s.wait(CONTEST + 1);
    err(s.c().try_execute(&id), Error::TooEarly);
    // A new validation by the foreman does not get round the contest.
    s.c().validate(&id, &1_000);
    assert_eq!(s.state(id), State::Blocked);
    s.gains(0, 0);
    // The agreement requires both.
    for who in [&s.buyer, &s.seller] {
        s.only(who, "settle", (id, 1_000i128, 700i128, 100i128));
        assert!(s.c().try_settle(&id, &1_000, &700, &100).is_err());
    }
    s.env.mock_all_auths();
    err(s.c().try_settle(&id, &999, &700, &100), Error::Mismatch);
    err(s.c().try_settle(&id, &1_000, &1_001, &0), Error::BadAmount);
    err(s.c().try_settle(&id, &1_000, &700, &101), Error::BadAmount);
    s.c().settle(&id, &1_000, &700, &100);
    s.gains(800, 300);
    s.conserved(0);
    err(s.c().try_settle(&id, &0, &0, &0), Error::BadState);
}

#[test]
fn d08_blocked_after_validation() {
    let s = setup();
    let id = s.declared(&s.bonded());
    s.c().validate(&id, &1_000);
    s.wait(30);
    s.c().contest(&id);
    s.wait(BLOCK);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    s.c().execute(&id);
    s.gains(1_100, 0);
    s.conserved(0);
    // A contest after the delay is refused.
    let s = setup();
    let id = s.declared(&s.bonded());
    s.c().validate(&id, &1_000);
    s.wait(CONTEST + 1);
    err(s.c().try_contest(&id), Error::TooLate);
    // And the foreman can no longer take back their word.
    err(s.c().try_reject(&id), Error::TooLate);
}

/// Waits for the end of the blocked situation of an order declared at `START`, then resolves it.
fn unblock(s: &S, id: u64) {
    s.at(START + BLOCK);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    // Once the delay has passed, the foreman no longer has a say: silence does not become a refusal.
    err(s.c().try_validate(&id, &1_000), Error::TooLate);
    err(s.c().try_reject(&id), Error::TooLate);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Cancelled);
    s.conserved(0);
}

#[test]
fn d09_foreman_refusal_owner_1000_and_bond_100() {
    // Direct refusal, or validation withdrawn during the contest delay.
    for validated in [false, true] {
        let s = setup();
        let id = s.declared(&s.bonded());
        if validated {
            s.c().validate(&id, &1_000);
            s.c().contest(&id);
        }
        s.c().reject(&id);
        assert_eq!(s.signers(), std::slice::from_ref(&s.foreman));
        unblock(&s, id);
        s.gains(0, 1_100);
    }
}

#[test]
fn d09bis_silent_foreman_owner_1000_artisan_takes_back_bond_100() {
    let s = setup();
    let id = s.declared(&s.bonded());
    unblock(&s, id);
    s.gains(100, 1_000);
    assert_eq!((s.net(&s.seller), s.net(&s.buyer)), (0, 0));
}

#[test]
fn d09bis_silent_foreman_after_advance_artisan_300_and_bond_100() {
    let s = setup();
    let id = s.declared(&Terms {
        advance: 300,
        ..s.bonded()
    });
    unblock(&s, id);
    s.gains(400, 700);
}

#[test]
fn d09_refusal_after_paid_reservations_rest_of_bond_10_to_owner() {
    let s = setup();
    let id = s.declared(&s.bonded());
    s.c().validate(&id, &900);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    s.c().reject(&id);
    s.wait(BLOCK + 1);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Accepted);
    s.gains(990, 110);
    s.conserved(0);
}

#[test]
fn d09_a_refusal_stands_after_the_foreman_is_replaced() {
    let s = setup();
    let id = s.declared(&s.bonded());
    s.c().reject(&id);
    s.c().replace_foreman(&id, &Address::generate(&s.env));
    s.wait(BLOCK + 1);
    s.c().execute(&id);
    s.gains(0, 1_100);
    s.conserved(0);
}

#[test]
fn d09_a_validation_after_a_refusal_erases_it() {
    let s = setup();
    let id = s.declared(&s.bonded());
    s.c().reject(&id);
    s.c().validate(&id, &1_000);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    s.gains(1_100, 0);
    s.conserved(0);
}

#[test]
fn d09_without_a_foreman_neither_silence_nor_refusal_gives_the_bond() {
    for refused in [false, true] {
        let s = setup();
        let t = Terms {
            foreman: None,
            ..s.bonded()
        };
        let id = s.declared(&t);
        err(s.c().try_contest(&id), Error::BadState);
        if refused {
            s.c().reject(&id);
            assert_eq!(s.signers(), std::slice::from_ref(&s.buyer));
        }
        s.wait(BLOCK + 1);
        s.c().execute(&id);
        s.gains(100, 1_000);
        s.conserved(0);
    }
}

#[test]
fn d09_the_owner_refusal_does_not_become_that_of_an_added_foreman() {
    let s = setup();
    let t = Terms {
        foreman: None,
        ..s.bonded()
    };
    let id = s.declared(&t);
    s.c().reject(&id);
    s.c().replace_foreman(&id, &s.foreman);
    s.wait(BLOCK + 1);
    s.c().execute(&id);
    s.gains(100, 1_000);
    s.conserved(0);
}

#[test]
fn d10_too_early_or_twice() {
    let s = setup();
    let id = s.ordered(&s.bonded());
    err(s.c().try_execute(&id), Error::TooEarly);
    s.gains(0, 0);
    s.at(DEADLINE + 1);
    s.c().execute(&id);
    err(s.c().try_execute(&id), Error::BadState);
    s.gains(0, 1_100);
    s.conserved(0);
}

#[test]
fn d11_withdrawing_locked_money() {
    let s = setup();
    let id = s.ordered(&s.bonded());
    err(s.c().try_execute(&id), Error::TooEarly);
    s.only(&s.buyer, "settle", (id, 1_000i128, 0i128, 0i128));
    assert!(s.c().try_settle(&id, &1_000, &0, &0).is_err());
    assert!(s.core().try_withdraw(&s.buyer, &1_000).is_err());
    s.conserved(1_100);
}

#[test]
fn d12_advance_then_default() {
    let s = setup();
    let t = Terms {
        advance: 300,
        ..s.bonded()
    };
    let id = s.ordered(&t);
    s.at(DEADLINE + 1);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Cancelled);
    s.gains(300, 800);
    assert_eq!((s.net(&s.seller), s.net(&s.buyer)), (200, -200));
    s.conserved(0);
}

#[test]
fn d13_reservations_not_lifted_artisan_900_and_90_owner_100_and_10() {
    let s = setup();
    let id = s.declared(&s.bonded());
    s.c().validate(&id, &900);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    s.gains(990, 0);
    s.conserved(110);
    s.wait(BLOCK);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Accepted);
    s.gains(990, 110);
    assert_eq!((s.net(&s.seller), s.net(&s.buyer)), (890, -890));
    s.conserved(0);
}

#[test]
fn d13_contested_reservations_same_amounts_at_resolution() {
    let s = setup();
    let id = s.declared(&s.bonded());
    s.c().validate(&id, &900);
    s.c().contest(&id);
    // The contest turns the foreman's word neither into a refusal nor into silence.
    s.gains(0, 0);
    s.wait(BLOCK + 1);
    s.c().execute(&id);
    s.gains(990, 110);
    s.conserved(0);
}

#[test]
fn d13_pro_rata_rounded_for_the_owner_and_cumulative() {
    let s = setup();
    let t = Terms {
        contest_delay: 0,
        ..s.bonded()
    };
    let id = s.declared(&t);
    s.c().validate(&id, &905);
    assert_eq!(s.order(id).bond, 10);
    s.gains(995, 0);
    // Second partial lifting: the total returned follows the total approved, with no accumulated rounding.
    s.c().validate(&id, &999);
    assert_eq!(s.order(id).bond, 1);
    s.gains(1_098, 0);
    s.wait(BLOCK + 1);
    s.c().execute(&id);
    s.gains(1_098, 2);
    s.conserved(0);
}

#[test]
fn d13_pro_rata_on_the_net_amount_after_penalty() {
    let s = setup();
    let t = Terms {
        bond: 100,
        contest_delay: 0,
        ..s.late()
    };
    let id = s.ordered(&t);
    s.at(DEADLINE + 2 * PERIOD);
    s.c().declare_delivery(&id, &s.proof());
    // Penalty 100: 450 out of 900, half.
    s.c().validate(&id, &450);
    s.gains(500, 0);
    s.wait(BLOCK + 1);
    s.c().execute(&id);
    s.gains(500, 600);
    s.conserved(0);
}

#[test]
fn d13_reservations_with_advance_then_agreement_or_owner_validation() {
    for agreed in [false, true] {
        let s = setup();
        let t = Terms {
            advance: 300,
            contest_delay: 0,
            ..s.bonded()
        };
        let id = s.declared(&t);
        s.c().validate(&id, &900);
        s.gains(990, 0);
        if agreed {
            // Only 10 of bond remain to be shared.
            err(s.c().try_settle(&id, &100, &50, &11), Error::BadAmount);
            s.c().settle(&id, &100, &50, &4);
            s.gains(1_044, 56);
        } else {
            s.c().accept(&id);
            s.gains(1_100, 0);
        }
        s.conserved(0);
    }
}

#[test]
fn d14_unilateral_replacement() {
    let s = setup();
    let id = s.declared(&s.bonded());
    let new = Address::generate(&s.env);
    for who in [&s.buyer, &s.seller, &s.foreman] {
        s.only(who, "replace_foreman", (id, new.clone()));
        assert!(s.c().try_replace_foreman(&id, &new).is_err());
    }
    assert_eq!(s.order(id).terms.foreman, Some(s.foreman.clone()));
    s.env.mock_all_auths();
    err(s.c().try_replace_foreman(&id, &s.buyer), Error::BadTerms);
}

#[test]
fn d15_defect_during_the_warranty() {
    let s = setup();
    let id = s.declared(&s.retained());
    s.c().accept(&id);
    s.wait(WARRANTY);
    s.c().flag_defect(&id);
    assert_eq!(s.signers(), std::slice::from_ref(&s.foreman));
    err(s.c().try_flag_defect(&id), Error::BadState);
    s.wait(1);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(BLOCK - 1);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    err(s.c().try_clear_defect(&id), Error::TooLate);
    s.c().execute(&id);
    s.gains(950, 50);
    s.conserved(0);
    assert_eq!(s.engagements(&s.seller), 0);
}

#[test]
fn d15_defect_lifted_or_settled() {
    let s = setup();
    let id = s.declared(&s.retained());
    s.c().accept(&id);
    s.c().flag_defect(&id);
    s.c().clear_defect(&id);
    s.wait(WARRANTY + 1);
    err(s.c().try_flag_defect(&id), Error::TooLate);
    s.c().execute(&id);
    s.gains(1_000, 0);
    // Agreement on the blocked retention.
    let id = s.declared(&Terms {
        deliver_until: s.now() + 180,
        end_limit: s.now() + 180,
        offer_until: s.now() + 60,
        ..s.retained()
    });
    s.c().accept(&id);
    s.c().flag_defect(&id);
    s.c().settle(&id, &50, &20, &0);
    s.gains(1_970, 30);
    s.conserved(0);
}
