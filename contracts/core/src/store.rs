//! Storage access and rules shared by the modules.
use soroban_sdk::{panic_with_error, token, Address, BytesN, Env, IntoVal, TryFromVal, Val, Vec};

use crate::{
    Config, Debt, Error, Key, Line, Member, Round, ACTIVE, FREE, INVITED, MAX_DEBTS, RESERVED_DEBTS,
};

/// About 120 days, at 5 seconds per ledger; extended when one day less remains.
/// The network maximum, if shorter, prevails.
const TTL_TARGET: u32 = 2_073_600;
/// About 30 days: the instance and code climb to the target in steps, because the code rent,
/// paid at once for 120 days, could exceed the fees of one transaction.
const TTL_STEP: u32 = 518_400;
const TTL_MARGIN: u32 = 17_280;

fn target(env: &Env) -> u32 {
    TTL_TARGET.min(env.storage().max_ttl())
}

/// Extends the instance and code, by at most `TTL_STEP` per call.
pub fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl_with_limits(target(env), TTL_MARGIN, TTL_STEP);
}

pub fn get<T: TryFromVal<Env, Val>>(env: &Env, key: &Key) -> Option<T> {
    env.storage().persistent().get(key)
}

/// Writes a persistent entry and extends its lifetime.
pub fn put<T: IntoVal<Env, Val>>(env: &Env, key: &Key, value: &T) {
    let s = env.storage().persistent();
    s.set(key, value);
    let to = target(env);
    s.extend_ttl(key, to.saturating_sub(TTL_MARGIN), to);
    bump_instance(env);
}

pub fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

pub fn admin(env: &Env) -> Address {
    env.storage().instance().get(&Key::Admin).unwrap()
}

pub fn members(env: &Env) -> Vec<Member> {
    get(env, &Key::Members).unwrap_or(Vec::new(env))
}

pub fn debts(env: &Env) -> Vec<Debt> {
    get(env, &Key::Debts).unwrap_or(Vec::new(env))
}

pub fn lines(env: &Env) -> Vec<Line> {
    get(env, &Key::Lines).unwrap_or(Vec::new(env))
}

pub fn round(env: &Env) -> Option<Round> {
    get(env, &Key::Round)
}

/// Position of an address among the occupied slots.
pub fn slot_of(members: &Vec<Member>, who: &Address) -> Option<u32> {
    (0..members.len()).find(|&i| {
        let m = members.get_unchecked(i);
        m.2 != FREE && &m.0 == who
    })
}

/// Active member: required for any new commitment.
pub fn active_slot(env: &Env, members: &Vec<Member>, who: &Address) -> u32 {
    match slot_of(members, who) {
        Some(i) if members.get_unchecked(i).2 == ACTIVE => i,
        _ => panic_with_error!(env, Error::NotMember),
    }
}

/// Active or removed member: keeps the right to settle their business.
pub fn known_slot(env: &Env, members: &Vec<Member>, who: &Address) -> u32 {
    match slot_of(members, who) {
        Some(i) if members.get_unchecked(i).2 != INVITED => i,
        _ => panic_with_error!(env, Error::NotMember),
    }
}

pub fn next_id(env: &Env) -> u64 {
    let id: u64 = get(env, &Key::NextId).unwrap_or(0u64) + 1;
    put(env, &Key::NextId, &id);
    id
}

/// True if this member is the debtor of a debt retained in the open round:
/// their internal balance then cannot decrease.
pub fn is_frozen_debtor(env: &Env, slot: u32) -> bool {
    match round(env) {
        None => false,
        Some(r) => debts(env)
            .iter()
            .any(|d| d.debtor == slot && r.debts.contains(d.id)),
    }
}

/// Appends a debt at the end of the list. The caller has already checked authorisations.
/// A commerce debt is already due: a removed or suspended member receives it too,
/// and the circle's minimum amount does not apply.
#[allow(clippy::too_many_arguments)]
pub fn push_debt(
    env: &Env,
    debtor: &Address,
    creditor: &Address,
    amount: i128,
    due: u64,
    eligible_from: u64,
    manual: bool,
    reference: BytesN<32>,
) -> u64 {
    let cfg = config(env);
    let ms = members(env);
    let slot: fn(&Env, &Vec<Member>, &Address) -> u32 =
        if manual { active_slot } else { known_slot };
    let d = slot(env, &ms, debtor);
    let c = slot(env, &ms, creditor);
    if d == c {
        panic_with_error!(env, Error::NotAllowed);
    }
    if manual && ms.get_unchecked(d).5 {
        panic_with_error!(env, Error::Suspended);
    }
    let floor = if manual { cfg.min_amount } else { 1 };
    if amount < floor || amount > cfg.max_amount {
        panic_with_error!(env, Error::BadAmount);
    }
    let mut ds = debts(env);
    if ds.len() >= MAX_DEBTS {
        panic_with_error!(env, Error::Full);
    }
    // Typed in: quota per debtor, and slots reserved for commerce. Commerce: quota per
    // debtor and creditor pair, which nobody fills without the seller's signature.
    if manual && ds.iter().filter(|x| x.manual).count() as u32 >= MAX_DEBTS - RESERVED_DEBTS {
        panic_with_error!(env, Error::Full);
    }
    let same = ds
        .iter()
        .filter(|x| x.manual == manual && x.debtor == d && (manual || x.creditor == c))
        .count();
    if same as u32 >= cfg.quota {
        panic_with_error!(env, Error::Quota);
    }
    let id = next_id(env);
    ds.push_back(Debt {
        id,
        debtor: d,
        creditor: c,
        amount,
        age: 0,
        eligible_from,
        due,
        manual,
        ceded: false,
        asking_price: 0,
        reference,
    });
    put(env, &Key::Debts, &ds);
    id
}

pub fn token_in(env: &Env, from: &Address, amount: i128) {
    token::TokenClient::new(env, &config(env).token).transfer(
        from,
        env.current_contract_address(),
        &amount,
    );
}

pub fn token_out(env: &Env, to: &Address, amount: i128) {
    token::TokenClient::new(env, &config(env).token).transfer(
        &env.current_contract_address(),
        to,
        &amount,
    );
}
