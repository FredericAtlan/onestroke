//! Calls to the core, storage and shared splits.
use soroban_sdk::{
    contractclient, contracttype, panic_with_error, xdr::ToXdr, Address, BytesN, Env, IntoVal, Val,
    Vec,
};

use crate::{Error, Key, Share, Vault};

pub const BPS: i128 = 10_000;
pub const MAX_AMOUNT: i128 = 1_000_000_000_000_000_000_000_000_000;
/// Upper bound of delays (ten years): no date addition can overflow.
pub const MAX_DELAY: u64 = 315_360_000;
/// `ACTIVE` state of a member in the core.
const ACTIVE: u32 = 1;
/// As in the core: about 120 days, within the network maximum.
const TTL_TARGET: u32 = 2_073_600;
const TTL_STEP: u32 = 518_400;
const TTL_MARGIN: u32 = 17_280;

/// Copies of the core types, read by the network field by field.
#[contracttype]
#[derive(Clone)]
pub struct Payout {
    pub to: Address,
    pub amount: i128,
}

#[contracttype]
pub struct CoreMember(
    pub Address,
    pub i128,
    pub u32,
    pub u32,
    pub i128,
    pub bool,
    pub i128,
    pub i128,
    pub i128,
    pub i128,
);

#[allow(dead_code)]
#[contractclient(name = "CoreClient")]
trait CoreCalls {
    fn lock(env: Env, key: u64, payer: Address, amount: i128);
    fn release(env: Env, key: u64, payouts: Vec<Payout>);
    fn add_debt(
        env: Env,
        debtor: Address,
        creditor: Address,
        amount: i128,
        due: u64,
        eligible_from: u64,
        reference: BytesN<32>,
    ) -> u64;
    fn hold(env: Env, parties: Vec<Address>);
    fn unhold(env: Env, parties: Vec<Address>);
    fn max_amount(env: Env) -> i128;
    fn can_buy_on_credit(env: Env, member: Address) -> bool;
    fn member(env: Env, member: Address) -> CoreMember;
}

pub fn core_address(env: &Env) -> Address {
    env.storage().instance().get(&Key::Core).unwrap()
}

pub fn core(env: &Env) -> CoreClient<'_> {
    CoreClient::new(env, &core_address(env))
}

fn target(env: &Env) -> u32 {
    TTL_TARGET.min(env.storage().max_ttl())
}

/// Extends the commerce instance and code, by at most `TTL_STEP` per call.
pub fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl_with_limits(target(env), TTL_MARGIN, TTL_STEP);
}

/// Writes a persistent entry and extends its lifetime.
pub fn put<K: IntoVal<Env, Val>, V: IntoVal<Env, Val>>(env: &Env, key: &K, value: &V) {
    let to = target(env);
    let s = env.storage().persistent();
    s.set(key, value);
    s.extend_ttl(key, to.saturating_sub(TTL_MARGIN), to);
    bump_instance(env);
}

/// Number drawn from a hash: 51 bits, so escrow keys remain exact integers
/// in JavaScript.
pub fn derive<T: ToXdr>(env: &Env, data: T) -> u64 {
    let hash = env.crypto().sha256(&data.to_xdr(env)).to_array();
    let mut head = [0u8; 8];
    head.copy_from_slice(&hash[..8]);
    u64::from_be_bytes(head) >> 13
}

/// Number of a creation: it depends only on its content and on the number of identical creations
/// already made. The artisan is part of it and must sign: no third party can change it between
/// the collection of signatures and the submission.
pub fn new_id<T: ToXdr>(env: &Env, kind: u32, terms: T) -> u64 {
    let terms: BytesN<32> = env.crypto().sha256(&terms.to_xdr(env)).into();
    let content: BytesN<32> = env.crypto().sha256(&(kind, terms).to_xdr(env)).into();
    let key = Key::Copies(content.clone());
    let n: u32 = env.storage().persistent().get(&key).unwrap_or(0);
    put(env, &key, &(n + 1));
    derive(env, (content, n))
}

pub fn part(amount: i128, bps: u32) -> i128 {
    amount * bps as i128 / BPS
}

pub fn check_active(env: &Env, who: &Address) {
    if core(env).member(who).2 != ACTIVE {
        panic_with_error!(env, Error::NotAllowed);
    }
}

/// Splits a sum between the beneficiaries, the rest to the artisan.
pub fn split(out: &mut Vec<Payout>, seller: &Address, shares: &Vec<Share>, amount: i128) {
    if amount == 0 {
        return;
    }
    let mut rest = amount;
    for s in shares.iter() {
        let cut = part(amount, s.bps);
        rest -= cut;
        out.push_back(Payout {
            to: s.to,
            amount: cut,
        });
    }
    out.push_back(Payout {
        to: seller.clone(),
        amount: rest,
    });
}

/// Takes `total` out of key `key`, which holds `left`; the remainder stays locked.
pub fn release(env: &Env, key: u64, mut out: Vec<Payout>, total: i128, left: &mut i128) {
    if total == 0 {
        return;
    }
    *left -= total;
    out.push_back(Payout {
        to: core_address(env),
        amount: *left,
    });
    core(env).release(&key, &out);
}

pub fn money_key(vault: u64) -> u64 {
    vault * 2
}

pub fn bond_key(vault: u64) -> u64 {
    vault * 2 + 1
}

pub fn vault(env: &Env, id: u64) -> Vault {
    env.storage()
        .persistent()
        .get(&Key::Vault(id))
        .unwrap_or(Vault { money: 0, bonds: 0 })
}
