//! Core: members, escrow, debts, netting, credit, claim sales, guarantee, payment record.
#![no_std]
use soroban_sdk::{contract, contractimpl, panic_with_error, Address, Env, Vec};

pub mod error;
pub mod types;

mod claims;
mod clearing;
mod credit;
mod escrow;
mod guarantee;
mod members;
pub(crate) mod store;

pub use error::Error;
pub use guarantee::Fund;
pub use types::*;

#[contract]
pub struct Core;

#[contractimpl]
impl Core {
    pub fn __constructor(env: Env, admin: Address, config: Config) {
        let valid = config.window > 0
            && config.min_gap > 0
            && config.min_amount > 0
            && config.max_amount >= config.min_amount
            && config.max_amount <= MAX_AMOUNT
            && (1..=MAX_MEMBERS).contains(&config.max_members)
            && config.max_lines <= MAX_LINES
            && config.quota > 0
            && config.score_base > 0
            && config.guarantee_cap >= 0
            && config.ttl_rounds > 0
            && config.grace >= config.window
            && config
                .max_amount
                .checked_mul(config.score_base as i128 + config.age_cap as i128)
                .and_then(|x| x.checked_mul(MAX_DEBTS as i128))
                .is_some();
        if !valid {
            panic_with_error!(&env, Error::BadAmount);
        }
        let s = env.storage().instance();
        s.set(&Key::Admin, &admin);
        s.set(&Key::Config, &config);
        store::bump_instance(&env);
    }

    /// Read.
    pub fn config(env: Env) -> Config {
        store::config(&env)
    }

    /// Read: all slots, in the order used by debts and lines.
    pub fn members(env: Env) -> Vec<Member> {
        store::members(&env)
    }

    /// Read.
    pub fn lines(env: Env) -> Vec<Line> {
        store::lines(&env)
    }
}
