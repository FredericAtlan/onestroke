mod common;

use common::{config, setup, Setup};
use settlement_core::{Core, Debt, Error, Key};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    Address, BytesN, Env, Vec,
};

fn refused<T: core::fmt::Debug, E: core::fmt::Debug>(
    r: Result<T, Result<soroban_sdk::Error, E>>,
    e: Error,
) {
    match r {
        Err(Ok(x)) => assert_eq!(
            x,
            soroban_sdk::Error::from_contract_error(e as u32),
            "{e:?}"
        ),
        other => panic!("expected refusal {e:?}, got {other:?}"),
    }
}

fn bytes(env: &Env) -> BytesN<32> {
    BytesN::from_array(env, &[7; 32])
}

/// Members with their internal balance already deposited.
fn circle(s: &Setup, balances: &[i128]) -> std::vec::Vec<Address> {
    balances
        .iter()
        .map(|&b| {
            let who = s.member(b);
            if b > 0 {
                s.client().deposit(&who, &b);
            }
            who
        })
        .collect()
}

fn debts(s: &Setup, m: &[Address], list: &[(usize, usize, i128)]) -> std::vec::Vec<u64> {
    list.iter()
        .map(|&(d, c, a)| s.client().register_debt(&m[d], &m[c], &a, &bytes(&s.env)))
        .collect()
}

fn balances(s: &Setup, m: &[Address]) -> std::vec::Vec<i128> {
    m.iter().map(|a| s.client().member(a).1).collect()
}

/// Tokens held = internal balances (credit reserves are tested separately).
fn conserved(s: &Setup, m: &[Address]) {
    assert_eq!(s.balance(&s.core), balances(s, m).iter().sum::<i128>());
}

/// Edits the debts in storage, for what only the commerce contract can create.
fn patch_debt(s: &Setup, index: u32, f: impl FnOnce(&mut Debt)) {
    s.env.as_contract(&s.core, || {
        let store = s.env.storage().persistent();
        let mut ds: Vec<Debt> = store.get(&Key::Debts).unwrap();
        let mut d = ds.get_unchecked(index);
        f(&mut d);
        ds.set(index, d);
        store.set(&Key::Debts, &ds);
    });
}

const RING: [(usize, usize, i128); 6] = [
    (0, 1, 100),
    (2, 1, 60),
    (1, 3, 30),
    (0, 2, 70),
    (3, 0, 80),
    (3, 2, 70),
];

const PILOT: [(usize, usize, i128); 6] = [
    (0, 1, 9_000),
    (0, 2, 6_000),
    (2, 3, 6_000),
    (3, 4, 6_000),
    (4, 0, 4_000),
    (1, 3, 15_000),
];

#[test]
fn r1_everything_payable_is_settled_at_close() {
    let s = setup();
    let m = circle(&s, &[90, 0, 0, 120]);
    debts(&s, &m, &RING);
    s.client().close_round(&m[0]);
    assert!(s.client().round().is_none());
    assert!(s.client().debts().is_empty());
    assert_eq!(balances(&s, &m), [0, 130, 80, 0]);
    conserved(&s, &m);
    let last = s.client().last_settlement().unwrap();
    assert_eq!(
        (last.mask, last.score, last.solver),
        (0b111111, 1_640, None)
    );
    assert_eq!(last.debts.len(), 6);
    assert_eq!(last.balances_before.get_unchecked(0), 90);
    // Payment record: amounts settled on time by the debtor.
    assert_eq!(s.client().member(&m[0]).6, 170);
    assert_eq!(s.client().member(&m[0]).7, 0);
}

#[test]
fn r2_the_best_of_all_masks_is_c_b_d() {
    let s = setup();
    let m = circle(&s, &[90, 0, 0, 0]);
    debts(&s, &m, &RING);
    let n = s.client().close_round(&m[0]);
    let solver = Address::generate(&s.env);
    for mask in 1u64..64 {
        let _ = s.client().try_propose(&solver, &n, &mask);
    }
    let r = s.client().round().unwrap();
    assert_eq!((r.best_mask, r.best_score), (0b001110, 640));
    refused(s.client().try_finalize(&n), Error::TooEarly);
    s.wait(121);
    s.client().finalize(&n);
    assert_eq!(balances(&s, &m), [20, 30, 10, 30]);
    conserved(&s, &m);
    let left = s.client().debts();
    assert_eq!(left.len(), 3);
    assert!(left.iter().all(|d| d.age == 1));
}

