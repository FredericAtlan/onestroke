use soroban_sdk::{contracttype, Address, BytesN, Vec};

/// Maximum number of active debts: the size of a proposal mask.
pub const MAX_DEBTS: u32 = 64;
/// Slots that hand-typed debts cannot occupy: they are kept for commerce.
pub const RESERVED_DEBTS: u32 = 16;
/// A typed-in debt never expires less than 30 days (or two grace periods) after the due date.
pub const MIN_EXPIRY: u64 = 2_592_000;
pub const BPS: i128 = 10_000;
pub const MAX_MEMBERS: u32 = 64;
pub const MAX_LINES: u32 = 32;
/// Bound that guarantees 64 weighted amounts fit in an i128.
pub const MAX_AMOUNT: i128 = 1_000_000_000_000_000_000_000_000_000;

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub token: Address,
    /// Hash of the agreement each member signs on joining.
    pub convention: BytesN<32>,
    pub window: u64,
    pub min_gap: u64,
    pub max_members: u32,
    pub max_lines: u32,
    pub quota: u32,
    pub ttl_rounds: u32,
    pub score_base: u32,
    pub age_cap: u32,
    pub min_amount: i128,
    pub max_amount: i128,
    pub grace: u64,
    pub guarantee_cap: i128,
}

#[contracttype]
pub enum Key {
    Admin,
    Config,
    Commerce,
    /// Vec<Member>; a member's position never changes.
    Members,
    /// Vec<Debt>, sorted from oldest to most recent (appended at the end).
    Debts,
    Lines,
    Round,
    Last,
    NextId,
    /// (end time, number) of the last round.
    LastEnd,
    Fund,
    Escrow(u64),
    /// Map<Address, i128>: what each contributor has lost for this debtor (by slot).
    Loss(u32),
    /// Map<Address, i128>: shares reimbursed to contributors whose account was purged.
    Recoveries,
    /// Payment record counters of a purged account.
    Passport(Address),
}

/// Tuple structs: no field names stored.
#[contracttype]
#[derive(Clone)]
pub struct Member(
    pub Address,
    pub i128, // 1 internal balance
    pub u32,  // 2 state: INVITED, ACTIVE, REMOVED, FREE
    pub u32,  // 3 open commitments
    pub i128, // 4 guarantee contribution
    pub bool, // 5 suspended (the fund paid for them)
    pub i128, // 6 settled on time
    pub i128, // 7 settled late
    pub i128, // 8 unpaid
    pub i128, // 9 lost disputes
);
pub const INVITED: u32 = 0;
pub const ACTIVE: u32 = 1;
pub const REMOVED: u32 = 2;
pub const FREE: u32 = 3;

#[contracttype]
#[derive(Clone)]
pub struct Debt {
    pub id: u64,
    pub debtor: u32,
    pub creditor: u32,
    pub amount: i128,
    /// Rounds not settled since the due date.
    pub age: u32,
    pub eligible_from: u64,
    pub due: u64,
    pub manual: bool,
    pub ceded: bool,
    pub asking_price: i128,
    pub reference: BytesN<32>,
}

#[contracttype]
#[derive(Clone)]
pub struct Line {
    pub id: u64,
    pub lender: u32,
    pub borrower: u32,
    pub creditor: u32,
    pub reserve: i128,
    pub drawn: i128,
    pub accepted: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct Round {
    pub number: u32,
    pub window_end: u64,
    /// Numbers of the retained debts, in order: bit 0 is the first.
    pub debts: Vec<u64>,
    pub balances: Vec<i128>,
    /// (line number, reserve) at the time of closing.
    pub reserves: Vec<(u64, i128)>,
    pub best_mask: u64,
    pub best_score: i128,
    pub solver: Option<Address>,
}

#[contracttype]
#[derive(Clone)]
pub struct Settlement {
    pub number: u32,
    pub mask: u64,
    pub score: i128,
    pub solver: Option<Address>,
    /// Balances snapshotted at closing.
    pub balances_before: Vec<i128>,
    /// Usable (line, reserve) pairs: without them, the settlement cannot be checked.
    pub reserves: Vec<(u64, i128)>,
    pub debts: Vec<Debt>,
}

#[contracttype]
#[derive(Clone)]
pub struct Payout {
    pub to: Address,
    pub amount: i128,
}
