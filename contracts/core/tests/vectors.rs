//! Replays `vectors/*.json`, shared with the solver, on the real contract.
mod common;

use common::config;
use serde_json::Value;
use settlement_core::{Config, Core, CoreClient, Debt, Key};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::StellarAssetClient,
    Address, BytesN, Env, Vec as SVec,
};

fn int<T: std::str::FromStr>(v: &Value) -> T
where
    T::Err: std::fmt::Debug,
{
    match v {
        Value::String(s) => s.parse().unwrap(),
        other => other.to_string().parse().unwrap(),
    }
}

fn replay(name: &str, v: &Value) {
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    let now: u64 = int(&v["config"]["now"]);
    env.ledger().set_timestamp(now);
    let admin = Address::generate(&env);
    let token = env
        .register_stellar_asset_contract_v2(admin.clone())
        .address();
    let cfg = Config {
        score_base: int(&v["config"]["score_base"]),
        age_cap: int(&v["config"]["age_cap"]),
        max_amount: 1_000_000_000_000_000_000,
        ..config(&env, &token)
    };
    let core = env.register(Core, (admin.clone(), cfg.clone()));
    let c = CoreClient::new(&env, &core);
    let mint = StellarAssetClient::new(&env, &token);

    let empty = Vec::new();
    let lines = v["credit_lines"].as_array().unwrap_or(&empty);
    let who: Vec<Address> = v["participants"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| {
            let a = Address::generate(&env);
            c.invite(&a);
            c.join(&a, &cfg.convention);
            let balance: i128 = int(&p["balance"]);
            if balance > 0 {
                mint.mint(&a, &balance);
                c.deposit(&a, &balance);
            }
            a
        })
        .collect();
    let at = |x: &Value| who[int::<usize>(x)].clone();
    for l in lines {
        let lender = at(&l["lender"]);
        let reserve: i128 = int(&l["reserve"]);
        mint.mint(&lender, &reserve);
        let id = c.offer_line(&lender, &at(&l["borrower"]), &at(&l["creditor"]), &reserve);
        if l["accepted"].as_bool().unwrap_or(true) {
            c.accept_line(&id);
        }
    }
    // The debts are written as they are: age and dates cannot be chosen otherwise.
    env.as_contract(&core, || {
        let mut ds: SVec<Debt> = SVec::new(&env);
        for d in v["debts"].as_array().unwrap() {
            ds.push_back(Debt {
                id: int(&d["id"]),
                debtor: int(&d["debtor"]),
                creditor: int(&d["creditor"]),
                amount: int(&d["amount"]),
                age: int(&d["age"]),
                eligible_from: int(&d["eligible_from"]),
                due: int(&d["due"]),
                manual: false,
                ceded: false,
                asking_price: 0,
                reference: BytesN::from_array(&env, &[0; 32]),
            });
        }
        env.storage().persistent().set(&Key::Debts, &ds);
    });

    let e = &v["expected"];
    let exact: u64 = int(&e["exact"]["mask"]);
    let score: i128 = int(&e["exact"]["score"]);
    let eligible: u32 = int(&e["eligible_count"]);
    let number = c.close_round(&admin);
    if let Some(round) = c.round() {
        assert_eq!(round.debts.len(), eligible, "{name}: retained debts");
        assert_ne!(
            int::<u64>(&e["all_or_nothing"]["mask"]).count_ones(),
            eligible,
            "{name}"
        );
        let greedy: u64 = int(&e["greedy"]["mask"]);
        if greedy != 0 {
            c.propose(&admin, &number, &greedy);
            assert_eq!(
                c.round().unwrap().best_score,
                int::<i128>(&e["greedy"]["score"]),
                "{name}: greedy"
            );
        }
        if exact != greedy {
            c.propose(&admin, &number, &exact);
        }
        // Small cases: the contract tries all masks, none must do better.
        if eligible <= 10 {
            for mask in 1..(1u64 << eligible) {
                let _ = c.try_propose(&admin, &number, &mask);
            }
        }
        assert_eq!(c.round().unwrap().best_mask, exact, "{name}: optimum");
        env.ledger().set_timestamp(now + cfg.window + 1);
        c.finalize(&number);
    }
    if exact != 0 {
        let s = c.last_settlement().unwrap();
        assert_eq!((s.mask, s.score), (exact, score), "{name}: settlement");
    }
    let balances: Vec<i128> = c.members().iter().map(|m| m.1).collect();
    let wanted: Vec<i128> = e["balances_after_exact"]
        .as_array()
        .unwrap()
        .iter()
        .map(int)
        .collect();
    assert_eq!(balances, wanted, "{name}: balances");
    let drawn: Vec<i128> = c.lines().iter().map(|l| l.drawn).collect();
    let wanted: Vec<i128> = e["lines_drawn_after_exact"]
        .as_array()
        .unwrap()
        .iter()
        .map(int)
        .collect();
    assert_eq!(drawn, wanted, "{name}: drawn credit");
}

#[test]
fn the_contract_agrees_with_the_solver_vectors() {
    let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../vectors");
    let mut seen = 0;
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.extension().is_some_and(|x| x == "json") {
            let v: Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
            replay(path.file_name().unwrap().to_str().unwrap(), &v);
            seen += 1;
        }
    }
    assert_eq!(seen, 9);
}
