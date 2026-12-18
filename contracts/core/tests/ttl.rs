//! Lifetime: entries go straight to about 120 days; the instance and code climb there
//! in steps of about 30 days, from the constructor and then on writes.
mod common;

use common::{config, setup, Setup};
use settlement_core::{Core, Key};
use soroban_sdk::testutils::{
    storage::{Instance, Persistent},
    Address as _, Deployer, Ledger,
};
use soroban_sdk::Address;

const TARGET: u32 = 2_073_600;
const DAY: u32 = 17_280;
const STEP: u32 = 518_400;
/// Starting duration of a new entry on the test host.
const BIRTH: u32 = 4_095;

fn instance_ttl(s: &Setup) -> u32 {
    s.env
        .as_contract(&s.core, || s.env.storage().instance().get_ttl())
}

fn members_ttl(s: &Setup) -> u32 {
    s.env.as_contract(&s.core, || {
        s.env.storage().persistent().get_ttl(&Key::Members)
    })
}

fn advance(s: &Setup, ledgers: u32) {
    let now = s.env.ledger().sequence();
    s.env.ledger().set_sequence_number(now + ledgers);
}

/// Three writes after the constructor.
fn warmed() -> Setup {
    let s = setup();
    for _ in 0..3 {
        s.client().invite(&Address::generate(&s.env));
    }
    s
}

#[test]
fn the_instance_climbs_one_step_at_a_time() {
    let s = setup();
    assert_eq!(instance_ttl(&s), BIRTH + STEP);
    for n in 2..=3 {
        s.client().invite(&Address::generate(&s.env));
        assert_eq!(instance_ttl(&s), BIRTH + n * STEP);
        assert_eq!(members_ttl(&s), TARGET);
    }
    s.client().invite(&Address::generate(&s.env));
    assert_eq!(instance_ttl(&s), TARGET);
}

#[test]
fn a_write_extends_again_after_a_day_and_not_before() {
    let s = warmed();
    assert_eq!((members_ttl(&s), instance_ttl(&s)), (TARGET, TARGET));
    advance(&s, DAY - 1);
    s.client().invite(&Address::generate(&s.env));
    assert_eq!(members_ttl(&s), TARGET - DAY + 1);
    assert_eq!(instance_ttl(&s), TARGET - DAY + 1);
    advance(&s, 2);
    s.client().invite(&Address::generate(&s.env));
    assert_eq!((members_ttl(&s), instance_ttl(&s)), (TARGET, TARGET));
}

/// A network whose maximum is shorter than the target does not make the call fail.
#[test]
fn a_shorter_network_maximum_wins() {
    let s = setup();
    s.env.ledger().set_max_entry_ttl(100_000);
    let core = s.env.register(Core, (s.admin, config(&s.env, &s.token)));
    let (ttl, max) = s.env.as_contract(&core, || {
        let storage = s.env.storage();
        (storage.instance().get_ttl(), storage.max_ttl())
    });
    assert!(max < TARGET);
    assert_eq!(ttl, max);
}

/// The code only exists for a compiled contract: `stellar contract build` first.
#[test]
#[ignore]
fn the_constructor_extends_the_code_by_one_step() {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../target/wasm32v1-none/release/settlement_core.wasm"
    );
    let wasm = std::fs::read(path).expect("run first: stellar contract build");
    let s = setup();
    let core = s
        .env
        .register(wasm.as_slice(), (s.admin, config(&s.env, &s.token)));
    let fee = s.env.cost_estimate().fee();
    println!(
        "constructor: estimated rent {} stroops",
        fee.persistent_entry_rent
    );
    let d = s.env.deployer();
    assert_eq!(d.get_contract_instance_ttl(&core), BIRTH + STEP);
    assert_eq!(d.get_contract_code_ttl(&core), BIRTH + STEP);
}
