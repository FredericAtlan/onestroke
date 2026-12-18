//! Thousands of random operations. After each one:
//! - the contract's tokens equal internal balances + credit reserves + fund;
//! - no balance is negative;
//!
//! And a round whose window has passed must always be able to finish.
//! At the end everyone leaves: only rounding remainders of the fund may stay in the contract.
mod common;

use common::setup;
use settlement_core::Key;
use soroban_sdk::{token::StellarAssetClient, Address, BytesN, Map};

struct Rng(u64);
impl Rng {
    fn next(&mut self, n: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % n
    }
}

fn run(seed: u64, steps: u32) -> [u32; 4] {
    let s = setup();
    let c = s.client();
    let who: Vec<_> = (0..6).map(|_| s.member(10_000)).collect();
    let reference = BytesN::from_array(&s.env, &[0; 32]);
    let mut rng = Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1);
    // settlements, claim sales, fund payments, advances accepted
    let mut done = [0u32; 4];

    for step in 0..steps {
        let a = &who[rng.next(6) as usize];
        let b = &who[rng.next(6) as usize];
        let d = &who[rng.next(6) as usize];
        let amount = 1 + rng.next(400) as i128;
        let debts = c.debts();
        let lines = c.lines();
        let debt =
            (!debts.is_empty()).then(|| debts.get_unchecked(rng.next(debts.len() as u64) as u32));
        let line =
            (!lines.is_empty()).then(|| lines.get_unchecked(rng.next(lines.len() as u64) as u32));
        match rng.next(18) {
            16 => {
                if let Some(x) = line {
                    drop(c.try_decline_line(&x.id));
                }
            }
            17 => drop(c.try_claim_recovery(a)),
            0 => drop(c.try_deposit(a, &amount)),
            1 => drop(c.try_withdraw(a, &amount)),
            2 | 3 => drop(c.try_register_debt(a, b, &amount, &reference)),
            4 => {
                if let Some(x) = debt {
                    if rng.next(2) == 0 {
                        drop(c.try_cancel_debt(&x.id));
                    } else {
                        drop(c.try_offer_claim(&x.id, &amount));
                    }
                }
            }
            5 => {
                if let Some(x) = debt {
                    if c.try_buy_claim(&x.id, a, &x.asking_price).is_ok() {
                        done[1] += 1;
                    }
                }
            }
            6 => drop(c.try_offer_line(a, b, d, &amount)),
            7 => {
                if let Some(x) = line {
                    if c.try_accept_line(&x.id).is_ok() {
                        done[3] += 1;
                    } else if rng.next(2) == 0 {
                        drop(c.try_close_line(&x.id));
                    } else if x.drawn > 0 {
                        drop(c.try_repay(&x.id, &(1 + rng.next(x.drawn as u64) as i128)));
                    }
                }
            }
            8 => drop(c.try_contribute(a, &amount)),
            9 => {
                if let Some(x) = debt {
                    drop(c.try_claim_guarantee(&x.id));
                    if c.try_approve_claim(&x.id).is_ok() {
                        done[2] += 1;
                    }
                }
            }
            10 => drop(c.try_reimburse(a, &amount)),
            11 => drop(c.try_close_round(a)),
            12 => {
                if let Some(r) = c.round() {
                    let n = r.debts.len() as u64;
                    let mask = rng.next(u64::MAX) >> (64 - n);
                    drop(c.try_propose(a, &r.number, &mask));
                }
            }
            13 => {
                if let Some(r) = c.round() {
                    if s.env.ledger().timestamp() > r.window_end {
                        let result = c.try_finalize(&r.number);
                        assert!(result.is_ok(), "seed {seed}, step {step}: round stuck");
                    }
                }
            }
            14 => s.wait(if rng.next(8) == 0 { 90_000 } else { 100 }),
            _ => {
                if rng.next(12) == 0 {
                    if rng.next(2) == 0 {
                        drop(c.try_remove_member(a));
                    } else {
                        drop(c.try_prune(a));
                        drop(c.try_take_back(a));
                    }
                }
            }
        }
        if c.round().is_none() && c.last_settlement().is_some() {
            done[0] = c.last_settlement().unwrap().number;
        }

        let members = c.members();
        let internal: i128 = members.iter().map(|m| m.1).sum();
        let reserves: i128 = c.lines().iter().map(|l| l.reserve).sum();
        assert!(
            members.iter().all(|m| m.1 >= 0),
            "seed {seed}, step {step}: negative balance"
        );
        let recoveries: i128 = s.env.as_contract(&s.core, || {
            s.env
                .storage()
                .persistent()
                .get::<_, Map<Address, i128>>(&Key::Recoveries)
                .map_or(0, |m| m.values().iter().sum())
        });
        let shares: i128 = members.iter().map(|m| m.4).sum();
        assert!(
            shares <= c.fund().0,
            "seed {seed}, step {step}: shares not covered"
        );
        assert_eq!(
            s.balance(&s.core),
            internal + reserves + c.fund().0 + recoveries,
            "seed {seed}, step {step}: tokens and accounts diverge"
        );
    }
    drain(&s, &who, seed);
    done
}

/// Every member settles what they owe and leaves, with their own signature only (and the
/// manager removing them).
fn drain(s: &common::Setup, who: &[Address], seed: u64) {
    let c = s.client();
    s.env.cost_estimate().budget().reset_unlimited();
    if let Some(r) = c.round() {
        s.wait(1_000);
        c.finalize(&r.number);
    }
    for d in c.debts().iter() {
        c.cancel_debt(&d.id);
    }
    for (slot, owed) in c.fund().1.iter() {
        let debtor = c.members().get_unchecked(slot).0;
        StellarAssetClient::new(&s.env, &s.token).mint(&debtor, &owed);
        c.reimburse(&debtor, &owed);
    }
    for l in c.lines().iter() {
        if l.drawn > 0 {
            let borrower = c.members().get_unchecked(l.borrower).0;
            StellarAssetClient::new(&s.env, &s.token).mint(&borrower, &l.drawn);
            c.deposit(&borrower, &l.drawn);
            c.repay(&l.id, &l.drawn);
        }
    }
    for l in c.lines().iter() {
        c.close_line(&l.id);
    }
    for a in who {
        drop(c.try_remove_member(a));
        drop(c.try_take_back(a));
        drop(c.try_claim_recovery(a));
    }
    // A purged account has nothing left inside; the others withdraw their balance.
    for a in who {
        if let Ok(Ok(m)) = c.try_member(a) {
            assert_eq!(m.4, 0, "seed {seed}: contribution stuck");
            if m.1 > 0 {
                c.withdraw(a, &m.1);
            }
        }
    }
    let left = s.balance(&s.core);
    assert_eq!(
        left,
        c.fund().0,
        "seed {seed}: money left that belongs to nobody"
    );
    assert!(left < 100, "seed {seed}: {left} stuck in the fund");
}

#[test]
fn random_sequences_never_lose_money_nor_block_a_round() {
    let mut total = [0u32; 4];
    let seeds: u64 = std::env::var("SEEDS")
        .ok()
        .and_then(|x| x.parse().ok())
        .unwrap_or(20);
    for seed in 1..=seeds {
        let done = run(seed, 300);
        for i in 0..4 {
            total[i] += done[i];
        }
    }
    println!("settlements, claim sales, fund payments, advances: {total:?}");
    assert!(
        total.iter().all(|&x| x > 0),
        "a module was never reached: {total:?}"
    );
}
