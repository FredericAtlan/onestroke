//! Life of a building order. The commerce contract holds no money: it goes through the core.
//!
//! Written rules:
//! - money only goes from the owner to the artisan and their beneficiaries; percentages
//!   are rounded down, the artisan receives the rest of the split;
//! - `approved` is the total amount the foreman approves; `paid` what is already allotted;
//! - the foreman only speaks until `resolve_at`, and no longer after the contest delay of a
//!   validation has ended; after a contest nothing pays before an agreement or `resolve_at`;
//! - `resolve_at` starts from the declaration; first reservations push it back once, and a
//!   contest (only one is possible) always opens a full blocking delay: a blocked situation
//!   therefore ends after two extensions at most;
//! - every validation, a lifting of reservations included, has its own full contest delay;
//! - a defect only blocks the retention held when it is recorded; retention added later keeps
//!   its normal course;
//! - a validation returns the bond pro rata to the approved share of the net amount (rounded
//!   in the owner's favour); the rest follows the blocked amount;
//! - at the end of a blocked situation, an explicit refusal by the foreman gives the rest of the bond to the
//!   owner; a silent foreman, or no foreman, returns it whole to the artisan;
//! - on credit, a debt the core refuses (quota, list full) stays pending without holding
//!   money; `execute` registers it again. Refusals are merged into a single pending entry, which takes
//!   the latest dates.
use soroban_sdk::{
    contractevent, contractimpl, panic_with_error, xdr::ToXdr, Address, BytesN, Env, IntoVal, Vec,
    I256,
};

use crate::money::*;
use crate::{
    Commerce, CommerceArgs, CommerceClient, Error, Key, Order, Pending, State, Terms, Vault,
};

const MAX_SHARES: u32 = 4;
/// The completion deadline is at most one year after the due date.
const MAX_LATE: u64 = 31_536_000;
/// Stages of a plan: see `tests/limits.rs` for the measured worst case.
const MAX_STAGES: u32 = 16;
/// Number families.
const ORDER: u32 = 0;
const PLAN: u32 = 1;

#[contractevent]
pub struct OrderChanged {
    #[topic]
    pub id: u64,
    pub state: State,
    pub paid: i128,
    pub held: i128,
    pub pending_debts: u32,
}

fn load(env: &Env, id: u64) -> Order {
    match env.storage().persistent().get(&Key::Order(id)) {
        Some(o) => o,
        None => panic_with_error!(env, Error::BadState),
    }
}

fn closed(o: &Order) -> bool {
    matches!(o.state, State::Accepted | State::Cancelled)
}

/// Artisan, owner and beneficiaries.
fn push_parties(out: &mut Vec<Address>, t: &Terms) {
    out.push_back(t.seller.clone());
    out.push_back(t.buyer.clone());
    for s in t.shares.iter() {
        out.push_back(s.to);
    }
}

/// Saves the order; once closed with nothing locked or pending, its parties are released.
fn save(env: &Env, id: u64, o: &mut Order) {
    if o.holding && closed(o) && o.held == 0 && o.bond == 0 && o.pending.is_empty() {
        let mut parties = Vec::new(env);
        push_parties(&mut parties, &o.terms);
        core(env).unhold(&parties);
        o.holding = false;
    }
    put(env, &Key::Order(id), o);
    OrderChanged {
        id,
        state: o.state,
        paid: o.paid,
        held: o.held,
        pending_debts: o.pending.len(),
    }
    .publish(env);
}

