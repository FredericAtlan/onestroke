//! Mutual fund against non-payment.
//!
//! The fund is not a member and takes no slot: netting indexes
//! positions by member slot (64 at most). When it pays, the debt therefore leaves
//! `Key::Debts` and becomes a claim of the fund on the debtor, held under `Key::Fund` and
//! extinguished by `reimburse`. It no longer takes part in netting.
//!
//! Contributions form a common pot where each has a share: `Member.4`, in tokens. A
//! payment by the fund is immediately taken from the shares, pro rata, and recorded under
//! `Key::Loss(debtor)`: a contributor who joins later bears nothing, and reimbursements
//! go back to those who lost. Sum of shares <= tokens in the pot (the rest is a rounding
//! remainder, consumed first). Contributions and reimbursements come from the wallet.
use soroban_sdk::{
    contractevent, contractimpl, contracttype, panic_with_error, Address, Env, Map, Vec, U256,
};

use crate::claims::{find_debt, refuse_if_retained};
use crate::credit;
use crate::{
    store, Core, CoreArgs, CoreClient, Debt, Error, Key, Member, ACTIVE, MAX_MEMBERS, REMOVED,
};

/// (tokens held by the fund, (debtor slot, remaining due), claimed debts)
#[contracttype]
#[derive(Clone)]
pub struct Fund(pub i128, pub Vec<(u32, i128)>, pub Vec<u64>);

#[contractevent]
pub struct Contributed {
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
pub struct TakenBack {
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
pub struct GuaranteeClaimed {
    #[topic]
    pub id: u64,
}

#[contractevent]
pub struct GuaranteePaid {
    #[topic]
    pub id: u64,
    #[topic]
    pub debtor: Address,
    pub creditor: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Reimbursed {
    #[topic]
    pub debtor: Address,
    pub amount: i128,
    pub remaining: i128,
}

fn load(env: &Env) -> Fund {
    store::get(env, &Key::Fund).unwrap_or(Fund(0, Vec::new(env), Vec::new(env)))
}

/// Position and remaining amount due of a debtor to the fund.
fn owed(fund: &Fund, slot: u32) -> (Option<u32>, i128) {
    for i in 0..fund.1.len() {
        let (s, amount) = fund.1.get_unchecked(i);
        if s == slot {
            return (Some(i), amount);
        }
    }
    (None, 0)
}

fn add(env: &Env, a: i128, b: i128) -> i128 {
    match a.checked_add(b) {
        Some(x) => x,
        None => panic_with_error!(env, Error::Overflow),
    }
}

/// `a * b / c`, rounded down, without intermediate overflow.
fn ratio(env: &Env, a: i128, b: i128, c: i128) -> i128 {
    let n = |x: i128| U256::from_u128(env, x as u128);
    n(a).mul(&n(b)).div(&n(c)).to_u128().unwrap() as i128
}

/// Debts claimed from the fund: they do not expire.
pub(crate) fn claimed(env: &Env) -> Vec<u64> {
    load(env).2
}

fn losses(env: &Env, key: &Key) -> Map<Address, i128> {
    store::get(env, key).unwrap_or(Map::new(env))
}

/// Takes `amount`, paid for the debtor, from the contributors' shares.
fn absorb(env: &Env, ms: &mut Vec<Member>, debtor: u32, cash: i128, amount: i128) {
    let total = ms.iter().fold(0, |sum, m| add(env, sum, m.4));
    let rest = amount - amount.min(cash - total);
    if rest == 0 {
        return;
    }
    let mut cuts = [0i128; MAX_MEMBERS as usize];
    let mut left = rest;
    for (i, m) in ms.iter().enumerate() {
        cuts[i] = ratio(env, m.4, rest, total);
        left -= cuts[i];
    }
    let key = Key::Loss(debtor);
    let mut loss = losses(env, &key);
    for i in 0..ms.len() {
        let mut m = ms.get_unchecked(i);
        let mut cut = cuts[i as usize];
        if left > 0 && m.4 > cut {
            cut += 1;
            left -= 1;
        }
        if cut > 0 {
            m.4 -= cut;
            let before = loss.get(m.0.clone()).unwrap_or(0);
            loss.set(m.0.clone(), add(env, before, cut));
            ms.set(i, m);
        }
    }
    store::put(env, &key, &loss);
}

/// Share of a reimbursement that goes back to a contributor, within what remains.
fn give_back(
    env: &Env,
    loss: &mut Map<Address, i128>,
    who: &Address,
    amount: i128,
    due: i128,
    budget: &mut i128,
) -> i128 {
    let lost = loss.get(who.clone()).unwrap_or(0);
    let back = ratio(env, lost, amount, due).min(*budget);
    *budget -= back;
    if back > 0 {
        loss.set(who.clone(), lost - back);
    }
    back
}

/// Returns `amount`, out of `due` still owed, to those who paid for the debtor: onto their share
/// if they are members, onto their balance if they are removed, to be withdrawn with `claim_recovery` if
/// their account has been purged. Returns what leaves the pot.
fn restore(env: &Env, ms: &mut Vec<Member>, debtor: u32, amount: i128, due: i128) -> i128 {
    let key = Key::Loss(debtor);
    let mut loss = losses(env, &key);
    let mut budget = amount;
    let mut left_pot = 0;
    let mut gone = loss.keys();
    for i in 0..ms.len() {
        let mut m = ms.get_unchecked(i);
        if !matches!(m.2, ACTIVE | REMOVED) || !loss.contains_key(m.0.clone()) {
            continue;
        }
        if let Some(k) = gone.first_index_of(&m.0) {
            gone.remove(k);
        }
        let back = give_back(env, &mut loss, &m.0, amount, due, &mut budget);
        if m.2 == ACTIVE {
            m.4 = add(env, m.4, back);
        } else {
            m.1 = add(env, m.1, back);
            left_pot += back;
        }
        ms.set(i, m);
    }
    if !gone.is_empty() {
        let mut kept = losses(env, &Key::Recoveries);
        for who in gone.iter() {
            let back = give_back(env, &mut loss, &who, amount, due, &mut budget);
            if back > 0 {
                let before = kept.get(who.clone()).unwrap_or(0);
                kept.set(who, add(env, before, back));
                left_pot += back;
            }
        }
        store::put(env, &Key::Recoveries, &kept);
    }
    if amount == due {
        env.storage().persistent().remove(&key);
    } else {
        store::put(env, &key, &loss);
    }
    left_pot
}

/// Removes the claims whose debt has disappeared or been sold.
fn live_claims(env: &Env, claims: &Vec<u64>, debts: &Vec<Debt>) -> Vec<u64> {
    let mut out = Vec::new(env);
    for id in claims.iter() {
        if debts.iter().any(|d| d.id == id && !d.ceded) {
            out.push_back(id);
        }
    }
    out
}

#[contractimpl]
impl Core {
    /// Read.
    pub fn fund(env: Env) -> Fund {
        load(&env)
    }

