//! Pay-by-time, scenarios C1 to C6: rate 10 per second, window 25 s, retention 5%.
mod common;
use common::*;
use settlement_commerce::Error;
use soroban_sdk::testutils::Address as _;
use soroban_sdk::Address;

fn check_ins(s: &S, id: u64, times: u32) {
    for _ in 0..times {
        s.c().check_in(&id);
        s.wait(25);
    }
}

#[test]
fn c01_regular_check_ins_up_to_the_cap() {
    let s = setup();
    let id = s.c().open_stream(&s.stream_terms(1_000));
    assert!(s.signers().contains(&s.buyer) && s.signers().contains(&s.seller));
    s.conserved(1_000);
    check_ins(&s, id, 2);
    assert_eq!(s.c().withdraw(&id), 475);
    check_ins(&s, id, 2);
    assert_eq!(s.flow(id).earned, 1_000);
    s.c().check_in(&id);
    s.wait(25);
    assert_eq!(s.flow(id).earned, 1_000);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    s.env.set_auths(&[]);
    s.c().execute(&id);
    s.gains(950, 0);
    s.conserved(50);
    s.wait(WARRANTY);
    err(s.c().try_execute(&id), Error::TooEarly);
    s.wait(1);
    s.c().execute(&id);
    s.gains(1_000, 0);
    s.conserved(0);
    assert_eq!(s.engagements(&s.seller), 0);
    assert_eq!(s.engagements(&s.buyer), 0);
    err(s.c().try_execute(&id), Error::BadState);
}

/// Two check-ins, then the artisan disappears and the owner stops.
fn abandoned(s: &S) -> u64 {
    let id = s.c().open_stream(&s.stream_terms(1_000));
    check_ins(s, id, 2);
    s.wait(500);
    s.c().stop(&id, &s.buyer);
    id
}

#[test]
fn c02_the_artisan_stops_checking_in() {
    let s = setup();
    let id = abandoned(&s);
    assert_eq!(s.flow(id).earned, 500);
    s.gains(475, 500);
    s.conserved(25);
    s.wait(WARRANTY + 1);
    s.c().execute(&id);
    s.gains(500, 500);
    s.conserved(0);
}

#[test]
fn c03_a_second_artisan_takes_over() {
    let s = setup();
    abandoned(&s);
    let mut t = s.stream_terms(500);
    t.worker = s.carrier.clone();
    let id = s.c().open_stream(&t);
    check_ins(&s, id, 2);
    s.wait(1);
    s.c().execute(&id);
    assert_eq!(s.internal(&s.carrier), 475);
    s.conserved(50);
}

#[test]
fn c04_stopped_midway() {
    let s = setup();
    let id = s.c().open_stream(&s.stream_terms(1_000));
    s.c().check_in(&id);
    s.wait(10);
    s.c().stop(&id, &s.buyer);
    s.gains(95, 900);
    s.conserved(5);
    err(s.c().try_check_in(&id), Error::BadState);
    err(s.c().try_withdraw(&id), Error::BadState);
    err(s.c().try_stop(&id, &s.buyer), Error::BadState);
}

#[test]
fn c05_pause_too_long() {
    let s = setup();
    let id = s.c().open_stream(&s.stream_terms(1_000));
    s.c().check_in(&id);
    s.wait(10);
    s.c().pause(&id);
    err(s.c().try_check_in(&id), Error::BadState);
    s.wait(60);
    assert_eq!(s.flow(id).earned, 100);
    err(s.c().try_stop(&id, &s.seller), Error::TooEarly);
    s.wait(1);
    s.c().stop(&id, &s.seller);
    s.gains(95, 900);
    s.conserved(5);
}

#[test]
fn c05_the_pause_is_bounded_in_total() {
    let s = setup();
    let id = s.c().open_stream(&s.stream_terms(1_000));
    s.c().pause(&id);
    s.wait(60);
    s.c().resume(&id);
    err(s.c().try_pause(&id), Error::BadState);
    // Pause time is not paid.
    assert_eq!(s.flow(id).earned, 0);
}

#[test]
fn c06_wrong_person() {
    let s = setup();
    let id = s.c().open_stream(&s.stream_terms(1_000));
    s.c().check_in(&id);
    s.wait(10);
    let stranger = Address::generate(&s.env);
    for who in [&stranger, &s.buyer] {
        s.only(who, "check_in", (id,));
        assert!(s.c().try_check_in(&id).is_err());
        s.only(who, "withdraw", (id,));
        assert!(s.c().try_withdraw(&id).is_err());
    }
    for who in [&stranger, &s.seller] {
        s.only(who, "pause", (id,));
        assert!(s.c().try_pause(&id).is_err());
        s.only(who, "raise_cap", (id, 10i128));
        assert!(s.c().try_raise_cap(&id, &10).is_err());
    }
    s.only(&stranger, "stop", (id, s.buyer.clone()));
    assert!(s.c().try_stop(&id, &s.buyer).is_err());
    s.env.mock_all_auths();
    err(s.c().try_stop(&id, &stranger), Error::NotAllowed);
    err(s.c().try_stop(&id, &s.seller), Error::TooEarly);
    s.conserved(1_000);
}

#[test]
fn c07_cap_raised_and_end_of_contract() {
    let s = setup();
    let id = s.c().open_stream(&s.stream_terms(200));
    s.c().check_in(&id);
    s.wait(25);
    s.c().raise_cap(&id, &300);
    s.conserved(500);
    // Capped time is not caught up.
    assert_eq!(s.flow(id).earned, 200);
    s.c().check_in(&id);
    s.wait(10);
    assert_eq!(s.flow(id).earned, 300);
    assert_eq!(s.c().withdraw(&id), 285);
    // Nobody moves: at the end of the contract anyone closes it. Only the window counts.
    s.wait(3_600);
    s.c().execute(&id);
    s.gains(428, 50);
    s.conserved(22);
    s.wait(WARRANTY + 1);
    s.c().execute(&id);
    s.gains(450, 50);
    s.conserved(0);
}