fn check_terms(env: &Env, t: &Terms) {
    let now = env.ledger().timestamp();
    let bad_parties = t.seller == t.buyer
        || t.foreman
            .as_ref()
            .is_some_and(|f| *f == t.seller || *f == t.buyer);
    let bad_amounts = t.amount <= 0
        || t.amount > MAX_AMOUNT
        || t.bond < 0
        || t.bond > MAX_AMOUNT
        || t.advance < 0
        || t.advance >= t.amount;
    let bad_dates = t.offer_until < now
        || t.offer_until >= t.deliver_until
        || t.end_limit < t.deliver_until
        || t.end_limit - t.deliver_until > MAX_LATE
        || t.end_limit - now > MAX_DELAY
        || t.contest_delay > MAX_DELAY
        || t.block_delay == 0
        || t.block_delay > MAX_DELAY
        || t.payment_delay > MAX_DELAY
        || t.retention_delay > MAX_DELAY;
    let bad_rates = t.late_cap_bps as i128 >= BPS
        || t.late_bps as i128 > BPS
        || (t.late_bps > 0 && t.late_period == 0)
        || t.retention_bps as i128 > BPS
        || (t.retention_bps > 0 && t.retention_delay == 0);
    // On credit, nothing is locked: no advance, no split (one debt per beneficiary).
    let bad_shares =
        t.shares.len() > MAX_SHARES || (!t.secured && (!t.shares.is_empty() || t.advance > 0));
    if bad_parties || bad_amounts || bad_dates || bad_rates || bad_shares {
        panic_with_error!(env, Error::BadTerms);
    }
    // Even with the penalty at its cap, something must remain to approve after the advance.
    let worst = if t.late_bps > 0 {
        part(t.amount, t.late_cap_bps)
    } else {
        0
    };
    if t.advance >= t.amount - worst {
        panic_with_error!(env, Error::BadTerms);
    }
    let mut total: u64 = 0;
    for (i, s) in t.shares.iter().enumerate() {
        total += s.bps as u64;
        let dup = t.shares.iter().take(i).any(|x| x.to == s.to);
        let party = s.to == t.seller || s.to == t.buyer || t.foreman.as_ref() == Some(&s.to);
        if s.bps == 0 || total > BPS as u64 || dup || party {
            panic_with_error!(env, Error::BadTerms);
        }
    }
}

fn new_order(env: &Env, terms: Terms, vault: u64) -> Order {
    Order {
        bond: terms.bond,
        terms,
        state: State::Proposed,
        proof: None,
        vault,
        validated_at: 0,
        resolve_at: 0,
        extended: false,
        contested: false,
        refused: false,
        penalty: 0,
        approved: 0,
        paid: 0,
        retained: 0,
        held: 0,
        disputed: 0,
        forfeited: 0,
        held_until: 0,
        defect_until: 0,
        pending: Vec::new(env),
        holding: false,
    }
}

fn try_debt(env: &Env, t: &Terms, p: &Pending) -> bool {
    matches!(
        core(env).try_add_debt(
            &t.buyer,
            &t.seller,
            &p.amount,
            &p.due,
            &p.eligible_from,
            &t.reference
        ),
        Ok(Ok(_))
    )
}

/// Adds a refused debt to the pending entry, without letting it grow. The total never exceeds the
/// order amount, itself bounded by the debt ceiling.
fn defer(o: &mut Order, mut p: Pending) {
    if let Some(old) = o.pending.pop_back() {
        p.amount += old.amount;
        p.due = p.due.max(old.due);
        p.eligible_from = p.eligible_from.max(old.eligible_from);
    }
    o.pending.push_back(p);
}

/// Pays `to_seller` to the artisan and `to_buyer` to the owner: escrow, or debt on credit.
fn distribute(env: &Env, o: &mut Order, to_seller: i128, to_buyer: i128, delay: u64) {
    if o.terms.secured {
        let mut v = vault(env, o.vault);
        let mut out = Vec::new(env);
        split(&mut out, &o.terms.seller, &o.terms.shares, to_seller);
        out.push_back(Payout {
            to: o.terms.buyer.clone(),
            amount: to_buyer,
        });
        release(
            env,
            money_key(o.vault),
            out,
            to_seller + to_buyer,
            &mut v.money,
        );
        put(env, &Key::Vault(o.vault), &v);
    } else if to_seller > 0 {
        let now = env.ledger().timestamp();
        let p = Pending {
            amount: to_seller,
            due: now + delay,
            eligible_from: now,
        };
        if !try_debt(env, &o.terms, &p) {
            defer(o, p);
        }
    }
}

/// Returns to the owner the retention blocked by an overdue defect; `paid` does not change, the
/// sum has left.
fn forfeit_expired(env: &Env, o: &mut Order) -> bool {
    if o.defect_until == 0 || env.ledger().timestamp() <= o.defect_until {
        return false;
    }
    let lost = o.disputed;
    o.forfeited += lost;
    o.held -= lost;
    o.disputed = 0;
    o.defect_until = 0;
    distribute(env, o, 0, lost, 0);
    true
}

