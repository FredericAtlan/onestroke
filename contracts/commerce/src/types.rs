use soroban_sdk::{contracttype, Address, BytesN, Vec};

#[contracttype]
pub enum Key {
    Core,
    /// Number of creations already made with exactly this content.
    Copies(BytesN<32>),
    Order(u64),
    /// Money of an order or plan, still locked in the core.
    Vault(u64),
    Stream(u64),
}

#[contracttype]
#[derive(Clone)]
pub struct Share {
    pub to: Address,
    pub bps: u32,
}

/// Signed terms. All delays are in seconds.
#[contracttype]
#[derive(Clone)]
pub struct Terms {
    /// Artisan.
    pub seller: Address,
    /// Owner.
    pub buyer: Address,
    /// Site foreman; without one the owner validates.
    pub foreman: Option<Address>,
    pub amount: i128,
    /// Artisan's performance bond, 0 if none.
    pub bond: i128,
    /// Share paid at signing, 0 if none.
    pub advance: i128,
    /// True: money locked at signing. False: debt on payment.
    pub secured: bool,
    pub shares: Vec<Share>,
    pub offer_until: u64,
    /// Completion due date: the penalty runs from then on.
    pub deliver_until: u64,
    /// Last date on which completion can be declared.
    pub end_limit: u64,
    /// Contest delay after validation; 0: the signature pays immediately.
    pub contest_delay: u64,
    /// Blocking delay, after which the foreman's last word applies.
    pub block_delay: u64,
    /// Delay before a debt falls due (credit mode).
    pub payment_delay: u64,
    pub late_period: u64,
    /// Penalty per started period.
    pub late_bps: u32,
    pub late_cap_bps: u32,
    pub retention_bps: u32,
    pub retention_delay: u64,
    pub reference: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum State {
    Proposed,
    Ordered,
    /// Completion declared, the foreman has said nothing.
    Declared,
    /// Validated, contest delay running.
    Validated,
    /// Contested, refused or under reservations.
    Blocked,
    /// Closed, the artisan received more than the advance.
    Accepted,
    /// Closed with no payment beyond the advance.
    Cancelled,
}

/// Debt refused by the core, to be registered again.
#[contracttype]
#[derive(Clone)]
pub struct Pending {
    pub amount: i128,
    pub due: u64,
    pub eligible_from: u64,
}

#[contracttype]
#[derive(Clone)]
pub struct Order {
    pub terms: Terms,
    pub state: State,
    pub proof: Option<BytesN<32>>,
    /// Escrow: its own number, or that of the first stage of the plan.
    pub vault: u64,
    pub validated_at: u64,
    /// After this date, a blocked situation resolves by itself.
    pub resolve_at: u64,
    /// `resolve_at` has been pushed back: further reservations no longer move it.
    pub extended: bool,
    pub contested: bool,
    /// The foreman's last word is an explicit refusal; without a foreman, never true.
    pub refused: bool,
    pub penalty: i128,
    /// Total amount the foreman approves, advance included.
    pub approved: i128,
    /// Total amount taken out of the sum on the artisan's account, retention included (including
    /// retention later returned to the owner, see `forfeited`).
    pub paid: i128,
    /// Total retained since signing.
    pub retained: i128,
    /// Retention still held.
    pub held: i128,
    /// Part of `held` blocked by the pending defect: what was held when it was recorded.
    pub disputed: i128,
    /// Retention returned to the owner after a defect.
    pub forfeited: i128,
    pub held_until: u64,
    /// 0 with no defect recorded; otherwise the date `disputed` goes back to the owner.
    pub defect_until: u64,
    /// Bond still locked.
    pub bond: i128,
    /// At most one entry: successive refusals are merged.
    pub pending: Vec<Pending>,
    /// The parties are committed in the core (`hold`).
    pub holding: bool,
}

/// Money and bonds still locked in the core.
#[contracttype]
#[derive(Clone)]
pub struct Vault {
    pub money: i128,
    pub bonds: i128,
}

/// Pay-by-time.
#[contracttype]
#[derive(Clone)]
pub struct StreamTerms {
    pub worker: Address,
    pub owner: Address,
    /// Cap locked at opening.
    pub cap: i128,
    /// Amount earned per checked-in second.
    pub rate: i128,
    /// Duration covered by one check-in.
    pub window: u64,
    /// Total pause duration allowed to the owner.
    pub max_pause: u64,
    /// End of the contract: from then on anyone can close it.
    pub until: u64,
    pub retention_bps: u32,
    pub retention_delay: u64,
    pub reference: BytesN<32>,
}

/// A sum locked under a core key (opening or cap increase).
#[contracttype]
#[derive(Clone)]
pub struct Tranche {
    pub key: u64,
    pub left: i128,
}

#[contracttype]
#[derive(Clone)]
pub struct Stream {
    pub terms: StreamTerms,
    pub cap: i128,
    pub closed: bool,
    pub paused_at: Option<u64>,
    pub paused_total: u64,
    /// Time counted so far.
    pub counted_until: u64,
    /// End of the window of the last check-in.
    pub covered_until: u64,
    pub earned: i128,
    /// Already paid to the artisan.
    pub paid: i128,
    pub held: i128,
    pub held_until: u64,
    pub tranches: Vec<Tranche>,
}
