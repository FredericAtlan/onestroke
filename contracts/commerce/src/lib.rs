//! Building orders and pay-by-time. Holds no money: everything goes through the core.
#![no_std]
use soroban_sdk::{contract, contractimpl, Address, Env};

pub mod error;
pub mod types;

mod money;
mod orders;
mod stream;

pub use error::Error;
pub use types::*;

#[contract]
pub struct Commerce;

#[contractimpl]
impl Commerce {
    pub fn __constructor(env: Env, core: Address) {
        env.storage().instance().set(&Key::Core, &core);
        money::bump_instance(&env);
    }
}