/// Allots `to_seller` to the artisan, retention deducted if `retain`, and returns `to_buyer`.
fn pay(env: &Env, o: &mut Order, to_seller: i128, to_buyer: i128, retain: bool) {
    // An overdue defect is settled first: the final state depends on it.
    forfeit_expired(env, o);
    // Retention on the total allotted: the advance, paid in full, is caught up on what follows.
    let keep = if retain {
        (part(o.paid + to_seller, o.terms.retention_bps) - o.retained)
            .min(to_seller)
            .max(0)
    } else {
        0
    };
    o.paid += to_seller;
    if keep > 0 {
        o.retained += keep;
        o.held += keep;
        o.held_until = env.ledger().timestamp() + o.terms.retention_delay;
    }
    distribute(env, o, to_seller - keep, to_buyer, o.terms.payment_delay);
}

/// Splits the bond still locked.
fn release_bond(env: &Env, o: &mut Order, to_seller: i128) {
    let to_buyer = o.bond - to_seller;
    split_bond(env, o, to_seller, to_buyer);
}

/// Takes part of the bond out; the remainder stays locked.
fn split_bond(env: &Env, o: &mut Order, to_seller: i128, to_buyer: i128) {
    let total = to_seller + to_buyer;
    if total == 0 {
        return;
    }
    let mut v = vault(env, o.vault);
    let out = Vec::from_array(
        env,
        [
            Payout {
                to: o.terms.seller.clone(),
                amount: to_seller,
            },
            Payout {
                to: o.terms.buyer.clone(),
                amount: to_buyer,
            },
        ],
    );
    release(env, bond_key(o.vault), out, total, &mut v.bonds);
    put(env, &Key::Vault(o.vault), &v);
    o.bond -= total;
}

/// Share of the bond still to return for what is approved: pro rata to the net amount,
/// rounded down, minus what has already left.
fn bond_earned(env: &Env, o: &Order) -> i128 {
    // The product of two amounts can exceed 128 bits.
    let due = I256::from_i128(env, o.terms.bond)
        .mul(&I256::from_i128(env, o.approved))
        .div(&I256::from_i128(env, o.terms.amount - o.penalty));
    // At most the bond, since `approved` does not exceed the net amount.
    let due = due.to_i128().unwrap_or(0);
    (due - (o.terms.bond - o.bond)).max(0)
}

fn final_state(o: &mut Order) {
    o.state = if o.paid - o.forfeited > o.terms.advance {
        State::Accepted
    } else {
        State::Cancelled
    };
}

/// Closes the order: `to_seller` more to the artisan, the rest to the owner.
fn close(env: &Env, o: &mut Order, to_seller: i128, retain: bool, bond_to_seller: i128) {
    let refund = o.terms.amount - o.paid - to_seller;
    pay(env, o, to_seller, refund, retain);
    release_bond(env, o, bond_to_seller);
    final_state(o);
}

/// Pushes back the resolution of a blocked situation, only once.
fn extend_block(env: &Env, o: &mut Order) {
    if !o.extended {
        o.extended = true;
        o.resolve_at = env.ledger().timestamp() + o.terms.block_delay;
    }
}

/// Pays what the foreman has validated; reservations stay locked.
fn pay_validated(env: &Env, o: &mut Order) {
    let due = o.approved - o.paid;
    if o.approved == o.terms.amount - o.penalty {
        let bond = o.bond;
        close(env, o, due, true, bond);
    } else {
        pay(env, o, due, 0, true);
        let earned = bond_earned(env, o);
        split_bond(env, o, earned, 0);
        o.state = State::Blocked;
        extend_block(env, o);
    }
}

/// End of a blocked situation: the foreman's last word applies.
fn resolve(env: &Env, o: &mut Order) {
    let bond = if o.refused {
        0
    } else if o.approved > o.terms.advance {
        bond_earned(env, o)
    } else {
        // Silent foreman, or none: the contract did not work, the artisan takes their own back.
        o.bond
    };
    close(env, o, o.approved - o.paid, true, bond);
}