    /// Member.
    pub fn contribute(env: Env, member: Address, amount: i128) {
        member.require_auth();
        let mut ms = store::members(&env);
        let i = store::active_slot(&env, &ms, &member);
        if amount <= 0 || amount > store::config(&env).max_amount {
            panic_with_error!(&env, Error::BadAmount);
        }
        let mut m: Member = ms.get_unchecked(i);
        m.4 = add(&env, m.4, amount);
        ms.set(i, m);
        let mut fund = load(&env);
        fund.0 = add(&env, fund.0, amount);
        store::put(&env, &Key::Members, &ms);
        store::put(&env, &Key::Fund, &fund);
        store::token_in(&env, &member, amount);
        Contributed { member, amount }.publish(&env);
    }

    /// Removed member with no open commitment. The never-drawn lines targeting them as
    /// borrower, and their offers not accepted, are closed first. Credit drawn on the lines
    /// they lend keeps as much of their contribution until it is repaid; the rest is returned.
    pub fn take_back(env: Env, member: Address) {
        member.require_auth();
        let mut ms = store::members(&env);
        let i = store::known_slot(&env, &ms, &member);
        let m = ms.get_unchecked(i);
        let in_debt = store::debts(&env).iter().any(|d| d.debtor == i);
        // `m.5`: they still owe the fund.
        if m.2 != REMOVED || m.3 != 0 || m.4 == 0 || m.5 || in_debt {
            panic_with_error!(&env, Error::BadState);
        }
        let mut lines = store::lines(&env);
        if credit::release_undrawn(&env, &mut lines, &mut ms, |l| {
            l.borrower == i || (l.lender == i && !l.accepted)
        }) {
            store::put(&env, &Key::Lines, &lines);
        }
        // As a borrower: what they still owe holds everything.
        if lines
            .iter()
            .any(|l| l.borrower == i && (l.reserve > 0 || l.drawn > 0))
        {
            panic_with_error!(&env, Error::BadState);
        }
        let lent = lines
            .iter()
            .filter(|l| l.lender == i)
            .fold(0, |sum, l| add(&env, sum, l.drawn));
        let mut m = ms.get_unchecked(i);
        let amount = m.4 - lent;
        if amount <= 0 {
            panic_with_error!(&env, Error::BadState);
        }
        let mut fund = load(&env);
        fund.0 -= amount;
        m.1 = add(&env, m.1, amount);
        m.4 -= amount;
        ms.set(i, m);
        store::put(&env, &Key::Members, &ms);
        store::put(&env, &Key::Fund, &fund);
        TakenBack { member, amount }.publish(&env);
    }

