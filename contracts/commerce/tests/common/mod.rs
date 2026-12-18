//! Shared test world: a core, the commerce contract, an asset and members. Time:
//! deadline 3 min, contest 1 min, blocking 3 min, period 1 min, warranty 2 min.
#![allow(dead_code)]
use settlement_commerce::{
    Commerce, CommerceClient, Error, Order, State, Stream, StreamTerms, Terms,
};
use settlement_core::{Config, Core, CoreClient, Debt, Key};
use soroban_sdk::{
    testutils::{Address as _, IssuerFlags, Ledger, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    xdr::ToXdr,
    Address, BytesN, Env, IntoVal, Val, Vec,
};

pub const START: u64 = 1_000_000;
pub const DEADLINE: u64 = START + 180;
pub const CONTEST: u64 = 60;
pub const BLOCK: u64 = 180;
pub const PERIOD: u64 = 60;
pub const WARRANTY: u64 = 120;
pub const WALLET: i128 = 100_000;

pub struct S {
    pub env: Env,
    pub token: Address,
    pub core: Address,
    pub commerce: Address,
    /// Artisan.
    pub seller: Address,
    /// Owner.
    pub buyer: Address,
    /// Supplier, or second artisan.
    pub carrier: Address,
    /// Site foreman: neither a member nor paid.
    pub foreman: Address,
}

pub fn setup() -> S {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(START);
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    // As on an asset whose issuer can freeze a trustline.
    sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    let token = sac.address();
    let core = env.register(Core, (admin.clone(), config(&env, &token)));
    let commerce = env.register(Commerce, (core.clone(),));
    CoreClient::new(&env, &core).set_commerce(&commerce);
    let foreman = Address::generate(&env);
    let mut s = S {
        seller: admin.clone(),
        buyer: admin.clone(),
        carrier: admin,
        env,
        token,
        core,
        commerce,
        foreman,
    };
    (s.seller, s.buyer, s.carrier) = (s.member(), s.member(), s.member());
    s
}

pub fn config(env: &Env, token: &Address) -> Config {
    Config {
        token: token.clone(),
        convention: BytesN::from_array(env, &[1; 32]),
        window: 120,
        min_gap: 180,
        max_members: 64,
        max_lines: 32,
        quota: 2,
        ttl_rounds: 12,
        score_base: 4,
        age_cap: 12,
        min_amount: 1,
        max_amount: 1_000_000_000,
        grace: 86_400,
        guarantee_cap: 100_000,
    }
}

impl S {
    pub fn member(&self) -> Address {
        let who = Address::generate(&self.env);
        self.core().invite(&who);
        self.core()
            .join(&who, &BytesN::from_array(&self.env, &[1; 32]));
        StellarAssetClient::new(&self.env, &self.token).mint(&who, &WALLET);
        who
    }
    pub fn c(&self) -> CommerceClient<'_> {
        CommerceClient::new(&self.env, &self.commerce)
    }
    pub fn core(&self) -> CoreClient<'_> {
        CoreClient::new(&self.env, &self.core)
    }
    /// A stage at 1,000, with a foreman, without bond, advance or retention.
    pub fn terms(&self) -> Terms {
        Terms {
            seller: self.seller.clone(),
            buyer: self.buyer.clone(),
            foreman: Some(self.foreman.clone()),
            amount: 1_000,
            bond: 0,
            advance: 0,
            secured: true,
            shares: Vec::new(&self.env),
            offer_until: START + 60,
            deliver_until: DEADLINE,
            end_limit: DEADLINE,
            contest_delay: CONTEST,
            block_delay: BLOCK,
            payment_delay: 0,
            late_period: PERIOD,
            late_bps: 0,
            late_cap_bps: 0,
            retention_bps: 0,
            retention_delay: 0,
            reference: BytesN::from_array(&self.env, &[9; 32]),
        }
    }
    /// The common example: bond of 100.
    pub fn bonded(&self) -> Terms {
        Terms {
            bond: 100,
            ..self.terms()
        }
    }
    pub fn late(&self) -> Terms {
        Terms {
            late_bps: 500,
            late_cap_bps: 5_000,
            end_limit: DEADLINE + 900,
            ..self.terms()
        }
    }
    pub fn retained(&self) -> Terms {
        Terms {
            retention_bps: 500,
            retention_delay: WARRANTY,
            ..self.terms()
        }
    }
    pub fn hash(&self, t: &Terms) -> BytesN<32> {
        self.env
            .crypto()
            .sha256(&t.clone().to_xdr(&self.env))
            .into()
    }
    pub fn proof(&self) -> BytesN<32> {
        BytesN::from_array(&self.env, &[3; 32])
    }
    pub fn ordered(&self, t: &Terms) -> u64 {
        let id = self.c().propose_order(t);
        self.c().sign_order(&id, &self.hash(t));
        id
    }
    pub fn declared(&self, t: &Terms) -> u64 {
        let id = self.ordered(t);
        self.c().declare_delivery(&id, &self.proof());
        id
    }
    pub fn plan(&self, stages: &[Terms]) -> Vec<u64> {
        let mut v = Vec::new(&self.env);
        for t in stages {
            v.push_back(t.clone());
        }
        self.c().sign_plan(&v)
    }
    pub fn now(&self) -> u64 {
        self.env.ledger().timestamp()
    }
    pub fn at(&self, t: u64) {
        self.env.ledger().set_timestamp(t);
    }
    pub fn wait(&self, seconds: u64) {
        self.at(self.now() + seconds);
    }
    pub fn order(&self, id: u64) -> Order {
        self.c().order(&id)
    }
    pub fn state(&self, id: u64) -> State {
        self.order(id).state
    }
    /// Internal balance in the core.
    pub fn internal(&self, who: &Address) -> i128 {
        self.core().member(who).1
    }
    pub fn wallet(&self, who: &Address) -> i128 {
        TokenClient::new(&self.env, &self.token).balance(who)
    }
    /// What came back or left, relative to the starting wallet.
    pub fn net(&self, who: &Address) -> i128 {
        self.wallet(who) + self.internal(who) - WALLET
    }
    pub fn gains(&self, seller: i128, buyer: i128) {
        assert_eq!(self.internal(&self.seller), seller, "artisan");
        assert_eq!(self.internal(&self.buyer), buyer, "owner");
    }
    /// The escrow holds the internal balances plus `locked`; the commerce contract and the foreman have nothing.
    pub fn conserved(&self, locked: i128) {
        let members = [&self.seller, &self.buyer, &self.carrier];
        let inside: i128 = members.iter().map(|a| self.internal(a)).sum();
        assert_eq!(self.wallet(&self.core), inside + locked, "escrow");
        assert_eq!(self.wallet(&self.commerce), 0);
        assert_eq!(self.wallet(&self.foreman), 0);
        let outside: i128 = members.iter().map(|a| self.wallet(a)).sum();
        assert_eq!(outside + self.wallet(&self.core), 3 * WALLET);
    }
    pub fn engagements(&self, who: &Address) -> u32 {
        self.core().member(who).3
    }
    /// (amount, due date, nettable from)
    pub fn debts(&self) -> std::vec::Vec<(i128, u64, u64)> {
        self.env.as_contract(&self.core, || {
            let ds: Vec<Debt> = self
                .env
                .storage()
                .persistent()
                .get(&Key::Debts)
                .unwrap_or(Vec::new(&self.env));
            ds.iter()
                .map(|d| (d.amount, d.due, d.eligible_from))
                .collect()
        })
    }
    /// Only the signature of `who` is provided for the next call.
    pub fn only<A: IntoVal<Env, Vec<Val>>>(&self, who: &Address, fn_name: &str, args: A) {
        self.env.mock_auths(&[MockAuth {
            address: who,
            invoke: &MockAuthInvoke {
                contract: &self.commerce,
                fn_name,
                args: args.into_val(&self.env),
                sub_invokes: &[],
            },
        }]);
    }
    pub fn signers(&self) -> std::vec::Vec<Address> {
        self.env.auths().iter().map(|a| a.0.clone()).collect()
    }
    pub fn stream_terms(&self, cap: i128) -> StreamTerms {
        StreamTerms {
            worker: self.seller.clone(),
            owner: self.buyer.clone(),
            cap,
            rate: 10,
            window: 25,
            max_pause: 60,
            until: self.now() + 3_600,
            retention_bps: 500,
            retention_delay: WARRANTY,
            reference: BytesN::from_array(&self.env, &[8; 32]),
        }
    }
    pub fn flow(&self, id: u64) -> Stream {
        self.c().stream(&id)
    }
}

pub fn err<T: core::fmt::Debug, E: core::fmt::Debug>(
    r: Result<T, Result<soroban_sdk::Error, E>>,
    e: Error,
) {
    match r {
        Err(Ok(x)) => assert_eq!(x, soroban_sdk::Error::from(e)),
        other => panic!("expected {e:?}, got {other:?}"),
    }
}
