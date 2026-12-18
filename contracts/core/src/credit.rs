//! Funded credit lines, towards a designated creditor.
use soroban_sdk::{contractevent, contractimpl, panic_with_error, Address, Env, Vec};

use crate::{store, Core, CoreArgs, CoreClient, Debt, Error, Key, Line, Member, MAX_MEMBERS};

const MAX_PER_BORROWER: usize = 4;
const MAX_PER_LENDER: usize = 4;

#[contractevent]
pub struct LineOffered {
    #[topic]
    pub id: u64,
    pub lender: Address,
    pub borrower: Address,
    pub creditor: Address,
    pub amount: i128,
}

#[contractevent]
pub struct LineAccepted {
    #[topic]
    pub id: u64,
}

#[contractevent]
pub struct LineClosed {
    #[topic]
    pub id: u64,
    pub returned: i128,
}

#[contractevent]
pub struct LineRepaid {
    #[topic]
    pub id: u64,
    pub amount: i128,
}

/// Reserves usable by the round being opened: (number, reserve).
pub(crate) fn snapshot(env: &Env, lines: &Vec<Line>) -> Vec<(u64, i128)> {
    let ms = store::members(env);
    let mut out = Vec::new(env);
    for l in lines.iter() {
        // A suspended borrower draws nothing more.
        if l.accepted && l.reserve > 0 && !ms.get_unchecked(l.borrower).5 {
            out.push_back((l.id, l.reserve));
        }
    }
    out
}

/// True if this member still owes a drawn credit.
pub(crate) fn owes(env: &Env, slot: u32) -> bool {
    store::lines(env)
        .iter()
        .any(|l| l.borrower == slot && l.drawn > 0)
}

/// Applies a settlement to the lines. `balances` already holds current balance + `net`;
/// shortfalls are first drawn from the reserves (from the oldest line to the
/// most recent), then surpluses repay the lenders.
pub(crate) fn settle_lines(
    env: &Env,
    lines: &mut Vec<Line>,
    reserves: &Vec<(u64, i128)>,
    paid: &Vec<Debt>,
    net: &[i128; MAX_MEMBERS as usize],
    balances: &mut [i128; MAX_MEMBERS as usize],
) {
    for i in 0..lines.len() {
        let mut l = lines.get_unchecked(i);
        let b = l.borrower as usize;
        if balances[b] >= 0 {
            continue;
        }
        let photo = match reserves.iter().find(|(id, _)| *id == l.id) {
            Some((_, reserve)) => reserve,
            None => continue,
        };
        let to_creditor: i128 = paid
            .iter()
            .filter(|d| d.debtor == l.borrower && d.creditor == l.creditor)
            .map(|d| d.amount)
            .sum();
        let take = photo.min(l.reserve).min(to_creditor).min(-balances[b]);
        l.reserve -= take;
        l.drawn += take;
        balances[b] += take;
        lines.set(i, l);
    }
    if balances.iter().any(|&x| x < 0) {
        panic_with_error!(env, Error::Insolvent);
    }

    let mut surplus = *net;
    for i in 0..lines.len() {
        let mut l = lines.get_unchecked(i);
        let b = l.borrower as usize;
        let amount = surplus[b].min(l.drawn);
        if amount <= 0 {
            continue;
        }
        surplus[b] -= amount;
        balances[b] -= amount;
        balances[l.lender as usize] += amount;
        l.drawn -= amount;
        LineRepaid { id: l.id, amount }.publish(env);
        lines.set(i, l);
    }

    let mut i = 0;
    while i < lines.len() {
        let l = lines.get_unchecked(i);
        if l.reserve == 0 && l.drawn == 0 {
            lines.remove(i);
        } else {
            i += 1;
        }
    }
}

/// Returns the reserve of a line to its lender's internal balance.
fn refund(env: &Env, ms: &mut Vec<Member>, l: &Line) {
    let mut lender = ms.get_unchecked(l.lender);
    lender.1 = match lender.1.checked_add(l.reserve) {
        Some(x) => x,
        None => panic_with_error!(env, Error::Overflow),
    };
    ms.set(l.lender, lender);
    LineClosed {
        id: l.id,
        returned: l.reserve,
    }
    .publish(env);
}

/// Closes the never-drawn lines designated by `free`. True if a line was closed;
/// the caller then saves the lines and the members.
pub(crate) fn release_undrawn(
    env: &Env,
    lines: &mut Vec<Line>,
    ms: &mut Vec<Member>,
    free: impl Fn(&Line) -> bool,
) -> bool {
    let mut released = false;
    let mut i = 0;
    while i < lines.len() {
        let l = lines.get_unchecked(i);
        if l.drawn == 0 && free(&l) {
            refund(env, ms, &l);
            lines.remove(i);
            released = true;
        } else {
            i += 1;
        }
    }
    released
}

fn find(env: &Env, lines: &Vec<Line>, id: u64) -> (u32, Line) {
    for i in 0..lines.len() {
        let l = lines.get_unchecked(i);
        if l.id == id {
            return (i, l);
        }
    }
    panic_with_error!(env, Error::BadLine)
}

/// Puts the line back, or removes it if it is paid off.
fn save(env: &Env, lines: &mut Vec<Line>, i: u32, l: Line) {
    if l.reserve == 0 && l.drawn == 0 {
        lines.remove(i);
    } else {
        lines.set(i, l);
    }
    store::put(env, &Key::Lines, lines);
}