fn window_over(env: &Env, o: &Order) -> bool {
    env.ledger().timestamp() > o.validated_at + o.terms.contest_delay
}

/// The foreman's word: order declared, before `resolve_at` and not final.
fn check_may_speak(env: &Env, o: &Order) {
    match o.state {
        State::Declared | State::Blocked => {}
        State::Validated => {
            if window_over(env, o) {
                panic_with_error!(env, Error::TooLate);
            }
        }
        _ => panic_with_error!(env, Error::BadState),
    }
    if env.ledger().timestamp() > o.resolve_at {
        panic_with_error!(env, Error::TooLate);
    }
}

fn foreman(env: &Env, o: &Order) -> Address {
    match &o.terms.foreman {
        Some(f) => f.clone(),
        None => panic_with_error!(env, Error::NotAllowed),
    }
}

#[contractimpl]
impl Commerce {
    /// Artisan (who deposits the bond) and each beneficiary.
    pub fn propose_order(env: Env, terms: Terms) -> u64 {
        terms.seller.require_auth();
        check_terms(&env, &terms);
        check_active(&env, &terms.seller);
        check_active(&env, &terms.buyer);
        for s in terms.shares.iter() {
            check_active(&env, &s.to);
            s.to.require_auth();
        }
        if !terms.secured && terms.amount > core(&env).max_amount() {
            panic_with_error!(&env, Error::BadTerms);
        }
        let id = new_id(&env, ORDER, terms.clone());
        if env.storage().persistent().has(&Key::Order(id)) {
            panic_with_error!(&env, Error::BadState);
        }
        if terms.bond > 0 {
            core(&env).lock(&bond_key(id), &terms.seller, &terms.bond);
            let v = Vault {
                money: 0,
                bonds: terms.bond,
            };
            put(&env, &Key::Vault(id), &v);
        }
        let mut o = new_order(&env, terms, id);
        save(&env, id, &mut o);
        id
    }

    /// Owner; locks the money if the order is guaranteed and pays the advance.
    pub fn sign_order(env: Env, id: u64, terms_hash: BytesN<32>) {
        let mut o = load(&env, id);
        o.terms.buyer.require_auth();
        if o.state != State::Proposed {
            panic_with_error!(&env, Error::BadState);
        }
        if env.ledger().timestamp() > o.terms.offer_until {
            panic_with_error!(&env, Error::TooLate);
        }
        let real: BytesN<32> = env.crypto().sha256(&o.terms.clone().to_xdr(&env)).into();
        if real != terms_hash {
            panic_with_error!(&env, Error::Mismatch);
        }
        check_active(&env, &o.terms.seller);
        check_active(&env, &o.terms.buyer);
        for s in o.terms.shares.iter() {
            check_active(&env, &s.to);
        }
        let mut parties = Vec::new(&env);
        push_parties(&mut parties, &o.terms);
        core(&env).hold(&parties);
        o.holding = true;
        if o.terms.secured {
            core(&env).lock(&money_key(o.vault), &o.terms.buyer, &o.terms.amount);
            let mut v = vault(&env, o.vault);
            v.money = o.terms.amount;
            put(&env, &Key::Vault(o.vault), &v);
        } else if !core(&env).can_buy_on_credit(&o.terms.buyer) {
            panic_with_error!(&env, Error::NotAllowed);
        }
        o.state = State::Ordered;
        let advance = o.terms.advance;
        pay(&env, &mut o, advance, 0, false);
        o.approved = advance;
        save(&env, id, &mut o);
    }

