//! Members, agreement, payment record.
use soroban_sdk::{contractevent, contractimpl, panic_with_error, Address, BytesN, Env};

use crate::{
    credit, store, Core, CoreArgs, CoreClient, Error, Key, Member, ACTIVE, FREE, INVITED, REMOVED,
};

#[contractevent]
pub struct MemberInvited {
    #[topic]
    pub member: Address,
}

#[contractevent]
pub struct MemberJoined {
    #[topic]
    pub member: Address,
}

/// Invitation cancelled or member removed.
#[contractevent]
pub struct MemberRemoved {
    #[topic]
    pub member: Address,
}

/// The slot is freed.
#[contractevent]
pub struct MemberPruned {
    #[topic]
    pub member: Address,
}

/// Payment record counters: on time, late, unpaid, lost disputes.
type Passport = (i128, i128, i128, i128);

/// New slot; an already purged account gets its record back.
fn blank(env: &Env, who: Address) -> Member {
    let p: Passport = store::get(env, &Key::Passport(who.clone())).unwrap_or((0, 0, 0, 0));
    Member(who, 0, INVITED, 0, 0, false, p.0, p.1, p.2, p.3)
}

#[contractimpl]
impl Core {
    /// Manager.
    pub fn invite(env: Env, member: Address) {
        store::admin(&env).require_auth();
        let mut ms = store::members(&env);
        if store::slot_of(&ms, &member).is_some() {
            panic_with_error!(&env, Error::AlreadySet);
        }
        match (0..ms.len()).find(|&i| ms.get_unchecked(i).2 == FREE) {
            Some(i) => ms.set(i, blank(&env, member.clone())),
            None => {
                if ms.len() >= store::config(&env).max_members {
                    panic_with_error!(&env, Error::Full);
                }
                ms.push_back(blank(&env, member.clone()));
            }
        }
        store::put(&env, &Key::Members, &ms);
        MemberInvited { member }.publish(&env);
    }

    /// Invited member; the hash must be the one of the configuration.
    pub fn join(env: Env, member: Address, convention: BytesN<32>) {
        member.require_auth();
        if convention != store::config(&env).convention {
            panic_with_error!(&env, Error::Mismatch);
        }
        let mut ms = store::members(&env);
        let i = match store::slot_of(&ms, &member) {
            Some(i) => i,
            None => panic_with_error!(&env, Error::NotMember),
        };
        let mut m = ms.get_unchecked(i);
        if m.2 != INVITED {
            panic_with_error!(&env, Error::BadState);
        }
        m.2 = ACTIVE;
        ms.set(i, m);
        store::put(&env, &Key::Members, &ms);
        MemberJoined { member }.publish(&env);
    }

    /// Manager. An invitation not accepted frees its slot at once.
    pub fn remove_member(env: Env, member: Address) {
        store::admin(&env).require_auth();
        let mut ms = store::members(&env);
        let i = match store::slot_of(&ms, &member) {
            Some(i) => i,
            None => panic_with_error!(&env, Error::NotMember),
        };
        let mut m = ms.get_unchecked(i);
        m.2 = match m.2 {
            INVITED => FREE,
            ACTIVE => REMOVED,
            _ => panic_with_error!(&env, Error::BadState),
        };
        ms.set(i, m);
        store::put(&env, &Key::Members, &ms);
        MemberRemoved { member }.publish(&env);
    }

    /// Open to anyone: frees the slot of a removed, empty account. Undrawn credit reserves
    /// that designate it as borrower or creditor go back to their lender.
    pub fn prune(env: Env, member: Address) {
        let mut ms = store::members(&env);
        let i = match store::slot_of(&ms, &member) {
            Some(i) => i,
            None => panic_with_error!(&env, Error::NotMember),
        };
        let m = ms.get_unchecked(i);
        let in_debt = store::debts(&env)
            .iter()
            .any(|d| d.debtor == i || d.creditor == i);
        if m.2 != REMOVED || m.3 != 0 || in_debt {
            panic_with_error!(&env, Error::BadState);
        }
        let mut lines = store::lines(&env);
        if credit::release_undrawn(&env, &mut lines, &mut ms, |l| {
            l.borrower == i || l.creditor == i
        }) {
            store::put(&env, &Key::Lines, &lines);
        }
        let mut m = ms.get_unchecked(i);
        let in_line = lines.iter().any(|l| {
            (l.lender == i || l.borrower == i || l.creditor == i) && (l.reserve > 0 || l.drawn > 0)
        });
        if m.1 != 0 || m.4 != 0 || m.5 || in_line {
            panic_with_error!(&env, Error::BadState);
        }
        let passport: Passport = (m.6, m.7, m.8, m.9);
        if passport != (0, 0, 0, 0) {
            store::put(&env, &Key::Passport(member.clone()), &passport);
        }
        m.2 = FREE;
        ms.set(i, m);
        store::put(&env, &Key::Members, &ms);
        MemberPruned { member }.publish(&env);
    }

    /// Read: member entry and payment record.
    pub fn member(env: Env, member: Address) -> Member {
        let ms = store::members(&env);
        match store::slot_of(&ms, &member) {
            Some(i) => ms.get_unchecked(i),
            None => panic_with_error!(&env, Error::NotMember),
        }
    }
}
