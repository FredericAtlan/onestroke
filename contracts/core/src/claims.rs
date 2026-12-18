//! Sale of a debt to a financer, without recourse.
//!
//! The price is paid from the buyer's wallet (like pledges and bonds:
//! only withdrawal and repayment of a credit reduce an internal balance) and credited
//! to the seller's internal balance, without depending on their trustline.
use soroban_sdk::{contractevent, contractimpl, panic_with_error, Address, Env, Vec};

use crate::{store, Core, CoreArgs, CoreClient, Debt, Error, Key};

#[contractevent]
pub struct ClaimOffered {
    #[topic]
    pub id: u64,
    /// Zero: the offer is withdrawn.
    pub price: i128,
}

/// Informs the debtor of their new creditor.
#[contractevent]
pub struct ClaimSold {
    #[topic]
    pub id: u64,
    #[topic]
    pub debtor: Address,
    pub seller: Address,
    pub buyer: Address,
    pub price: i128,
}

pub(crate) fn find_debt(env: &Env, debts: &Vec<Debt>, id: u64) -> (u32, Debt) {
    for i in 0..debts.len() {
        let d = debts.get_unchecked(i);
        if d.id == id {
            return (i, d);
        }
    }
    panic_with_error!(env, Error::BadState)
}

/// Refuses a debt retained in the open round: changing its creditor or
/// removing it would falsify the proposal already checked, and `finalize` would fail for ever.
pub(crate) fn refuse_if_retained(env: &Env, id: u64) {
    if store::round(env).is_some_and(|r| r.debts.contains(id)) {
        panic_with_error!(env, Error::Frozen);
    }
}

#[contractimpl]
impl Core {
    /// Creditor. A zero price withdraws the offer.
    pub fn offer_claim(env: Env, id: u64, price: i128) {
        let mut ds = store::debts(&env);
        let (i, mut d) = find_debt(&env, &ds, id);
        store::members(&env)
            .get_unchecked(d.creditor)
            .0
            .require_auth();
        if price < 0 || price > store::config(&env).max_amount {
            panic_with_error!(&env, Error::BadAmount);
        }
        d.asking_price = price;
        ds.set(i, d);
        store::put(&env, &Key::Debts, &ds);
        ClaimOffered { id, price }.publish(&env);
    }

    /// Financer member: pays the price, becomes the creditor.
    pub fn buy_claim(env: Env, id: u64, buyer: Address, price: i128) {
        buyer.require_auth();
        let mut ds = store::debts(&env);
        let (i, mut d) = find_debt(&env, &ds, id);
        let mut ms = store::members(&env);
        let b = store::active_slot(&env, &ms, &buyer);
        if b == d.creditor || b == d.debtor {
            panic_with_error!(&env, Error::NotAllowed);
        }
        if d.asking_price == 0 {
            panic_with_error!(&env, Error::BadState);
        }
        if price != d.asking_price {
            panic_with_error!(&env, Error::Mismatch);
        }
        refuse_if_retained(&env, id);

        let mut seller = ms.get_unchecked(d.creditor);
        seller.1 = match seller.1.checked_add(price) {
            Some(x) => x,
            None => panic_with_error!(&env, Error::Overflow),
        };
        let seller_address = seller.0.clone();
        let debtor = ms.get_unchecked(d.debtor).0;
        ms.set(d.creditor, seller);

        d.creditor = b;
        d.ceded = true;
        d.asking_price = 0;
        ds.set(i, d);
        store::put(&env, &Key::Members, &ms);
        store::put(&env, &Key::Debts, &ds);
        store::token_in(&env, &buyer, price);
        ClaimSold {
            id,
            debtor,
            seller: seller_address,
            buyer,
            price,
        }
        .publish(&env);
    }
}