    /// Staged plan: owner, artisan, foreman and beneficiaries (4 at most over the whole plan)
    /// sign once, everything is locked at once. Returns the stage numbers.
    pub fn sign_plan(env: Env, stages: Vec<Terms>) -> Vec<u64> {
        if stages.is_empty() || stages.len() > MAX_STAGES {
            panic_with_error!(&env, Error::BadTerms);
        }
        let first = stages.get_unchecked(0);
        let mut signers = Vec::from_array(&env, [first.buyer.clone(), first.seller.clone()]);
        if let Some(f) = &first.foreman {
            signers.push_back(f.clone());
        }
        let mut shared = Vec::new(&env);
        let (mut total, mut bonds, mut advances) = (0i128, 0i128, 0i128);
        for t in stages.iter() {
            check_terms(&env, &t);
            let same = t.buyer == first.buyer
                && t.seller == first.seller
                && t.foreman == first.foreman
                && t.secured;
            if !same {
                panic_with_error!(&env, Error::BadTerms);
            }
            for s in t.shares.iter() {
                if !shared.contains(&s.to) {
                    shared.push_back(s.to);
                }
            }
            total += t.amount;
            bonds += t.bond;
            advances += t.advance;
        }
        if shared.len() > MAX_SHARES {
            panic_with_error!(&env, Error::BadTerms);
        }
        for who in signers.iter() {
            who.require_auth();
        }
        // Beneficiaries sign the plan hash: repeated in each authorisation, the
        // whole plan would exceed the size of a transaction.
        let hash: BytesN<32> = env.crypto().sha256(&stages.clone().to_xdr(&env)).into();
        for who in shared.iter() {
            who.require_auth_for_args((hash.clone(),).into_val(&env));
        }
        check_active(&env, &first.seller);
        check_active(&env, &first.buyer);
        for who in shared.iter() {
            check_active(&env, &who);
        }

        let base = new_id(&env, PLAN, stages.clone());
        let mut parties = Vec::new(&env);
        for t in stages.iter() {
            push_parties(&mut parties, &t);
        }
        core(&env).hold(&parties);
        core(&env).lock(&money_key(base), &first.buyer, &total);
        if bonds > 0 {
            core(&env).lock(&bond_key(base), &first.seller, &bonds);
        }
        let mut v = Vault {
            money: total,
            bonds,
        };
        let mut out = Vec::new(&env);
        for t in stages.iter() {
            split(&mut out, &t.seller, &t.shares, t.advance);
        }
        release(&env, money_key(base), out, advances, &mut v.money);
        put(&env, &Key::Vault(base), &v);

        let mut ids = Vec::new(&env);
        for (i, t) in stages.iter().enumerate() {
            let id = base + i as u64;
            if env.storage().persistent().has(&Key::Order(id)) {
                panic_with_error!(&env, Error::BadState);
            }
            let advance = t.advance;
            let mut o = new_order(&env, t, base);
            o.state = State::Ordered;
            o.holding = true;
            o.paid = advance;
            o.approved = advance;
            save(&env, id, &mut o);
            ids.push_back(id);
        }
        ids
    }

    /// Artisan: end of the work, at the latest on the completion deadline. The penalty is fixed here.
    pub fn declare_delivery(env: Env, id: u64, proof: BytesN<32>) {
        let mut o = load(&env, id);
        o.terms.seller.require_auth();
        if o.state != State::Ordered {
            panic_with_error!(&env, Error::BadState);
        }
        let now = env.ledger().timestamp();
        let t = &o.terms;
        if now > t.end_limit {
            panic_with_error!(&env, Error::TooLate);
        }
        if now > t.deliver_until && t.late_bps > 0 {
            let periods = (now - t.deliver_until).div_ceil(t.late_period);
            let bps = (t.late_bps as u64)
                .saturating_mul(periods)
                .min(t.late_cap_bps as u64);
            // `check_terms` guarantees the advance stays below the net amount.
            o.penalty = part(t.amount, bps as u32);
        }
        o.resolve_at = now + o.terms.block_delay;
        o.proof = Some(proof);
        o.state = State::Declared;
        save(&env, id, &mut o);
    }

    /// Site foreman: approves `amount` in total (advance included). Less than the net
    /// amount means reservations; a second call lifts them.
    pub fn validate(env: Env, id: u64, amount: i128) {
        let mut o = load(&env, id);
        foreman(&env, &o).require_auth();
        check_may_speak(&env, &o);
        if amount <= o.paid || amount > o.terms.amount - o.penalty {
            panic_with_error!(&env, Error::BadAmount);
        }
        o.approved = amount;
        o.refused = false;
        if o.contested {
            o.state = State::Blocked;
        } else if o.terms.contest_delay == 0 {
            pay_validated(&env, &mut o);
        } else {
            o.validated_at = env.ledger().timestamp();
            o.state = State::Validated;
        }
        save(&env, id, &mut o);
    }