#[test]
fn r3_the_exact_solver_beats_the_greedy_one() {
    let s = setup();
    let m = circle(&s, &[10_000, 1_000, 0, 0, 0]);
    debts(&s, &m, &PILOT);
    let n = s.client().close_round(&s.admin);
    let greedy = Address::generate(&s.env);
    let exact = Address::generate(&s.env);
    s.client().propose(&greedy, &n, &0b000001);
    assert_eq!(s.client().round().unwrap().best_score, 36_000);
    s.client().propose(&exact, &n, &0b011110);
    assert_eq!(s.client().round().unwrap().best_score, 88_000);
    refused(
        s.client().try_propose(&greedy, &n, &0b000001),
        Error::NotBetter,
    );
    for mask in 1u64..64 {
        let _ = s.client().try_propose(&greedy, &n, &mask);
    }
    assert_eq!(s.client().round().unwrap().best_mask, 0b011110);
    s.wait(121);
    // Open to anyone: no authorisation required.
    s.env.set_auths(&[]);
    s.client().finalize(&n);
    assert!(s.env.auths().is_empty());
    assert_eq!(balances(&s, &m), [8_000, 1_000, 0, 0, 2_000]);
    conserved(&s, &m);
    assert_eq!(s.client().last_settlement().unwrap().solver, Some(exact));
}

#[test]
fn equal_scores_are_broken_by_count_then_oldest_debt() {
    let s = setup();
    let m = circle(&s, &[100, 0, 0, 0]);
    // The payer can only settle 100: {0}, {1}, {2,3} are worth 100.
    debts(&s, &m, &[(0, 1, 100), (0, 2, 100), (0, 3, 50), (0, 1, 50)]);
    let n = s.client().close_round(&m[0]);
    let p = Address::generate(&s.env);
    s.client().propose(&p, &n, &0b0010);
    refused(s.client().try_propose(&p, &n, &0b0010), Error::NotBetter);
    s.client().propose(&p, &n, &0b0001); // oldest
    refused(s.client().try_propose(&p, &n, &0b0010), Error::NotBetter);
    s.client().propose(&p, &n, &0b1100); // more debts
    refused(s.client().try_propose(&p, &n, &0b0001), Error::NotBetter);
}

#[test]
fn an_aged_debt_passes_before_a_bigger_one() {
    let s = setup();
    let m = circle(&s, &[0, 0, 0]);
    debts(&s, &m, &[(0, 1, 90)]);
    // Three rounds without a proposal.
    for _ in 0..3 {
        let n = s.client().close_round(&m[0]);
        s.wait(121);
        s.client().finalize(&n);
        s.wait(180);
    }
    assert!(s.client().last_settlement().is_none());
    assert_eq!(s.client().debts().get_unchecked(0).age, 3);
    // 90 x (4 + 3) = 630 ranks above 100 x 4 = 400.
    s.client().deposit(&funded(&s, &m[0], 100), &100);
    debts(&s, &m, &[(0, 2, 100)]);
    let n = s.client().close_round(&m[0]);
    s.client().propose(&m[2], &n, &0b10);
    s.client().propose(&m[1], &n, &0b01);
    assert_eq!(s.client().round().unwrap().best_score, 630);
}

