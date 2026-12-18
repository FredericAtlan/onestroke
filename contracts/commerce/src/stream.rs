//! Pay-by-time, without a site foreman. Time is computed on read: without a check-in,
//! it stops counting at the end of the window, without anyone having to trigger anything.
//!
//! The check-in is self-declared: an owner who disagrees pauses or stops.
use soroban_sdk::{contractevent, contractimpl, panic_with_error, Address, Env, Vec};

use crate::money::*;
use crate::{Commerce, CommerceArgs, CommerceClient, Error, Key, Stream, StreamTerms, Tranche};

/// Opening and increases of the cap.
const MAX_TRANCHES: u32 = 8;
/// Number families (0 and 1: orders and plans).
const STREAM: u32 = 2;
const RAISE: u32 = 3;

#[contractevent]
pub struct StreamChanged {
    #[topic]
    pub id: u64,
    pub closed: bool,
    pub cap: i128,
    pub earned: i128,
    pub paid: i128,
    pub held: i128,
}

fn load(env: &Env, id: u64) -> Stream {
    match env.storage().persistent().get(&Key::Stream(id)) {
        Some(s) => s,
        None => panic_with_error!(env, Error::BadState),
    }
}

/// A contract still open, counted up to now.
fn open(env: &Env, id: u64) -> Stream {
    let mut s = load(env, id);
    if s.closed {
        panic_with_error!(env, Error::BadState);
    }
    accrue(env, &mut s);
    s
}

fn save(env: &Env, id: u64, s: &Stream) {
    put(env, &Key::Stream(id), s);
    StreamChanged {
        id,
        closed: s.closed,
        cap: s.cap,
        earned: s.earned,
        paid: s.paid,
        held: s.held,
    }
    .publish(env);
}

fn accrue(env: &Env, s: &mut Stream) {
    if s.closed || s.paused_at.is_some() {
        return;
    }
    let now = env.ledger().timestamp();
    let to = now.min(s.covered_until).min(s.terms.until);
    if to > s.counted_until {
        let gain = s.terms.rate.saturating_mul((to - s.counted_until) as i128);
        s.earned = s.earned.saturating_add(gain).min(s.cap);
    }
    s.counted_until = now;
}

/// Takes out tranches, from the oldest to the most recent.
fn send(env: &Env, s: &mut Stream, mut to_worker: i128, mut to_owner: i128) {
    let mut tranches = Vec::new(env);
    for mut t in s.tranches.iter() {
        let worker = to_worker.min(t.left);
        let owner = to_owner.min(t.left - worker);
        to_worker -= worker;
        to_owner -= owner;
        let out = Vec::from_array(
            env,
            [
                Payout {
                    to: s.terms.worker.clone(),
                    amount: worker,
                },
                Payout {
                    to: s.terms.owner.clone(),
                    amount: owner,
                },
            ],
        );
        release(env, t.key, out, worker + owner, &mut t.left);
        if t.left > 0 {
            tranches.push_back(t);
        }
    }
    s.tranches = tranches;
}

fn parties(env: &Env, t: &StreamTerms) -> Vec<Address> {
    Vec::from_array(env, [t.worker.clone(), t.owner.clone()])
}

/// What is earned to the artisan (retention held), the rest to the owner.
fn close(env: &Env, s: &mut Stream) {
    let keep = part(s.earned, s.terms.retention_bps);
    let due = s.earned - keep - s.paid;
    let refund = s.cap - s.earned;
    send(env, s, due, refund);
    s.paid += due;
    s.held = keep;
    s.held_until = env.ledger().timestamp() + s.terms.retention_delay;
    s.closed = true;
    s.paused_at = None;
    if keep == 0 {
        core(env).unhold(&parties(env, &s.terms));
    }
}

pub(crate) fn execute(env: &Env, id: u64) {
    let mut s = load(env, id);
    let now = env.ledger().timestamp();
    if !s.closed {
        accrue(env, &mut s);
        // Cap reached and no more check-ins: nothing more can be earned.
        let full = s.earned == s.cap && now > s.covered_until;
        if now <= s.terms.until && !full {
            panic_with_error!(env, Error::TooEarly);
        }
        close(env, &mut s);
    } else if s.held > 0 {
        if now <= s.held_until {
            panic_with_error!(env, Error::TooEarly);
        }
        let held = s.held;
        send(env, &mut s, held, 0);
        s.paid += held;
        s.held = 0;
        core(env).unhold(&parties(env, &s.terms));
    } else {
        panic_with_error!(env, Error::BadState);
    }
    save(env, id, &s);
}

