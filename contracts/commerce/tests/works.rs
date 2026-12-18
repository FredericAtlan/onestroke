//! Building work, working scenarios F1 to F14.
mod common;
use common::*;
use settlement_commerce::{Error, Share, State, Terms};
use soroban_sdk::{testutils::Address as _, Address, Vec};

#[test]
fn f01_normal_path() {
    let s = setup();
    // Contest delay of 1 min.
    let id = s.declared(&s.bonded());
    s.c().validate(&id, &1_000);
    assert_eq!(s.signers(), std::slice::from_ref(&s.foreman));
    s.gains(0, 0);
    s.wait(CONTEST);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Accepted);
    s.gains(1_100, 0);
    assert_eq!((s.net(&s.seller), s.net(&s.buyer)), (1_000, -1_000));
    s.conserved(0);
    // Zero delay: the foreman's signature pays immediately.
    let s = setup();
    let t = Terms {
        contest_delay: 0,
        ..s.bonded()
    };
    let id = s.declared(&t);
    s.c().validate(&id, &1_000);
    assert_eq!(s.state(id), State::Accepted);
    s.gains(1_100, 0);
    assert_eq!(s.engagements(&s.seller), 0);
    assert_eq!(s.engagements(&s.buyer), 0);
    s.conserved(0);
}

#[test]
fn f02_the_owner_validates_alone() {
    let s = setup();
    let t = Terms {
        foreman: None,
        ..s.bonded()
    };
    let id = s.declared(&t);
    err(s.c().try_validate(&id, &1_000), Error::NotAllowed);
    s.c().accept(&id);
    assert_eq!(s.signers(), std::slice::from_ref(&s.buyer));
    assert_eq!(s.state(id), State::Accepted);
    s.gains(1_100, 0);
    s.conserved(0);
}

#[test]
fn f03_deadline_with_nothing_done() {
    let s = setup();
    let id = s.ordered(&s.bonded());
    s.conserved(1_100);
    s.at(DEADLINE);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    // A bot: no signature.
    s.env.set_auths(&[]);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Cancelled);
    s.gains(0, 1_100);
    assert_eq!((s.net(&s.seller), s.net(&s.buyer)), (-100, 100));
    s.conserved(0);
}

#[test]
fn f04_manual_refund() {
    let s = setup();
    let id = s.ordered(&s.bonded());
    s.at(DEADLINE + 1);
    // The bot is stopped: the owner calls themselves, same function, same amounts.
    s.only(&s.buyer, "execute", (id,));
    s.c().execute(&id);
    s.gains(0, 1_100);
    s.conserved(0);
}

#[test]
fn f05_extension() {
    let s = setup();
    let id = s.ordered(&s.bonded());
    s.at(DEADLINE - 1);
    err(s.c().try_extend(&id, &DEADLINE), Error::BadTerms);
    s.c().extend(&id, &(DEADLINE + 300));
    assert_eq!(s.signers(), std::slice::from_ref(&s.buyer));
    // At the old deadline, nothing to execute.
    s.at(DEADLINE + 1);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.at(DEADLINE + 300);
    s.c().declare_delivery(&id, &s.proof());
    s.c().validate(&id, &1_000);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    s.gains(1_100, 0);
    s.conserved(0);
    // Past the completion deadline, no more extension: the money is refundable.
    let s = setup();
    let id = s.ordered(&s.bonded());
    s.at(DEADLINE + 1);
    err(s.c().try_extend(&id, &(DEADLINE + 300)), Error::TooLate);
}

#[test]
fn f06_lateness() {
    let s = setup();
    let id = s.ordered(&s.late());
    s.at(DEADLINE + 2 * PERIOD);
    s.c().declare_delivery(&id, &s.proof());
    assert_eq!(s.order(id).penalty, 100);
    err(s.c().try_validate(&id, &901), Error::BadAmount);
    s.c().validate(&id, &900);
    // The foreman's slowness does not change the penalty.
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    s.gains(900, 100);
    s.conserved(0);
}