#[test]
fn only_overdue_debts_age_and_only_manual_ones_expire() {
    let s = setup();
    let m = circle(&s, &[0, 0, 0]);
    debts(&s, &m, &[(0, 1, 10), (1, 2, 10), (2, 0, 10)]);
    // Nobody has anything, but the cycle would be payable: it is broken with the amounts.
    patch_debt(&s, 0, |d| d.amount = 30);
    patch_debt(&s, 1, |d| {
        d.amount = 20;
        d.manual = false;
    });
    patch_debt(&s, 2, |d| d.due = 10_000_000);
    for _ in 0..12 {
        let n = s.client().close_round(&m[0]);
        s.wait(121);
        s.client().finalize(&n);
        s.wait(180);
    }
    // The age is reached, but not the 30 days after the due date.
    assert_eq!(s.client().debts().len(), 3);
    s.wait(30 * 86_400);
    let n = s.client().close_round(&m[0]);
    s.wait(121);
    s.client().finalize(&n);
    let left = s.client().debts();
    assert_eq!(left.len(), 2);
    assert_eq!(
        (left.get_unchecked(0).amount, left.get_unchecked(0).age),
        (20, 13)
    );
    assert_eq!(
        (left.get_unchecked(1).amount, left.get_unchecked(1).age),
        (10, 0)
    );
}

#[test]
fn a_debt_is_retained_only_once_eligible() {
    let s = setup();
    let m = circle(&s, &[100, 0]);
    debts(&s, &m, &[(0, 1, 10)]);
    patch_debt(&s, 0, |d| d.eligible_from = 2_000_000);
    refused(s.client().try_close_round(&m[0]), Error::BadState);
    debts(&s, &m, &[(0, 1, 5)]);
    s.client().close_round(&m[0]);
    assert_eq!(balances(&s, &m), [95, 5]);
    assert_eq!(s.client().debts().len(), 1);
}

#[test]
fn a_late_payment_is_recorded_as_late() {
    let s = setup();
    let m = circle(&s, &[0, 0]);
    debts(&s, &m, &[(0, 1, 40)]);
    s.wait(86_401);
    s.client().deposit(&funded(&s, &m[0], 40), &40);
    s.client().close_round(&m[0]);
    let a = s.client().member(&m[0]);
    assert_eq!((a.6, a.7), (0, 40));
}

/// Adds tokens to the wallet of an existing member.
fn funded(s: &Setup, who: &Address, wallet: i128) -> Address {
    soroban_sdk::token::StellarAssetClient::new(&s.env, &s.token).mint(who, &wallet);
    who.clone()
}

#[test]
fn a_deposit_during_the_window_is_kept_but_does_not_count() {
    let s = setup();
    let m = circle(&s, &[0, 0]);
    debts(&s, &m, &[(0, 1, 40)]);
    let n = s.client().close_round(&m[0]);
    s.client().deposit(&funded(&s, &m[0], 50), &50);
    refused(s.client().try_propose(&m[1], &n, &1), Error::Insolvent);
    s.wait(121);
    s.client().finalize(&n);
    assert_eq!(balances(&s, &m), [50, 0]);
    s.wait(180);
    s.client().close_round(&m[0]);
    assert_eq!(balances(&s, &m), [10, 40]);
    conserved(&s, &m);
}

#[test]
fn the_retained_debtor_is_frozen_until_the_end() {
    let s = setup();
    let m = circle(&s, &[5, 8]);
    let ids = debts(&s, &m, &[(0, 1, 40)]);
    let n = s.client().close_round(&m[0]);
    refused(s.client().try_withdraw(&m[0], &1), Error::Frozen);
    refused(s.client().try_cancel_debt(&ids[0]), Error::Frozen);
    s.client().withdraw(&m[1], &8); // creditor: free
                                    // A debt typed in after closing is not retained.
    let later = debts(&s, &m, &[(1, 0, 3)]);
    assert_eq!(later.len(), 1);
    s.client().deposit(&funded(&s, &m[1], 3), &3); // the deposit remains allowed
    s.client().withdraw(&m[1], &3); // m[1] owes nothing in the round
    s.wait(121);
    s.client().finalize(&n);
    s.client().withdraw(&m[0], &5);
}