    /// Purged contributor: withdraws what has been reimbursed to them since.
    pub fn claim_recovery(env: Env, member: Address) {
        member.require_auth();
        let mut kept = losses(&env, &Key::Recoveries);
        let Some(amount) = kept.get(member.clone()) else {
            panic_with_error!(&env, Error::BadState);
        };
        kept.remove(member.clone());
        store::put(&env, &Key::Recoveries, &kept);
        store::token_out(&env, &member, amount);
        TakenBack { member, amount }.publish(&env);
    }

    /// Creditor: debt unpaid after due date and grace period, not sold.
    pub fn claim_guarantee(env: Env, id: u64) {
        let ds = store::debts(&env);
        let (_, d) = find_debt(&env, &ds, id);
        store::members(&env)
            .get_unchecked(d.creditor)
            .0
            .require_auth();
        if d.ceded {
            panic_with_error!(&env, Error::NotAllowed);
        }
        if env.ledger().timestamp() <= d.due.saturating_add(store::config(&env).grace) {
            panic_with_error!(&env, Error::TooEarly);
        }
        let mut fund = load(&env);
        fund.2 = live_claims(&env, &fund.2, &ds);
        if fund.2.contains(id) {
            panic_with_error!(&env, Error::AlreadySet);
        }
        fund.2.push_back(id);
        store::put(&env, &Key::Fund, &fund);
        GuaranteeClaimed { id }.publish(&env);
    }

    /// Manager: the fund pays the whole debt or nothing, then becomes the creditor.
    pub fn approve_claim(env: Env, id: u64) {
        store::admin(&env).require_auth();
        let mut ds = store::debts(&env);
        let (i, d) = find_debt(&env, &ds, id);
        let mut fund = load(&env);
        if d.ceded {
            panic_with_error!(&env, Error::NotAllowed);
        }
        let claim = match fund.2.first_index_of(id) {
            Some(c) => c,
            None => panic_with_error!(&env, Error::BadState),
        };
        refuse_if_retained(&env, id);
        let (at, already) = owed(&fund, d.debtor);
        let due = add(&env, already, d.amount);
        if due > store::config(&env).guarantee_cap {
            panic_with_error!(&env, Error::Quota);
        }
        if fund.0 < d.amount {
            panic_with_error!(&env, Error::Insufficient);
        }

        let mut ms = store::members(&env);
        absorb(&env, &mut ms, d.debtor, fund.0, d.amount);
        fund.0 -= d.amount;
        match at {
            Some(k) => fund.1.set(k, (d.debtor, due)),
            None => fund.1.push_back((d.debtor, due)),
        }
        fund.2.remove(claim);
        ds.remove(i);

        let mut creditor = ms.get_unchecked(d.creditor);
        creditor.1 = add(&env, creditor.1, d.amount);
        let creditor_address = creditor.0.clone();
        ms.set(d.creditor, creditor);
        let mut debtor = ms.get_unchecked(d.debtor);
        debtor.5 = true;
        debtor.8 = debtor.8.saturating_add(d.amount);
        let debtor_address = debtor.0.clone();
        ms.set(d.debtor, debtor);

        store::put(&env, &Key::Members, &ms);
        store::put(&env, &Key::Debts, &ds);
        store::put(&env, &Key::Fund, &fund);
        GuaranteePaid {
            id,
            debtor: debtor_address,
            creditor: creditor_address,
            amount: d.amount,
        }
        .publish(&env);
    }

    /// Debtor: reimburses the fund and lifts their suspension.
    pub fn reimburse(env: Env, debtor: Address, amount: i128) {
        debtor.require_auth();
        let mut ms = store::members(&env);
        let i = store::known_slot(&env, &ms, &debtor);
        let mut fund = load(&env);
        let (at, due) = owed(&fund, i);
        let k = match at {
            Some(k) => k,
            None => panic_with_error!(&env, Error::BadState),
        };
        if amount <= 0 || amount > due {
            panic_with_error!(&env, Error::BadAmount);
        }
        let remaining = due - amount;
        let left_pot = restore(&env, &mut ms, i, amount, due);
        fund.0 = add(&env, fund.0, amount - left_pot);
        if remaining == 0 {
            fund.1.remove(k);
            let mut m = ms.get_unchecked(i);
            m.5 = false;
            ms.set(i, m);
        } else {
            fund.1.set(k, (i, remaining));
        }
        store::put(&env, &Key::Members, &ms);
        store::put(&env, &Key::Fund, &fund);
        store::token_in(&env, &debtor, amount);
        Reimbursed {
            debtor,
            amount,
            remaining,
        }
        .publish(&env);
    }
}
