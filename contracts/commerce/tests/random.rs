//! Thousands of random calls on orders, plans and pay-by-time, by four members who change roles.
//! After each one:
//! - no call traps: it succeeds or fails with a contract error;
//! - the core's tokens equal internal balances plus what is locked;
//! - what is locked equals what the orders and streams still owe, unit for unit.
//!
//! At the end, waiting and `execute` (open to anyone) empty every escrow and free every party.
mod common;

use common::*;
use settlement_commerce::{Key, Order, Share, State, StreamTerms, Terms, Vault};
use soroban_sdk::{xdr::ScErrorType, Address, BytesN, Vec};
use std::collections::BTreeMap;

struct Rng(u64);
impl Rng {
    fn next(&mut self, n: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % n
    }
    fn chance(&mut self, one_in: u64) -> bool {
        self.next(one_in) == 0
    }
    fn pick<T: Clone>(&mut self, v: &[T]) -> T {
        v[self.next(v.len() as u64) as usize].clone()
    }
}

macro_rules! call {
    ($ctx:expr, $done:expr, $name:literal, $r:expr) => {{
        match $r {
            Ok(_) => {
                *$done.entry($name).or_insert(0u32) += 1;
                true
            }
            Err(Ok(e)) => {
                assert!(
                    e.is_type(ScErrorType::Contract),
                    "{}: {} trapped with {e:?}",
                    $ctx,
                    $name
                );
                false
            }
            Err(Err(e)) => panic!("{}: {} failed with {e:?}", $ctx, $name),
        }
    }};
}

fn terms(s: &S, rng: &mut Rng, who: &[Address]) -> Terms {
    let now = s.now();
    let seller = rng.pick(who);
    let buyer = rng.pick(who);
    let amount = rng.pick(&[1i128, 2, 3, 99, 100, 1_000, 2_001]);
    let secured = !rng.chance(4);
    let deliver = now + 61 + rng.next(300);
    let late = rng.chance(2);
    let retention = rng.chance(2);
    let mut shares = Vec::new(&s.env);
    if secured && rng.chance(3) {
        shares.push_back(Share {
            to: rng.pick(who),
            bps: rng.pick(&[1, 3_333, 10_000]),
        });
    }
    Terms {
        seller,
        buyer,
        foreman: (!rng.chance(4)).then(|| {
            if rng.chance(2) {
                s.foreman.clone()
            } else {
                rng.pick(who)
            }
        }),
        amount,
        bond: rng.pick(&[0, 1, 100, 333]),
        advance: if secured && rng.chance(3) {
            amount * rng.pick(&[1, 30, 49]) / 100
        } else {
            0
        },
        secured,
        shares,
        offer_until: now + 60,
        deliver_until: deliver,
        end_limit: deliver + rng.pick(&[0, 100, 900]),
        contest_delay: rng.pick(&[0, 60, 500]),
        block_delay: rng.pick(&[1, 180]),
        payment_delay: rng.pick(&[0, 100]),
        late_period: PERIOD,
        late_bps: if late { rng.pick(&[1, 500, 10_000]) } else { 0 },
        late_cap_bps: if late {
            rng.pick(&[0, 2_000, 5_000])
        } else {
            0
        },
        retention_bps: if retention {
            rng.pick(&[1, 500, 3_333, 10_000])
        } else {
            0
        },
        retention_delay: if retention { WARRANTY } else { 0 },
        reference: BytesN::from_array(&s.env, &[9; 32]),
    }
}

fn vault_of(s: &S, id: u64) -> Vault {
    s.env.as_contract(&s.commerce, || {
        s.env
            .storage()
            .persistent()
            .get(&Key::Vault(id))
            .unwrap_or(Vault { money: 0, bonds: 0 })
    })
}

fn closed(o: &Order) -> bool {
    matches!(o.state, State::Accepted | State::Cancelled)
}