#[test]
fn deposit_and_withdraw_refusals() {
    let s = setup();
    let a = s.member(100);
    let stranger = Address::generate(&s.env);
    refused(s.client().try_deposit(&a, &0), Error::BadAmount);
    refused(s.client().try_deposit(&a, &-1), Error::BadAmount);
    refused(s.client().try_deposit(&stranger, &1), Error::NotMember);
    assert!(s.client().try_deposit(&a, &101).is_err()); // wallet too small
    s.client().deposit(&a, &100);
    assert_eq!(s.env.auths()[0].0, a);
    refused(s.client().try_withdraw(&a, &0), Error::BadAmount);
    refused(s.client().try_withdraw(&a, &101), Error::Insufficient);
    refused(s.client().try_withdraw(&stranger, &1), Error::NotMember);
    // A removed member keeps the right to settle.
    s.client().remove_member(&a);
    s.client().withdraw(&a, &100);
    assert_eq!(s.env.auths()[0].0, a);
    assert_eq!(s.balance(&a), 100);
    assert_eq!(s.balance(&s.core), 0);
}

#[test]
fn debt_registration_and_cancellation() {
    let s = setup();
    let m = circle(&s, &[0, 0]);
    let r = bytes(&s.env);
    let stranger = Address::generate(&s.env);
    refused(
        s.client().try_register_debt(&m[0], &m[0], &1, &r),
        Error::NotAllowed,
    );
    refused(
        s.client().try_register_debt(&m[0], &m[1], &0, &r),
        Error::BadAmount,
    );
    refused(
        s.client().try_register_debt(&m[0], &stranger, &1, &r),
        Error::NotMember,
    );
    for _ in 0..8 {
        s.client().register_debt(&m[0], &m[1], &1, &r);
    }
    assert_eq!(s.env.auths()[0].0, m[0]);
    refused(
        s.client().try_register_debt(&m[0], &m[1], &1, &r),
        Error::Quota,
    );
    let id = s.client().debts().get_unchecked(0).id;
    s.client().cancel_debt(&id);
    assert_eq!(s.env.auths()[0].0, m[1]);
    assert_eq!(s.client().debts().len(), 7);
    refused(s.client().try_cancel_debt(&id), Error::BadState);
}

#[test]
fn close_propose_and_finalize_refusals() {
    let s = setup();
    let m = circle(&s, &[0, 0]);
    let stranger = Address::generate(&s.env);
    refused(s.client().try_close_round(&m[0]), Error::BadState); // no debt
    refused(s.client().try_close_round(&stranger), Error::NotMember);
    refused(s.client().try_propose(&stranger, &1, &1), Error::StaleRound);
    refused(s.client().try_finalize(&1), Error::StaleRound);
    debts(&s, &m, &[(0, 1, 10)]);
    let n = s.client().close_round(&m[0]);
    assert_eq!(s.env.auths()[0].0, m[0]);
    refused(s.client().try_close_round(&m[0]), Error::BadState);
    refused(
        s.client().try_propose(&stranger, &(n + 1), &1),
        Error::StaleRound,
    );
    refused(s.client().try_propose(&stranger, &n, &0), Error::Mismatch);
    refused(
        s.client().try_propose(&stranger, &n, &0b10),
        Error::Mismatch,
    );
    refused(s.client().try_propose(&stranger, &n, &1), Error::Insolvent);
    refused(s.client().try_finalize(&(n + 1)), Error::StaleRound);
    // Exact bounds of the window.
    s.wait(120);
    refused(s.client().try_propose(&stranger, &n, &1), Error::Insolvent);
    refused(s.client().try_finalize(&n), Error::TooEarly);
    s.wait(1);
    refused(s.client().try_propose(&stranger, &n, &1), Error::TooLate);
    s.client().finalize(&n);
    refused(s.client().try_finalize(&n), Error::StaleRound);
    s.wait(179);
    refused(s.client().try_close_round(&m[0]), Error::TooEarly);
    s.wait(1);
    assert_eq!(s.client().close_round(&m[0]), n + 1);
}

#[test]
fn every_actor_must_sign() {
    let s = setup();
    let m = circle(&s, &[10, 0]);
    let ids = debts(&s, &m, &[(0, 1, 50)]);
    s.env.set_auths(&[]);
    assert!(s.client().try_deposit(&m[0], &1).is_err());
    assert!(s.client().try_withdraw(&m[0], &1).is_err());
    assert!(s
        .client()
        .try_register_debt(&m[0], &m[1], &1, &bytes(&s.env))
        .is_err());
    assert!(s.client().try_cancel_debt(&ids[0]).is_err());
    assert!(s.client().try_close_round(&m[0]).is_err());
    s.env.mock_all_auths();
    let n = s.client().close_round(&m[0]);
    s.env.set_auths(&[]);
    assert!(s.client().try_propose(&m[1], &n, &1).is_err());
}

