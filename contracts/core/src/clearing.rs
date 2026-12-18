//! Escrow, debts, rounds, proposals, settlement.
use soroban_sdk::{contractevent, contractimpl, panic_with_error, Address, BytesN, Env, Vec};

use crate::{
    credit, guarantee, store, Config, Core, CoreArgs, CoreClient, Debt, Error, Key, Line, Member,
    Round, Settlement, MAX_DEBTS, MAX_LINES, MAX_MEMBERS, MIN_EXPIRY,
};

const SLOTS: usize = MAX_MEMBERS as usize;

#[contractevent]
pub struct Deposited {
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Withdrawn {
    #[topic]
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
pub struct DebtRegistered {
    #[topic]
    pub id: u64,
    pub debtor: Address,
    pub creditor: Address,
    pub amount: i128,
}

#[contractevent]
pub struct DebtCancelled {
    #[topic]
    pub id: u64,
}

#[contractevent]
pub struct DebtExpired {
    #[topic]
    pub id: u64,
}

#[contractevent]
pub struct RoundClosed {
    #[topic]
    pub number: u32,
    pub window_end: u64,
}

#[contractevent]
pub struct Proposed {
    #[topic]
    pub number: u32,
    pub solver: Address,
    pub mask: u64,
    pub score: i128,
}

/// Proof of payment. The settled debts are read in `last_settlement`.
#[contractevent]
pub struct Settled {
    #[topic]
    pub number: u32,
    pub mask: u64,
    pub score: i128,
}

#[derive(Clone, Copy, Default)]
struct Item {
    debtor: usize,
    creditor: usize,
    amount: i128,
    age: u32,
}

/// Line snapshotted at closing: (borrower, creditor, reserve).
#[derive(Clone, Copy, Default)]
struct Cover {
    borrower: usize,
    creditor: usize,
    reserve: i128,
}

/// The round copied into memory: checking a mask no longer calls the host.
struct Book {
    n: u32,
    items: [Item; MAX_DEBTS as usize],
    lines: usize,
    covers: [Cover; MAX_LINES as usize],
    balances: [i128; SLOTS],
}

impl Book {
    fn load(r: &Round, debts: &Vec<Debt>, lines: &Vec<Line>) -> Book {
        let mut book = Book {
            n: r.debts.len(),
            items: [Item::default(); MAX_DEBTS as usize],
            lines: 0,
            covers: [Cover::default(); MAX_LINES as usize],
            balances: [0; SLOTS],
        };
        for d in debts.iter() {
            if let Ok(i) = r.debts.binary_search(d.id) {
                book.items[i as usize] = Item {
                    debtor: d.debtor as usize,
                    creditor: d.creditor as usize,
                    amount: d.amount,
                    age: d.age,
                };
            }
        }
        for (i, b) in r.balances.iter().enumerate() {
            book.balances[i] = b;
        }
        for (id, reserve) in r.reserves.iter() {
            // A line that disappeared can only belong to a borrower who pays nothing here.
            if let Some(l) = lines.iter().find(|l| l.id == id) {
                book.covers[book.lines] = Cover {
                    borrower: l.borrower as usize,
                    creditor: l.creditor as usize,
                    reserve,
                };
                book.lines += 1;
            }
        }
        book
    }

    fn full_mask(&self) -> u64 {
        if self.n >= 64 {
            u64::MAX
        } else {
            (1u64 << self.n) - 1
        }
    }

    fn selected(&self, mask: u64) -> impl Iterator<Item = &Item> {
        self.items[..self.n as usize]
            .iter()
            .enumerate()
            .filter(move |(i, _)| mask & (1u64 << i) != 0)
            .map(|(_, d)| d)
    }

    /// Received minus paid, by slot.
    fn net(&self, mask: u64) -> [i128; SLOTS] {
        let mut net = [0i128; SLOTS];
        for d in self.selected(mask) {
            net[d.debtor] -= d.amount;
            net[d.creditor] += d.amount;
        }
        net
    }

    fn solvent(&self, mask: u64) -> bool {
        let net = self.net(mask);
        let mut credit = [0i128; SLOTS];
        for c in &self.covers[..self.lines] {
            let paid: i128 = self
                .selected(mask)
                .filter(|d| d.debtor == c.borrower && d.creditor == c.creditor)
                .map(|d| d.amount)
                .sum();
            credit[c.borrower] = credit[c.borrower].saturating_add(paid.min(c.reserve));
        }
        (0..SLOTS).all(|s| {
            net[s] >= 0
                || self.balances[s]
                    .saturating_add(net[s])
                    .saturating_add(credit[s])
                    >= 0
        })
    }

    fn score(&self, env: &Env, cfg: &Config, mask: u64) -> i128 {
        let mut score = 0i128;
        for d in self.selected(mask) {
            let weight = cfg.score_base as i128 + d.age.min(cfg.age_cap) as i128;
            score = match d
                .amount
                .checked_mul(weight)
                .and_then(|x| score.checked_add(x))
            {
                Some(x) => x,
                None => panic_with_error!(env, Error::Overflow),
            };
        }
        score
    }
}

/// Total order: score, then number of debts, then the oldest debt that differs.
fn better(score_a: i128, a: u64, score_b: i128, b: u64) -> bool {
    if score_a != score_b {
        return score_a > score_b;
    }
    if a.count_ones() != b.count_ones() {
        return a.count_ones() > b.count_ones();
    }
    let d = a ^ b;
    a & d.isolate_lowest_one() != 0
}

/// (end time, number) of the last round opened then finished.
fn last_round(env: &Env) -> Option<(u64, u32)> {
    store::get(env, &Key::LastEnd)
}

/// Settles the debts of the mask, ages the other retained debts and closes the round.
fn settle(env: &Env, r: &Round, book: &Book, debts: Vec<Debt>, mut lines: Vec<Line>) {
    let cfg = store::config(env);
    let now = env.ledger().timestamp();
    let mask = r.best_mask;

    let mut kept = Vec::new(env);
    let mut paid = Vec::new(env);
    let mut ms = store::members(env);
    let claimed = guarantee::claimed(env);
    let delay = MIN_EXPIRY.max(cfg.grace.saturating_mul(2));
    for mut d in debts.iter() {
        match r.debts.binary_search(d.id) {
            Ok(i) if mask & (1u64 << i) != 0 => {
                let mut m: Member = ms.get_unchecked(d.debtor);
                if now > d.due.saturating_add(cfg.grace) {
                    m.7 = m.7.saturating_add(d.amount);
                } else {
                    m.6 = m.6.saturating_add(d.amount);
                }
                ms.set(d.debtor, m);
                paid.push_back(d);
            }
            Ok(_) => {
                if now > d.due {
                    d.age = d.age.saturating_add(1);
                    // The number of rounds is not enough: anyone can chain them.
                    if d.manual
                        && !d.ceded
                        && d.age >= cfg.ttl_rounds
                        && now > d.due.saturating_add(delay)
                        && !claimed.contains(d.id)
                    {
                        DebtExpired { id: d.id }.publish(env);
                        continue;
                    }
                }
                kept.push_back(d);
            }
            Err(_) => kept.push_back(d),
        }
    }

    if mask != 0 {
        let net = book.net(mask);
        let mut balances = [0i128; SLOTS];
        for (i, m) in ms.iter().enumerate() {
            balances[i] = m.1 + net[i];
        }
        let had_lines = !lines.is_empty();
        credit::settle_lines(env, &mut lines, &r.reserves, &paid, &net, &mut balances);
        for i in 0..ms.len() {
            let mut m = ms.get_unchecked(i);
            m.1 = balances[i as usize];
            ms.set(i, m);
        }
        store::put(env, &Key::Members, &ms);
        if had_lines {
            store::put(env, &Key::Lines, &lines);
        }
        store::put(
            env,
            &Key::Last,
            &Settlement {
                number: r.number,
                mask,
                score: r.best_score,
                solver: r.solver.clone(),
                balances_before: r.balances.clone(),
                reserves: r.reserves.clone(),
                debts: paid,
            },
        );
        Settled {
            number: r.number,
            mask,
            score: r.best_score,
        }
        .publish(env);
    }

    store::put(env, &Key::Debts, &kept);
    store::put(env, &Key::LastEnd, &(now, r.number));
}

#[contractimpl]
impl Core {
    /// Member. Allowed during a round.
    pub fn deposit(env: Env, member: Address, amount: i128) {
        member.require_auth();
        let mut ms = store::members(&env);
        let i = store::known_slot(&env, &ms, &member);
        if amount <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        store::token_in(&env, &member, amount);
        let mut m = ms.get_unchecked(i);
        m.1 = match m.1.checked_add(amount) {
            Some(x) => x,
            None => panic_with_error!(&env, Error::Overflow),
        };
        ms.set(i, m);
        store::put(&env, &Key::Members, &ms);
        Deposited { member, amount }.publish(&env);
    }

    /// Member, outside a round where they are a debtor and without drawn credit.
    pub fn withdraw(env: Env, member: Address, amount: i128) {
        member.require_auth();
        let mut ms = store::members(&env);
        let i = store::known_slot(&env, &ms, &member);
        if amount <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        if store::is_frozen_debtor(&env, i) {
            panic_with_error!(&env, Error::Frozen);
        }
        if credit::owes(&env, i) {
            panic_with_error!(&env, Error::CreditOwed);
        }
        let mut m = ms.get_unchecked(i);
        if m.1 < amount {
            panic_with_error!(&env, Error::Insufficient);
        }
        m.1 -= amount;
        ms.set(i, m);
        store::put(&env, &Key::Members, &ms);
        store::token_out(&env, &member, amount);
        Withdrawn { member, amount }.publish(&env);
    }

    /// Debtor. Debt typed in by hand: can be netted and is due as soon as signed.
    pub fn register_debt(
        env: Env,
        debtor: Address,
        creditor: Address,
        amount: i128,
        reference: BytesN<32>,
    ) -> u64 {
        debtor.require_auth();
        let now = env.ledger().timestamp();
        let id = store::push_debt(&env, &debtor, &creditor, amount, now, now, true, reference);
        DebtRegistered {
            id,
            debtor,
            creditor,
            amount,
        }
        .publish(&env);
        id
    }

    /// Creditor.
    pub fn cancel_debt(env: Env, id: u64) {
        let mut ds = store::debts(&env);
        let i = match (0..ds.len()).find(|&i| ds.get_unchecked(i).id == id) {
            Some(i) => i,
            None => panic_with_error!(&env, Error::BadState),
        };
        let creditor = ds.get_unchecked(i).creditor;
        store::members(&env)
            .get_unchecked(creditor)
            .0
            .require_auth();
        if store::round(&env).is_some_and(|r| r.debts.contains(id)) {
            panic_with_error!(&env, Error::Frozen);
        }
        ds.remove(i);
        store::put(&env, &Key::Debts, &ds);
        DebtCancelled { id }.publish(&env);
    }

    /// Active member or manager.
    pub fn close_round(env: Env, caller: Address) -> u32 {
        caller.require_auth();
        let ms = store::members(&env);
        if caller != store::admin(&env) {
            store::active_slot(&env, &ms, &caller);
        }
        if store::round(&env).is_some() {
            panic_with_error!(&env, Error::BadState);
        }
        let cfg = store::config(&env);
        let now = env.ledger().timestamp();
        let last = last_round(&env);
        if last.is_some_and(|(end, _)| now < end.saturating_add(cfg.min_gap)) {
            panic_with_error!(&env, Error::TooEarly);
        }

        let debts = store::debts(&env);
        let mut retained = Vec::new(&env);
        for d in debts.iter() {
            if d.eligible_from <= now {
                retained.push_back(d.id);
            }
        }
        if retained.is_empty() {
            panic_with_error!(&env, Error::BadState);
        }
        let mut balances = Vec::new(&env);
        for m in ms.iter() {
            balances.push_back(m.1);
        }
        let lines = store::lines(&env);
        let number = last.map_or(0, |(_, n)| n) + 1;
        let mut r = Round {
            number,
            window_end: now.saturating_add(cfg.window),
            debts: retained,
            balances,
            reserves: credit::snapshot(&env, &lines),
            best_mask: 0,
            best_score: 0,
            solver: None,
        };
        let book = Book::load(&r, &debts, &lines);
        let all = book.full_mask();
        let immediate = book.solvent(all);
        if immediate {
            r.window_end = now;
        }
        RoundClosed {
            number,
            window_end: r.window_end,
        }
        .publish(&env);
        if immediate {
            r.best_mask = all;
            r.best_score = book.score(&env, &cfg, all);
            settle(&env, &r, &book, debts, lines);
        } else {
            store::put(&env, &Key::Round, &r);
        }
        number
    }

    /// Solver.
    pub fn propose(env: Env, solver: Address, round: u32, mask: u64) {
        solver.require_auth();
        let mut r = match store::round(&env) {
            Some(r) if r.number == round => r,
            _ => panic_with_error!(&env, Error::StaleRound),
        };
        if env.ledger().timestamp() > r.window_end {
            panic_with_error!(&env, Error::TooLate);
        }
        let book = Book::load(&r, &store::debts(&env), &store::lines(&env));
        if mask == 0 || mask & !book.full_mask() != 0 {
            panic_with_error!(&env, Error::Mismatch);
        }
        if !book.solvent(mask) {
            panic_with_error!(&env, Error::Insolvent);
        }
        let score = book.score(&env, &store::config(&env), mask);
        if !better(score, mask, r.best_score, r.best_mask) {
            panic_with_error!(&env, Error::NotBetter);
        }
        r.best_mask = mask;
        r.best_score = score;
        r.solver = Some(solver.clone());
        store::put(&env, &Key::Round, &r);
        Proposed {
            number: round,
            solver,
            mask,
            score,
        }
        .publish(&env);
    }

    /// Open to anyone after the window.
    pub fn finalize(env: Env, round: u32) {
        let r = match store::round(&env) {
            Some(r) if r.number == round => r,
            _ => panic_with_error!(&env, Error::StaleRound),
        };
        if env.ledger().timestamp() <= r.window_end {
            panic_with_error!(&env, Error::TooEarly);
        }
        let debts = store::debts(&env);
        let lines = store::lines(&env);
        let book = Book::load(&r, &debts, &lines);
        env.storage().persistent().remove(&Key::Round);
        settle(&env, &r, &book, debts, lines);
    }

    /// Read.
    pub fn debts(env: Env) -> Vec<Debt> {
        store::debts(&env)
    }

    /// Read.
    pub fn round(env: Env) -> Option<Round> {
        store::round(&env)
    }

    /// Read.
    pub fn last_settlement(env: Env) -> Option<Settlement> {
        store::get(&env, &Key::Last)
    }
}