    /// Explicit refusal, by the foreman or by the owner without a foreman: the sum stays locked.
    pub fn reject(env: Env, id: u64) {
        let mut o = load(&env, id);
        o.terms
            .foreman
            .clone()
            .unwrap_or_else(|| o.terms.buyer.clone())
            .require_auth();
        check_may_speak(&env, &o);
        o.approved = o.paid;
        // A refusal by the owner without a foreman does not give them the artisan's bond.
        o.refused = o.terms.foreman.is_some();
        o.state = State::Blocked;
        save(&env, id, &mut o);
    }

    /// Owner: contests a validation during its delay.
    pub fn contest(env: Env, id: u64) {
        let mut o = load(&env, id);
        o.terms.buyer.require_auth();
        if o.state != State::Validated {
            panic_with_error!(&env, Error::BadState);
        }
        if window_over(&env, &o) {
            panic_with_error!(&env, Error::TooLate);
        }
        o.contested = true;
        o.state = State::Blocked;
        // Even against lifted reservations: the contested sum gets a full blocking delay. No
        // further contest is possible, a later validation stays blocked.
        o.extended = true;
        o.resolve_at = env.ledger().timestamp() + o.terms.block_delay;
        save(&env, id, &mut o);
    }

    /// Owner: validates and pays the whole net amount themselves, with no delay.
    pub fn accept(env: Env, id: u64) {
        let mut o = load(&env, id);
        o.terms.buyer.require_auth();
        if o.state == State::Proposed || closed(&o) {
            panic_with_error!(&env, Error::BadState);
        }
        o.approved = o.terms.amount - o.penalty;
        let (due, bond) = (o.approved - o.paid, o.bond);
        close(&env, &mut o, due, true, bond);
        save(&env, id, &mut o);
    }

    /// Owner: pushes back the due date before the completion deadline, which follows.
    pub fn extend(env: Env, id: u64, deliver_until: u64) {
        let mut o = load(&env, id);
        o.terms.buyer.require_auth();
        if o.state != State::Ordered {
            panic_with_error!(&env, Error::BadState);
        }
        let now = env.ledger().timestamp();
        if now > o.terms.end_limit {
            panic_with_error!(&env, Error::TooLate);
        }
        // The new date may still be in the past (a late order, partly forgiven).
        if deliver_until <= o.terms.deliver_until || deliver_until.saturating_sub(now) > MAX_DELAY {
            panic_with_error!(&env, Error::BadTerms);
        }
        let end_limit = deliver_until + (o.terms.end_limit - o.terms.deliver_until);
        if end_limit - now > MAX_DELAY {
            panic_with_error!(&env, Error::BadTerms);
        }
        o.terms.deliver_until = deliver_until;
        o.terms.end_limit = end_limit;
        save(&env, id, &mut o);
    }

    /// Owner, artisan and beneficiaries together (the foreman can block their retention).
    /// What the former foreman said stands.
    pub fn replace_foreman(env: Env, id: u64, foreman: Address) {
        let mut o = load(&env, id);
        o.terms.buyer.require_auth();
        o.terms.seller.require_auth();
        if o.state == State::Proposed || (closed(&o) && o.held == 0) {
            panic_with_error!(&env, Error::BadState);
        }
        let t = &o.terms;
        if foreman == t.buyer || foreman == t.seller || t.shares.iter().any(|s| s.to == foreman) {
            panic_with_error!(&env, Error::BadTerms);
        }
        for s in t.shares.iter() {
            s.to.require_auth();
        }
        o.terms.foreman = Some(foreman);
        save(&env, id, &mut o);
    }

    /// Foreman: defect recorded during the warranty, the retention held at this time is blocked.
    pub fn flag_defect(env: Env, id: u64) {
        let mut o = load(&env, id);
        foreman(&env, &o).require_auth();
        if o.held == 0 || o.defect_until != 0 {
            panic_with_error!(&env, Error::BadState);
        }
        let now = env.ledger().timestamp();
        if now > o.held_until {
            panic_with_error!(&env, Error::TooLate);
        }
        o.defect_until = now + o.terms.block_delay;
        o.disputed = o.held;
        save(&env, id, &mut o);
    }