/// 64 members, 64 debts (48 typed in, 16 from commerce), 32 lines; every debt but the last is settled.
fn worst_case(s: &Setup) -> u32 {
    worst_book(s, 1_000_000)
}

/// Closes a round on that book; `last` is the amount of the 64th debt.
fn worst_book(s: &Setup, last: i128) -> u32 {
    let wallet = |i: usize| if (40..48).contains(&i) { 400 } else { 0 };
    let m: std::vec::Vec<Address> = (0..64).map(|i| s.member(wallet(i))).collect();
    let r = bytes(&s.env);
    s.client().set_commerce(&Address::generate(&s.env));
    for i in 0..32 {
        let id = s
            .client()
            .offer_line(&m[40 + i % 8], &m[i], &m[32 + i], &100);
        s.client().accept_line(&id);
        s.client().register_debt(&m[i], &m[32 + i], &100, &r);
    }
    for j in 0..31 {
        let (d, c) = (&m[32 + j], &m[33 + j]);
        if j < 15 {
            s.client().register_debt(d, c, &50, &r);
        } else {
            let now = s.env.ledger().timestamp();
            s.client().add_debt(d, c, &50, &now, &now, &r);
        }
    }
    s.client().register_debt(&m[63], &m[0], &last, &r);
    assert_eq!(s.client().debts().len(), 64);
    s.client().close_round(&m[0])
}

fn measure(s: &Setup, label: &str) {
    let res = s.env.cost_estimate().resources();
    println!(
        "{label}: {} instructions, {} entries written, {} bytes written",
        res.instructions, res.write_entries, res.write_bytes
    );
    assert!(res.instructions < 400_000_000);
    assert!(res.write_bytes < 132_096);
}

fn run_worst_case(s: &Setup) {
    let n = worst_case(s);
    measure(s, "close_round");
    let solver = Address::generate(&s.env);
    s.client().propose(&solver, &n, &(u64::MAX >> 1));
    measure(s, "propose");
    s.wait(121);
    s.client().finalize(&n);
    measure(s, "finalize");
    assert_eq!(s.client().debts().len(), 1);
    assert_eq!(s.client().last_settlement().unwrap().debts.len(), 63);
}

/// The heaviest single call: everything is solvent, so closing also settles the 64 debts and
/// draws the 32 lines.
#[test]
fn closing_that_settles_the_whole_worst_book_at_once_fits() {
    let s = setup();
    worst_book(&s, 1);
    measure(&s, "close_round with immediate settlement");
    assert!(s.client().debts().is_empty());
    assert_eq!(s.client().last_settlement().unwrap().debts.len(), 64);
}

#[test]
fn worst_case_64_debts_64_members_32_lines_native() {
    run_worst_case(&setup());
}

/// Real cost: runs the WASM. `stellar contract build` then
/// `cargo test --test clearing -- --ignored --nocapture`.
#[test]
#[ignore]
fn worst_case_64_debts_64_members_32_lines_wasm() {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../target/wasm32v1-none/release/settlement_core.wasm"
    );
    let wasm = std::fs::read(path).expect("run first: stellar contract build");
    run_worst_case(&compiled(wasm));
    let s = compiled(std::fs::read(path).unwrap());
    worst_book(&s, 1);
    measure(&s, "close_round with immediate settlement");
}

fn compiled(wasm: std::vec::Vec<u8>) -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let admin = Address::generate(&env);
    let token = env
        .register_stellar_asset_contract_v2(admin.clone())
        .address();
    let core = env.register(wasm.as_slice(), (admin.clone(), config(&env, &token)));
    let _ = Core; // the same contract, compiled
    Setup {
        env,
        admin,
        token,
        core,
    }
}
