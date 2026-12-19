//! Calls reserved to the commerce contract.
//!
//! Under `Key::Escrow(key)`, the core keeps the payer and the locked amount. `release` distributes
//! exactly this amount: a payment addressed to the core itself stays locked under the same
//! key, the others are credited to internal balances.
use soroban_sdk::{
    contractevent, contractimpl, contracttype, panic_with_error, Address, BytesN, Env, Vec,
};

use crate::clearing::DebtRegistered;
use crate::{store, Core, CoreArgs, CoreClient, Error, Key, Payout, ACTIVE, REMOVED};

#[contracttype]
#[derive(Clone)]
struct Locked(Address, i128);

#[contractevent]
pub struct CommerceSet {
    pub commerce: Address,
}

#[contractevent]
pub struct FundsLocked {
    #[topic]
    pub key: u64,
    pub payer: Address,
    pub amount: i128,
}

/// `paid`: sum taken out of the key, `kept`: what stays locked there. The detail of the payments
/// is in the call arguments: publishing it would exceed the event size allowed
/// for a large plan.
#[contractevent]
pub struct FundsReleased {
    #[topic]
    pub key: u64,
    pub paid: i128,
    pub kept: i128,
}

/// A repeated address receives one commitment per occurrence.
#[contractevent]
pub struct PartiesHeld {
    pub parties: Vec<Address>,
}

#[contractevent]
pub struct PartiesUnheld {
    pub parties: Vec<Address>,
}

/// Only the address registered by `set_commerce` passes.
fn only_commerce(env: &Env) {
    let commerce: Option<Address> = env.storage().instance().get(&Key::Commerce);
    match commerce {
        Some(c) => c.require_auth(),
        None => panic_with_error!(env, Error::NotAllowed),
    }
}

#[contractimpl]
impl Core {
    /// Manager, only once.
    pub fn set_commerce(env: Env, commerce: Address) {
        store::admin(&env).require_auth();
        let s = env.storage().instance();
        if s.has(&Key::Commerce) {
            panic_with_error!(&env, Error::AlreadySet);
        }
        s.set(&Key::Commerce, &commerce);
        store::bump_instance(&env);
        CommerceSet { commerce }.publish(&env);
    }

    /// Read: the commerce contract wired to this circle, if any. Members check it before they
    /// deposit: the core obeys this address.
    pub fn commerce(env: Env) -> Option<Address> {
        env.storage().instance().get(&Key::Commerce)
    }

    /// Commerce: locks a payer's money under a key.
    pub fn lock(env: Env, key: u64, payer: Address, amount: i128) {
        only_commerce(&env);
        payer.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        if store::get::<Locked>(&env, &Key::Escrow(key)).is_some() {
            panic_with_error!(&env, Error::AlreadySet);
        }
        // A removed member must be able to settle their open orders.
        let mut ms = store::members(&env);
        let i = store::known_slot(&env, &ms, &payer);
        let mut m = ms.get_unchecked(i);
        m.3 += 1;
        ms.set(i, m);
        store::put(&env, &Key::Members, &ms);
        store::put(&env, &Key::Escrow(key), &Locked(payer.clone(), amount));
        store::token_in(&env, &payer, amount);
        FundsLocked { key, payer, amount }.publish(&env);
    }

    /// Commerce: commits the parties of an order, who can then neither be purged nor
    /// take back their contribution.
    pub fn hold(env: Env, parties: Vec<Address>) {
        only_commerce(&env);
        let mut ms = store::members(&env);
        for who in parties.iter() {
            let i = store::known_slot(&env, &ms, &who);
            let mut m = ms.get_unchecked(i);
            m.3 += 1;
            ms.set(i, m);
        }
        store::put(&env, &Key::Members, &ms);
        PartiesHeld { parties }.publish(&env);
    }

    /// Commerce: releases the parties of a finished order.
    pub fn unhold(env: Env, parties: Vec<Address>) {
        only_commerce(&env);
        let mut ms = store::members(&env);
        for who in parties.iter() {
            if let Some(i) = store::slot_of(&ms, &who) {
                let mut m = ms.get_unchecked(i);
                m.3 = m.3.saturating_sub(1);
                ms.set(i, m);
            }
        }
        store::put(&env, &Key::Members, &ms);
        PartiesUnheld { parties }.publish(&env);
    }

    /// Read: ceiling of a debt.
    pub fn max_amount(env: Env) -> i128 {
        store::config(&env).max_amount
    }

    /// Commerce: the sum of the payments equals exactly the locked amount.
    pub fn release(env: Env, key: u64, payouts: Vec<Payout>) {
        only_commerce(&env);
        let Locked(payer, amount) = match store::get(&env, &Key::Escrow(key)) {
            Some(l) => l,
            None => panic_with_error!(&env, Error::BadState),
        };
        let mut total: i128 = 0;
        for p in payouts.iter() {
            if p.amount < 0 {
                panic_with_error!(&env, Error::BadAmount);
            }
            total = match total.checked_add(p.amount) {
                Some(t) => t,
                None => panic_with_error!(&env, Error::Overflow),
            };
        }
        if total != amount {
            panic_with_error!(&env, Error::Mismatch);
        }

        let mut ms = store::members(&env);
        let mut kept: i128 = 0;
        for p in payouts.iter() {
            if p.to == env.current_contract_address() {
                kept += p.amount;
                continue;
            }
            if p.amount == 0 {
                continue;
            }
            match store::slot_of(&ms, &p.to) {
                Some(i) if matches!(ms.get_unchecked(i).2, ACTIVE | REMOVED) => {
                    let mut m = ms.get_unchecked(i);
                    m.1 = match m.1.checked_add(p.amount) {
                        Some(v) => v,
                        None => panic_with_error!(&env, Error::Overflow),
                    };
                    ms.set(i, m);
                }
                // Account purged in the meantime: paid to their wallet, nothing stays locked.
                _ => store::token_out(&env, &p.to, p.amount),
            }
        }
        if kept > 0 {
            store::put(&env, &Key::Escrow(key), &Locked(payer, kept));
        } else {
            env.storage().persistent().remove(&Key::Escrow(key));
            if let Some(i) = store::slot_of(&ms, &payer) {
                let mut m = ms.get_unchecked(i);
                m.3 = m.3.saturating_sub(1);
                ms.set(i, m);
            }
        }
        store::put(&env, &Key::Members, &ms);
        FundsReleased {
            key,
            paid: amount - kept,
            kept,
        }
        .publish(&env);
    }

    /// Commerce: creates a certain debt arising from an order.
    pub fn add_debt(
        env: Env,
        debtor: Address,
        creditor: Address,
        amount: i128,
        due: u64,
        eligible_from: u64,
        reference: BytesN<32>,
    ) -> u64 {
        only_commerce(&env);
        let id = store::push_debt(
            &env,
            &debtor,
            &creditor,
            amount,
            due,
            eligible_from,
            false,
            reference,
        );
        DebtRegistered {
            id,
            debtor,
            creditor,
            amount,
        }
        .publish(&env);
        id
    }

    /// Read: active member, not suspended.
    pub fn can_buy_on_credit(env: Env, member: Address) -> bool {
        let ms = store::members(&env);
        match store::slot_of(&ms, &member) {
            Some(i) => {
                let m = ms.get_unchecked(i);
                m.2 == ACTIVE && !m.5
            }
            None => false,
        }
    }
}