    /// Foreman: the defect is lifted.
    pub fn clear_defect(env: Env, id: u64) {
        let mut o = load(&env, id);
        foreman(&env, &o).require_auth();
        if o.defect_until == 0 {
            panic_with_error!(&env, Error::BadState);
        }
        if env.ledger().timestamp() > o.defect_until {
            panic_with_error!(&env, Error::TooLate);
        }
        o.defect_until = 0;
        o.disputed = 0;
        save(&env, id, &mut o);
    }

    /// Agreement of both (and of the beneficiaries if it reduces the artisan's share).
    /// `open`: the sum still locked that the signers had in front of them;
    /// `to_seller` goes to the artisan, the rest to the owner, without retention.
    pub fn settle(env: Env, id: u64, open: i128, to_seller: i128, bond_to_seller: i128) {
        let mut o = load(&env, id);
        o.terms.buyer.require_auth();
        o.terms.seller.require_auth();
        if o.state == State::Proposed || (closed(&o) && o.held == 0) {
            panic_with_error!(&env, Error::BadState);
        }
        let unpaid = if closed(&o) {
            0
        } else {
            o.terms.amount - o.paid
        };
        if open != unpaid + o.held {
            panic_with_error!(&env, Error::Mismatch);
        }
        if to_seller < 0 || to_seller > open || bond_to_seller < 0 || bond_to_seller > o.bond {
            panic_with_error!(&env, Error::BadAmount);
        }
        if to_seller < open {
            for s in o.terms.shares.iter() {
                s.to.require_auth();
            }
        }
        o.paid = o.paid - o.held + to_seller;
        o.held = 0;
        o.disputed = 0;
        o.defect_until = 0;
        let delay = o.terms.payment_delay;
        distribute(&env, &mut o, to_seller, open - to_seller, delay);
        release_bond(&env, &mut o, bond_to_seller);
        if !closed(&o) {
            final_state(&mut o);
        }
        save(&env, id, &mut o);
    }

    /// Open to anyone: applies what is due, to an order or to a pay-by-time contract.
    /// The caller chooses neither amount nor recipient.
    pub fn execute(env: Env, id: u64) {
        if env.storage().persistent().has(&Key::Stream(id)) {
            crate::stream::execute(&env, id);
            return;
        }
        let mut o = load(&env, id);
        let now = env.ledger().timestamp();
        let mut done = false;
        let mut wait = false;
        match o.state {
            State::Proposed if now > o.terms.offer_until => {
                let bond = o.bond;
                release_bond(&env, &mut o, bond);
                o.state = State::Cancelled;
                done = true;
            }
            State::Ordered if now > o.terms.end_limit => {
                close(&env, &mut o, 0, false, 0);
                done = true;
            }
            State::Declared | State::Blocked if now > o.resolve_at => {
                resolve(&env, &mut o);
                done = true;
            }
            State::Validated if window_over(&env, &o) => {
                pay_validated(&env, &mut o);
                done = true;
            }
            State::Accepted | State::Cancelled => {}
            _ => wait = true,
        }
        if forfeit_expired(&env, &mut o) {
            done = true;
        }
        // What no defect blocks goes to the artisan at the end of the warranty.
        let free = o.held - o.disputed;
        if free > 0 && now > o.held_until {
            o.held = o.disputed;
            let delay = o.terms.payment_delay;
            distribute(&env, &mut o, free, 0, delay);
            done = true;
        } else if o.held > 0 {
            wait = true;
        }
        // The debts created in this call have already been attempted.
        if !done {
            if let Some(p) = o.pending.first() {
                if try_debt(&env, &o.terms, &p) {
                    o.pending = Vec::new(&env);
                    done = true;
                }
            }
        }
        if !done {
            panic_with_error!(
                &env,
                if wait {
                    Error::TooEarly
                } else {
                    Error::BadState
                }
            );
        }
        save(&env, id, &mut o);
    }

    /// Read: the hash the owner signs with `sign_order`.
    pub fn terms_hash(env: Env, terms: Terms) -> BytesN<32> {
        env.crypto().sha256(&terms.to_xdr(&env)).into()
    }

    /// Read.
    pub fn order(env: Env, id: u64) -> Order {
        load(&env, id)
    }
}
