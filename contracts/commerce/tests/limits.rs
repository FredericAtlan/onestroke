//! Worst case of a plan: 16 stages, 4 beneficiaries, advance, bond, foreman, 64 members.
//! The test host applies the mainnet limits (entries, bytes, events).
mod common;
use common::*;
use settlement_commerce::{Error, Share, Terms};
use settlement_core::CoreClient;
use soroban_sdk::{testutils::Address as _, xdr::ToXdr, Address, Vec};

fn worst(s: &mut S, stages: u32) -> Vec<Terms> {
    // The parties are at the end of the list: each member lookup is the longest.
    while s.core().members().len() < 58 {
        s.member();
    }
    (s.seller, s.buyer) = (s.member(), s.member());
    let mut shares = Vec::new(&s.env);
    for _ in 0..4 {
        shares.push_back(Share {
            to: s.member(),
            bps: 1_000,
        });
    }
    assert_eq!(s.core().members().len(), 64);
    let mut out = Vec::new(&s.env);
    for _ in 0..stages {
        let mut t = s.retained();
        t.bond = 100;
        t.advance = 300;
        t.shares = shares.clone();
        out.push_back(t);
    }
    out
}

fn report(s: &S, label: &str) {
    let r = s.env.cost_estimate().resources();
    println!(
        "{label}: instructions={} mem={} writes={} bytes written={} disk reads={} events={}",
        r.instructions,
        r.mem_bytes,
        r.write_entries,
        r.write_bytes,
        r.disk_read_entries,
        r.contract_events_size_bytes
    );
}

fn play(s: &S, stages: &Vec<Terms>) {
    let size = stages.clone().to_xdr(&s.env).len();
    println!("sign_plan argument: {size} bytes");
    let ids = s.c().sign_plan(stages);
    report(s, "sign_plan");
    let r = s.env.cost_estimate().resources();
    assert!(r.instructions < 400_000_000 && r.mem_bytes < 41_943_040);
    assert_eq!(ids.len(), stages.len());
    let id = ids.last().unwrap();
    s.c().declare_delivery(&id, &s.proof());
    s.c().validate(&id, &1_000);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    report(s, "execute");
}

#[test]
fn the_worst_plan_fits_within_the_limits() {
    let mut s = setup();
    let stages = worst(&mut s, 16);
    play(&s, &stages);
}

#[test]
fn seventeen_stages_are_refused() {
    let s = setup();
    let mut stages = Vec::new(&s.env);
    for _ in 0..17 {
        stages.push_back(s.terms());
    }
    err(s.c().try_sign_plan(&stages), Error::BadTerms);
}

/// Real instructions, on the compiled contracts: `stellar contract build`, then
/// `cargo test -p settlement-commerce --test limits -- --ignored --nocapture`.
#[test]
#[ignore]
fn measure_on_the_compiled_contracts() {
    let dir = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../target/wasm32v1-none/release"
    );
    let core_wasm = std::fs::read(format!("{dir}/settlement_core.wasm")).unwrap();
    let commerce_wasm = std::fs::read(format!("{dir}/settlement_commerce.wasm")).unwrap();
    let mut s = setup();
    // The host copies the observed authorisations into a side budget that 17 KB of arguments
    // exhaust: the limits are lifted and the measurements compared by hand (400 M, 40 MB).
    s.env.cost_estimate().disable_resource_limits();
    s.env.cost_estimate().budget().reset_unlimited();
    let admin = Address::generate(&s.env);
    s.core = s
        .env
        .register(core_wasm.as_slice(), (admin, config(&s.env, &s.token)));
    s.commerce = s.env.register(commerce_wasm.as_slice(), (s.core.clone(),));
    CoreClient::new(&s.env, &s.core).set_commerce(&s.commerce);
    (s.seller, s.buyer, s.carrier) = (s.member(), s.member(), s.member());
    let stages = worst(&mut s, 16);
    play(&s, &stages);
}