#[contractimpl]
impl Core {
    /// Lender: transfer to the reserve. In a full circle, the offer evicts the oldest
    /// line not accepted, returned to its lender.
    pub fn offer_line(
        env: Env,
        lender: Address,
        borrower: Address,
        creditor: Address,
        amount: i128,
    ) -> u64 {
        lender.require_auth();
        let cfg = store::config(&env);
        let mut ms = store::members(&env);
        let le = store::active_slot(&env, &ms, &lender);
        let bo = store::active_slot(&env, &ms, &borrower);
        let cr = store::active_slot(&env, &ms, &creditor);
        if le == bo || bo == cr {
            panic_with_error!(&env, Error::NotAllowed);
        }
        if ms.get_unchecked(bo).5 {
            panic_with_error!(&env, Error::Suspended);
        }
        if amount < cfg.min_amount || amount > cfg.max_amount {
            panic_with_error!(&env, Error::BadAmount);
        }
        let mut lines = store::lines(&env);
        if lines.iter().any(|l| l.borrower == bo && l.creditor == cr) {
            panic_with_error!(&env, Error::AlreadySet);
        }
        if lines.iter().filter(|l| l.borrower == bo).count() >= MAX_PER_BORROWER
            || lines.iter().filter(|l| l.lender == le).count() >= MAX_PER_LENDER
        {
            panic_with_error!(&env, Error::Quota);
        }
        if lines.len() >= cfg.max_lines {
            let oldest = (0..lines.len()).find(|&i| !lines.get_unchecked(i).accepted);
            let Some(i) = oldest else {
                panic_with_error!(&env, Error::Full);
            };
            refund(&env, &mut ms, &lines.get_unchecked(i));
            lines.remove(i);
            store::put(&env, &Key::Members, &ms);
        }
        store::token_in(&env, &lender, amount);
        let id = store::next_id(&env);
        lines.push_back(Line {
            id,
            lender: le,
            borrower: bo,
            creditor: cr,
            reserve: amount,
            drawn: 0,
            accepted: false,
        });
        store::put(&env, &Key::Lines, &lines);
        LineOffered {
            id,
            lender,
            borrower,
            creditor,
            amount,
        }
        .publish(&env);
        id
    }

    /// Borrower.
    pub fn accept_line(env: Env, id: u64) {
        let mut lines = store::lines(&env);
        let (i, mut l) = find(&env, &lines, id);
        let ms = store::members(&env);
        let borrower = ms.get_unchecked(l.borrower);
        borrower.0.require_auth();
        store::active_slot(&env, &ms, &borrower.0);
        if borrower.5 {
            panic_with_error!(&env, Error::Suspended);
        }
        if l.accepted {
            panic_with_error!(&env, Error::BadState);
        }
        l.accepted = true;
        lines.set(i, l);
        store::put(&env, &Key::Lines, &lines);
        LineAccepted { id }.publish(&env);
    }

    /// Borrower: declines a line not yet accepted; the reserve goes back to the lender.
    pub fn decline_line(env: Env, id: u64) {
        let mut lines = store::lines(&env);
        let (i, l) = find(&env, &lines, id);
        let mut ms = store::members(&env);
        ms.get_unchecked(l.borrower).0.require_auth();
        if l.accepted {
            panic_with_error!(&env, Error::BadState);
        }
        refund(&env, &mut ms, &l);
        lines.remove(i);
        store::put(&env, &Key::Members, &ms);
        store::put(&env, &Key::Lines, &lines);
    }

    /// Lender: returns the unused reserve.
    pub fn close_line(env: Env, id: u64) {
        let mut lines = store::lines(&env);
        let (i, mut l) = find(&env, &lines, id);
        let mut ms = store::members(&env);
        let mut lender = ms.get_unchecked(l.lender);
        lender.0.require_auth();
        if l.accepted && store::is_frozen_debtor(&env, l.borrower) {
            panic_with_error!(&env, Error::Frozen);
        }
        let returned = l.reserve;
        if returned == 0 {
            panic_with_error!(&env, Error::BadState);
        }
        lender.1 = match lender.1.checked_add(returned) {
            Some(x) => x,
            None => panic_with_error!(&env, Error::Overflow),
        };
        ms.set(l.lender, lender);
        store::put(&env, &Key::Members, &ms);
        l.reserve = 0;
        save(&env, &mut lines, i, l);
        LineClosed { id, returned }.publish(&env);
    }

    /// Borrower.
    pub fn repay(env: Env, id: u64, amount: i128) {
        let mut lines = store::lines(&env);
        let (i, mut l) = find(&env, &lines, id);
        let mut ms = store::members(&env);
        let mut borrower = ms.get_unchecked(l.borrower);
        borrower.0.require_auth();
        if amount <= 0 || amount > l.drawn {
            panic_with_error!(&env, Error::BadAmount);
        }
        if store::is_frozen_debtor(&env, l.borrower) {
            panic_with_error!(&env, Error::Frozen);
        }
        if borrower.1 < amount {
            panic_with_error!(&env, Error::Insufficient);
        }
        borrower.1 -= amount;
        ms.set(l.borrower, borrower);
        let mut lender = ms.get_unchecked(l.lender);
        lender.1 = match lender.1.checked_add(amount) {
            Some(x) => x,
            None => panic_with_error!(&env, Error::Overflow),
        };
        ms.set(l.lender, lender);
        store::put(&env, &Key::Members, &ms);
        l.drawn -= amount;
        save(&env, &mut lines, i, l);
        LineRepaid { id, amount }.publish(&env);
    }
}