fn check(s: &S, ctx: &str, who: &[Address], orders: &[u64], streams: &[u64]) {
    let mut owed: BTreeMap<u64, (i128, i128)> = BTreeMap::new();
    for &id in orders {
        let o = s.order(id);
        let t = &o.terms;
        assert!(
            o.paid <= t.amount && o.held >= 0 && o.held <= o.paid && o.bond >= 0,
            "{ctx}: amounts of {id}: paid {} held {} bond {}",
            o.paid,
            o.held,
            o.bond
        );
        assert!(o.approved >= 0 && o.approved <= t.amount, "{ctx}: {id}");
        assert!(
            o.disputed >= 0 && o.disputed <= o.held && (o.disputed > 0) == (o.defect_until != 0),
            "{ctx}: {id}: disputed {} of {}",
            o.disputed,
            o.held
        );
        let e = owed.entry(o.vault).or_insert((0, 0));
        e.1 += o.bond;
        if t.secured && o.state != State::Proposed {
            e.0 += o.held + if closed(&o) { 0 } else { t.amount - o.paid };
        }
    }
    let mut locked = 0;
    for (vault, (money, bonds)) in owed {
        let v = vault_of(s, vault);
        assert_eq!((v.money, v.bonds), (money, bonds), "{ctx}: vault {vault}");
        locked += money + bonds;
    }
    for &id in streams {
        let f = s.flow(id);
        let left: i128 = f.tranches.iter().map(|t| t.left).sum();
        assert!(
            f.paid >= 0 && f.paid <= f.earned && f.earned <= f.cap,
            "{ctx}"
        );
        let expected = if f.closed { f.held } else { f.cap - f.paid };
        assert_eq!(left, expected, "{ctx}: stream {id}");
        locked += left;
    }
    let inside: i128 = who.iter().map(|a| s.internal(a)).sum();
    assert_eq!(s.wallet(&s.core), inside + locked, "{ctx}: core");
    assert_eq!(s.wallet(&s.commerce), 0, "{ctx}");
    let outside: i128 = who.iter().map(|a| s.wallet(a)).sum();
    assert_eq!(outside + s.wallet(&s.core), 4 * WALLET, "{ctx}: supply");
}