#[test]
fn f07_shared_payment() {
    let s = setup();
    let mut t = s.terms();
    t.shares = Vec::from_array(
        &s.env,
        [Share {
            to: s.carrier.clone(),
            bps: 4_000,
        }],
    );
    s.c().propose_order(&t);
    assert!(s.signers().contains(&s.carrier));
    let id = s.declared(&t);
    s.c().accept(&id);
    assert_eq!(s.internal(&s.seller), 600);
    assert_eq!(s.internal(&s.carrier), 400);
    s.conserved(0);
}

#[test]
fn f08_warranty_retention() {
    let s = setup();
    let id = s.declared(&s.retained());
    s.c().accept(&id);
    s.gains(950, 0);
    assert_eq!(s.order(id).held, 50);
    assert_eq!(s.engagements(&s.seller), 1);
    s.conserved(50);
    s.wait(WARRANTY);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    s.c().execute(&id);
    s.gains(1_000, 0);
    s.conserved(0);
    assert_eq!(s.engagements(&s.seller), 0);
    err(s.c().try_execute(&id), Error::BadState);
}

#[test]
fn f09_staged_works() {
    let s = setup();
    let t = s.bonded();
    let ids: std::vec::Vec<u64> = (0..5).map(|_| s.ordered(&t)).collect();
    s.conserved(5_500);
    for &id in ids.iter().filter(|&&id| id != ids[2]) {
        s.c().declare_delivery(&id, &s.proof());
        s.c().validate(&id, &1_000);
    }
    s.at(DEADLINE + 1);
    for &id in &ids {
        s.c().execute(&id);
    }
    s.gains(4_400, 1_100);
    // The abandoned stage is taken over by another artisan.
    let mut again: Terms = s.bonded();
    again.seller = s.carrier.clone();
    again.offer_until = s.now() + 60;
    again.deliver_until = s.now() + 180;
    again.end_limit = again.deliver_until;
    let id = s.declared(&again);
    s.c().accept(&id);
    assert_eq!(s.internal(&s.carrier), 1_100);
    assert_eq!(s.net(&s.buyer), -4_900);
    s.conserved(0);
}

#[test]
fn f10_plan_signed_by_three() {
    let s = setup();
    let stage = |end: u64| {
        let mut t = s.late();
        t.bond = 100;
        t.deliver_until = START + end;
        t.end_limit = START + end + 900;
        t
    };
    let ids = s.plan(&[stage(180), stage(360), stage(540)]);
    // A single authorisation per party, for the whole plan.
    let signers = s.signers();
    assert_eq!(signers.len(), 3);
    for who in [&s.buyer, &s.seller, &s.foreman] {
        assert!(signers.contains(who));
    }
    s.conserved(3_300);
    assert_eq!(s.wallet(&s.buyer), WALLET - 3_000);
    assert_eq!(s.wallet(&s.seller), WALLET - 300);
    // Stage 1 on time, stage 2 one period late, stage 3 two.
    for (i, late) in [0, PERIOD, 2 * PERIOD].into_iter().enumerate() {
        let id = ids.get_unchecked(i as u32);
        s.at(START + 180 * (i as u64 + 1) + late);
        s.c().declare_delivery(&id, &s.proof());
        s.c().validate(&id, &[1_000, 950, 900][i]);
        s.wait(CONTEST + 1);
        s.c().execute(&id);
    }
    s.gains(2_850 + 300, 150);
    s.conserved(0);
    for who in [&s.seller, &s.buyer] {
        assert_eq!(s.engagements(who), 0);
    }
}

#[test]
fn f10_without_the_three_signatures_nothing_is_locked() {
    let s = setup();
    let stages = Vec::from_array(&s.env, [s.terms(), s.terms()]);
    for who in [&s.buyer, &s.seller, &s.foreman] {
        s.only(who, "sign_plan", (stages.clone(),));
        assert!(s.c().try_sign_plan(&stages).is_err());
    }
    s.conserved(0);
    // Stages with different parties, or on credit, are refused.
    s.env.mock_all_auths();
    for change in [
        (|s: &S, t: &mut Terms| t.seller = s.carrier.clone()) as fn(&S, &mut Terms),
        |s, t| t.foreman = Some(Address::generate(&s.env)),
        |_, t| t.foreman = None,
        |_, t| t.secured = false,
    ] {
        let mut other = s.terms();
        change(&s, &mut other);
        let bad = Vec::from_array(&s.env, [s.terms(), other]);
        err(s.c().try_sign_plan(&bad), Error::BadTerms);
    }
    err(s.c().try_sign_plan(&Vec::new(&s.env)), Error::BadTerms);
}

