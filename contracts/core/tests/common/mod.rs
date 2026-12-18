//! Shared test setup: a circle, a token, members with money.
#![allow(dead_code)]
use settlement_core::{Config, Core, CoreClient};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, BytesN, Env,
};

pub struct Setup {
    pub env: Env,
    pub admin: Address,
    pub token: Address,
    pub core: Address,
}

pub fn config(env: &Env, token: &Address) -> Config {
    Config {
        token: token.clone(),
        convention: BytesN::from_array(env, &[1; 32]),
        window: 120,
        min_gap: 180,
        max_members: 64,
        max_lines: 32,
        quota: 8,
        ttl_rounds: 12,
        score_base: 4,
        age_cap: 12,
        min_amount: 1,
        max_amount: 1_000_000_000,
        grace: 86_400,
        guarantee_cap: 100_000,
    }
}

pub fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);
    let admin = Address::generate(&env);
    let token = env
        .register_stellar_asset_contract_v2(admin.clone())
        .address();
    let core = env.register(Core, (admin.clone(), config(&env, &token)));
    Setup {
        env,
        admin,
        token,
        core,
    }
}

impl Setup {
    pub fn client(&self) -> CoreClient<'_> {
        CoreClient::new(&self.env, &self.core)
    }

    pub fn balance(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.token).balance(who)
    }

    /// Active member with `wallet` tokens in their wallet and a zero internal balance.
    pub fn member(&self, wallet: i128) -> Address {
        let who = Address::generate(&self.env);
        self.client().invite(&who);
        self.client()
            .join(&who, &BytesN::from_array(&self.env, &[1; 32]));
        StellarAssetClient::new(&self.env, &self.token).mint(&who, &wallet);
        who
    }

    pub fn wait(&self, seconds: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + seconds);
    }
}
