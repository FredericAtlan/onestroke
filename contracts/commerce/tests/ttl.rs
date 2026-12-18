//! Lifetime of the commerce contract: same target as the core.
mod common;

use common::*;
use settlement_commerce::Key;
use soroban_sdk::testutils::storage::{Instance, Persistent};

const TARGET: u32 = 2_073_600;

#[test]
fn the_constructor_and_the_writes_extend() {
    let s = setup();
    let instance = || {
        s.env
            .as_contract(&s.commerce, || s.env.storage().instance().get_ttl())
    };
    // The constructor takes a step of about 30 days from the starting duration.
    assert_eq!(instance(), 4_095 + 518_400);
    let id = s.ordered(&s.bonded());
    for key in [Key::Order(id), Key::Vault(id)] {
        let ttl = s
            .env
            .as_contract(&s.commerce, || s.env.storage().persistent().get_ttl(&key));
        assert_eq!(ttl, TARGET);
    }
    s.c().declare_delivery(&id, &s.proof());
    s.c().reject(&id);
    assert_eq!(instance(), TARGET);
}