#[test]
fn f11_advance() {
    let s = setup();
    let t = Terms {
        advance: 300,
        ..s.bonded()
    };
    let id = s.ordered(&t);
    s.gains(300, 0);
    s.conserved(800);
    s.c().declare_delivery(&id, &s.proof());
    s.c().validate(&id, &1_000);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    s.gains(1_100, 0);
    s.conserved(0);
}

#[test]
fn f11_advance_and_retention() {
    // The retention applies to the total: it is caught up on the balance.
    let s = setup();
    let t = Terms {
        advance: 300,
        ..s.retained()
    };
    let id = s.declared(&t);
    s.c().accept(&id);
    s.gains(950, 0);
    s.conserved(50);
}

#[test]
fn f12_reservations_lifted() {
    for delay in [0, CONTEST] {
        let s = setup();
        let t = Terms {
            contest_delay: delay,
            ..s.bonded()
        };
        let id = s.declared(&t);
        s.c().validate(&id, &900);
        if delay > 0 {
            s.wait(delay + 1);
            s.c().execute(&id);
        }
        assert_eq!(s.state(id), State::Blocked);
        // 900 and 90 of bond; 100 and 10 stay locked.
        s.gains(990, 0);
        assert_eq!(s.order(id).bond, 10);
        s.conserved(110);
        s.c().validate(&id, &1_000);
        if delay > 0 {
            s.wait(delay + 1);
            s.c().execute(&id);
        }
        assert_eq!(s.state(id), State::Accepted);
        s.gains(1_100, 0);
        s.conserved(0);
    }
}

#[test]
fn f13_foreman_replaced() {
    let s = setup();
    let id = s.declared(&s.bonded());
    let new = Address::generate(&s.env);
    s.c().replace_foreman(&id, &new);
    let signers = s.signers();
    assert!(signers.contains(&s.buyer) && signers.contains(&s.seller));
    // The former foreman is refused.
    s.only(&s.foreman, "validate", (id, 1_000i128));
    assert!(s.c().try_validate(&id, &1_000).is_err());
    s.only(&new, "validate", (id, 1_000i128));
    s.c().validate(&id, &1_000);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    s.gains(1_100, 0);
    s.env.mock_all_auths();
    err(s.c().try_replace_foreman(&id, &s.foreman), Error::BadState);
}

#[test]
fn f14_very_late() {
    let s = setup();
    let ids = s.plan(&[s.late()]);
    let id = ids.get_unchecked(0);
    s.at(DEADLINE + 700);
    s.c().declare_delivery(&id, &s.proof());
    assert_eq!(s.order(id).penalty, 500);
    s.c().validate(&id, &500);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    s.gains(500, 500);
    s.conserved(0);
}

#[test]
fn f10_the_plan_beneficiaries_sign_too_four_at_most() {
    let s = setup();
    let mut t = s.terms();
    t.shares = Vec::from_array(
        &s.env,
        [Share {
            to: s.carrier.clone(),
            bps: 4_000,
        }],
    );
    s.plan(&[t.clone(), t.clone()]);
    assert!(s.signers().contains(&s.carrier));
    let stages: std::vec::Vec<Terms> = (0..5)
        .map(|_| {
            let mut x = t.clone();
            x.shares = Vec::from_array(
                &s.env,
                [Share {
                    to: s.member(),
                    bps: 100,
                }],
            );
            x
        })
        .collect();
    let mut v = Vec::new(&s.env);
    for x in stages {
        v.push_back(x);
    }
    err(s.c().try_sign_plan(&v), Error::BadTerms);
}