#[contractimpl]
impl Commerce {
    /// Owner and artisan together; locks the cap.
    pub fn open_stream(env: Env, terms: StreamTerms) -> u64 {
        let now = env.ledger().timestamp();
        let bad = terms.owner == terms.worker
            || terms.cap <= 0
            || terms.cap > MAX_AMOUNT
            || terms.rate <= 0
            || terms.rate > MAX_AMOUNT
            || terms.window == 0
            || terms.window > MAX_DELAY
            || terms.max_pause > MAX_DELAY
            || terms.until <= now
            || terms.until - now > MAX_DELAY
            || terms.retention_bps as i128 > BPS
            || (terms.retention_bps > 0 && terms.retention_delay == 0)
            || terms.retention_delay > MAX_DELAY;
        if bad {
            panic_with_error!(&env, Error::BadTerms);
        }
        // After the terms: the same address asked to sign twice is a host error, not `BadTerms`.
        terms.owner.require_auth();
        terms.worker.require_auth();
        check_active(&env, &terms.owner);
        check_active(&env, &terms.worker);
        let id = new_id(&env, STREAM, terms.clone());
        if env.storage().persistent().has(&Key::Stream(id)) {
            panic_with_error!(&env, Error::BadState);
        }
        core(&env).hold(&parties(&env, &terms));
        core(&env).lock(&money_key(id), &terms.owner, &terms.cap);
        let tranche = Tranche {
            key: money_key(id),
            left: terms.cap,
        };
        let s = Stream {
            cap: terms.cap,
            closed: false,
            paused_at: None,
            paused_total: 0,
            counted_until: now,
            covered_until: now,
            earned: 0,
            paid: 0,
            held: 0,
            held_until: 0,
            tranches: Vec::from_array(&env, [tranche]),
            terms,
        };
        save(&env, id, &s);
        id
    }

    /// Artisan: time counts during the window that follows.
    pub fn check_in(env: Env, id: u64) {
        let mut s = open(&env, id);
        s.terms.worker.require_auth();
        if s.paused_at.is_some() {
            panic_with_error!(&env, Error::BadState);
        }
        let now = env.ledger().timestamp();
        if now >= s.terms.until {
            panic_with_error!(&env, Error::TooLate);
        }
        s.covered_until = now + s.terms.window;
        save(&env, id, &s);
    }

    /// Artisan: withdraws what is earned, minus the retention. Returns the amount paid.
    pub fn withdraw(env: Env, id: u64) -> i128 {
        let mut s = open(&env, id);
        s.terms.worker.require_auth();
        let due = s.earned - part(s.earned, s.terms.retention_bps) - s.paid;
        if due <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        send(&env, &mut s, due, 0);
        s.paid += due;
        save(&env, id, &s);
        due
    }

    /// Owner: suspends time, within `max_pause` in total.
    pub fn pause(env: Env, id: u64) {
        let mut s = open(&env, id);
        s.terms.owner.require_auth();
        if s.paused_at.is_some() || s.paused_total >= s.terms.max_pause {
            panic_with_error!(&env, Error::BadState);
        }
        s.paused_at = Some(env.ledger().timestamp());
        save(&env, id, &s);
    }

    /// Owner.
    pub fn resume(env: Env, id: u64) {
        let mut s = open(&env, id);
        s.terms.owner.require_auth();
        let now = env.ledger().timestamp();
        match s.paused_at.take() {
            Some(at) => s.paused_total += now - at,
            None => panic_with_error!(&env, Error::BadState),
        }
        s.counted_until = now;
        save(&env, id, &s);
    }

    /// Owner: locks `amount` more.
    pub fn raise_cap(env: Env, id: u64, amount: i128) {
        let mut s = open(&env, id);
        s.terms.owner.require_auth();
        if env.ledger().timestamp() >= s.terms.until {
            panic_with_error!(&env, Error::TooLate);
        }
        if amount <= 0 || amount > MAX_AMOUNT - s.cap {
            panic_with_error!(&env, Error::BadAmount);
        }
        if s.tranches.len() >= MAX_TRANCHES {
            panic_with_error!(&env, Error::BadState);
        }
        // The cap only goes up, and only the owner raises it: the key is new and
        // known at signing time.
        let key = money_key(derive(&env, (RAISE, id, s.cap)));
        core(&env).lock(&key, &s.terms.owner, &amount);
        s.tranches.push_back(Tranche { key, left: amount });
        s.cap += amount;
        save(&env, id, &s);
    }

    /// The owner whenever they want; the artisan if the pause exceeds the allowed duration.
    pub fn stop(env: Env, id: u64, who: Address) {
        who.require_auth();
        let mut s = open(&env, id);
        if who != s.terms.owner {
            if who != s.terms.worker {
                panic_with_error!(&env, Error::NotAllowed);
            }
            let now = env.ledger().timestamp();
            let paused = s.paused_at.map(|at| s.paused_total + (now - at));
            if !paused.is_some_and(|p| p > s.terms.max_pause) {
                panic_with_error!(&env, Error::TooEarly);
            }
        }
        close(&env, &mut s);
        save(&env, id, &s);
    }

    /// Read: the earned amount is computed up to now.
    pub fn stream(env: Env, id: u64) -> Stream {
        let mut s = load(&env, id);
        accrue(&env, &mut s);
        s
    }
}