fn run(seed: u64, steps: u32, done: &mut BTreeMap<&'static str, u32>) {
    let s = setup();
    s.env.cost_estimate().budget().reset_unlimited();
    let who = [
        s.seller.clone(),
        s.buyer.clone(),
        s.carrier.clone(),
        s.member(),
    ];
    let mut rng = Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1);
    let mut orders: std::vec::Vec<u64> = vec![];
    let mut streams: std::vec::Vec<u64> = vec![];
    let proof = s.proof();

    for step in 0..steps {
        let ctx = format!("seed {seed}, step {step}");
        let c = s.c();
        let order = (!orders.is_empty()).then(|| {
            // Recent orders are the live ones.
            let n = orders.len();
            orders[n - 1 - rng.next(n.min(5) as u64) as usize]
        });
        let stream = (!streams.is_empty()).then(|| {
            let n = streams.len();
            streams[n - 1 - rng.next(n.min(3) as u64) as usize]
        });
        let op = rng.next(30);
        // Most of the time, aim at a recent order whose state lets the call succeed.
        let wanted = |o: &Order| match op {
            5 | 6 | 12 => o.state == State::Ordered,
            7..=9 => matches!(o.state, State::Declared | State::Validated | State::Blocked),
            10 => o.state == State::Validated,
            14 => o.held > 0 && o.defect_until == 0,
            15 => o.defect_until != 0,
            _ => false,
        };
        let aimed: std::vec::Vec<u64> = orders
            .iter()
            .copied()
            .filter(|&id| wanted(&s.order(id)))
            .collect();
        let order = if !aimed.is_empty() && !rng.chance(5) {
            Some(rng.pick(&aimed))
        } else {
            order
        };
        match op {
            0 if orders.len() < 30 => {
                let t = terms(&s, &mut rng, &who);
                let r = c.try_propose_order(&t);
                if let Ok(Ok(id)) = &r {
                    orders.push(*id);
                }
                call!(ctx, done, "propose", r);
                if rng.chance(2) {
                    if let Some(&id) = orders.last() {
                        let t = s.order(id).terms;
                        call!(ctx, done, "sign", c.try_sign_order(&id, &s.hash(&t)));
                    }
                }
            }
            1 if orders.len() < 30 => {
                let base = terms(&s, &mut rng, &who);
                let mut stages = Vec::new(&s.env);
                for _ in 0..1 + rng.next(3) {
                    let other = terms(&s, &mut rng, &who);
                    stages.push_back(Terms {
                        seller: base.seller.clone(),
                        buyer: base.buyer.clone(),
                        foreman: base.foreman.clone(),
                        secured: true,
                        shares: base.shares.clone(),
                        advance: other.advance.min(base.amount - 1).min(other.amount - 1),
                        ..other
                    });
                }
                let r = c.try_sign_plan(&stages);
                if let Ok(Ok(ids)) = &r {
                    orders.extend(ids.iter());
                }
                call!(ctx, done, "plan", r);
            }
            2..=4 => {
                if let Some(id) = order {
                    let t = s.order(id).terms;
                    call!(ctx, done, "sign", c.try_sign_order(&id, &s.hash(&t)));
                }
            }
            5 | 6 => {
                if let Some(id) = order {
                    call!(ctx, done, "declare", c.try_declare_delivery(&id, &proof));
                }
            }
            7 | 8 => {
                if let Some(id) = order {
                    let o = s.order(id);
                    let net = o.terms.amount - o.penalty;
                    let x = rng.pick(&[net, net - 1, o.paid + 1, o.paid + (net - o.paid) / 2]);
                    call!(ctx, done, "validate", c.try_validate(&id, &x));
                }
            }
            9 => {
                if let Some(id) = order {
                    call!(ctx, done, "reject", c.try_reject(&id));
                }
            }
            10 => {
                if let Some(id) = order {
                    call!(ctx, done, "contest", c.try_contest(&id));
                }
            }
            11 => {
                if let Some(id) = order {
                    if rng.chance(3) {
                        call!(ctx, done, "accept", c.try_accept(&id));
                    }
                }
            }
            12 => {
                if let Some(id) = order {
                    let d = s.order(id).terms.deliver_until;
                    let x = d + rng.pick(&[0, 1, 50, 1_000]);
                    call!(ctx, done, "extend", c.try_extend(&id, &x));
                }
            }
            13 => {
                if let Some(id) = order {
                    let f = rng.pick(&who);
                    call!(ctx, done, "replace", c.try_replace_foreman(&id, &f));
                }
            }
            14 => {
                if let Some(id) = order {
                    call!(ctx, done, "flag", c.try_flag_defect(&id));
                    if rng.chance(2) {
                        call!(ctx, done, "clear", c.try_clear_defect(&id));
                    }
                }
            }
            15 => {
                if let Some(id) = order {
                    call!(ctx, done, "clear", c.try_clear_defect(&id));
                }
            }
            16 => {
                if let Some(id) = order {
                    if rng.chance(2) {
                        let o = s.order(id);
                        let open = o.held
                            + if closed(&o) {
                                0
                            } else {
                                o.terms.amount - o.paid
                            };
                        let to = rng.pick(&[0, open, open / 2, open.min(1)]);
                        let bond = rng.pick(&[0, o.bond, o.bond / 2]);
                        call!(ctx, done, "settle", c.try_settle(&id, &open, &to, &bond));
                    }
                }
            }
            17..=19 => {
                if let Some(id) = order {
                    call!(ctx, done, "execute", c.try_execute(&id));
                }
            }
            20 if streams.len() < 10 => {
                let t = StreamTerms {
                    worker: rng.pick(&who),
                    owner: rng.pick(&who),
                    cap: rng.pick(&[1, 10, 999, 5_000]),
                    rate: rng.pick(&[1, 10, 7_777]),
                    window: rng.pick(&[1, 25, 1_000]),
                    max_pause: rng.pick(&[0, 60]),
                    until: s.now() + rng.pick(&[1, 300, 3_600]),
                    retention_bps: rng.pick(&[0, 1, 500, 10_000]),
                    ..s.stream_terms(1)
                };
                let r = c.try_open_stream(&t);
                if let Ok(Ok(id)) = &r {
                    streams.push(*id);
                }
                call!(ctx, done, "open", r);
            }
            21 => {
                if let Some(id) = stream {
                    call!(ctx, done, "check_in", c.try_check_in(&id));
                }
            }
            22 => {
                if let Some(id) = stream {
                    call!(ctx, done, "withdraw", c.try_withdraw(&id));
                }
            }
            23 => {
                if let Some(id) = stream {
                    if rng.chance(2) {
                        call!(ctx, done, "pause", c.try_pause(&id));
                    } else {
                        call!(ctx, done, "resume", c.try_resume(&id));
                    }
                }
            }
            24 => {
                if let Some(id) = stream {
                    let x = rng.pick(&[1, 50, 1_000]);
                    call!(ctx, done, "raise", c.try_raise_cap(&id, &x));
                }
            }
            25 => {
                if let Some(id) = stream {
                    if rng.chance(3) {
                        let f = s.flow(id);
                        let who = rng.pick(&[f.terms.owner, f.terms.worker]);
                        call!(ctx, done, "stop", c.try_stop(&id, &who));
                    } else {
                        call!(ctx, done, "execute_stream", c.try_execute(&id));
                    }
                }
            }
            _ => s.wait(rng.pick(&[1, 10, 30, 59, 60, 61, 120, 200])),
        }
        check(&s, &ctx, &who, &orders, &streams);
    }

    // Nothing stays locked for ever: only time and `execute` from here on. Debts are cancelled
    // by their creditor so that refused ones can be registered again.
    let ctx = format!("seed {seed}, drain");
    for _ in 0..200 {
        for d in s.core().debts().iter() {
            s.core().cancel_debt(&d.id);
        }
        s.wait(2_000);
        for &id in orders.iter().chain(streams.iter()) {
            call!(ctx, done, "drain", s.c().try_execute(&id));
        }
    }
    check(&s, &ctx, &who, &orders, &streams);
    for &id in &orders {
        let o = s.order(id);
        assert!(
            closed(&o) && o.held == 0 && o.bond == 0 && o.pending.is_empty(),
            "{ctx}: order {id} stuck in {:?}, held {}, bond {}",
            o.state,
            o.held,
            o.bond
        );
    }
    for &id in &streams {
        let f = s.flow(id);
        assert!(f.closed && f.held == 0, "{ctx}: stream {id} stuck");
    }
    for a in &who {
        assert_eq!(s.engagements(a), 0, "{ctx}: party still held");
    }
}

#[test]
fn random_sequences_never_trap_lose_money_nor_leave_it_locked() {
    let mut done = BTreeMap::new();
    let seeds: u64 = std::env::var("SEEDS")
        .ok()
        .and_then(|x| x.parse().ok())
        .unwrap_or(16);
    for seed in 1..=seeds {
        run(seed, 300, &mut done);
    }
    println!("successful calls: {done:?}");
    for name in [
        "propose", "plan", "sign", "declare", "validate", "reject", "contest", "accept", "extend",
        "replace", "flag", "clear", "settle", "execute", "open", "check_in", "withdraw", "pause",
        "resume", "raise", "stop",
    ] {
        assert!(done.contains_key(name), "never succeeded: {name}");
    }
}
