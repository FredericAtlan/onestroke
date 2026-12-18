//! Non-regression of the audit of the building-work commerce contract: each test passes when the flaw
//! is closed.
mod common;
use common::*;
use settlement_commerce::{Error, Share, State, Terms};
use settlement_core::CoreClient;
use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    Address, IntoVal, Val, Vec,
};

/// Reservations (900 out of 1,000), defect on the retention, then reservations lifted shortly before
/// the resolution: the defect falls due during the contest delay.
fn defect_due_during_lifting(s: &S, id: u64) {
    s.c().validate(&id, &900);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    s.c().flag_defect(&id);
    let end = s.order(id).defect_until;
    s.at(end - 10);
    s.c().validate(&id, &1_000);
    s.at(end + 1);
    s.c().execute(&id); // returns 45 to the owner
    let o = s.order(id);
    assert_eq!(o.state, State::Validated);
    assert_eq!((o.paid, o.forfeited, o.held), (900, 45, 0));
}

#[test]
fn an_overdue_defect_on_an_open_order_still_lets_the_rest_be_paid() {
    let s = setup();
    let t = Terms {
        bond: 100,
        ..s.retained()
    };
    let id = s.declared(&t);
    defect_due_during_lifting(&s, id);
    s.wait(CONTEST);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Accepted);
    s.wait(WARRANTY + 1);
    s.c().execute(&id);
    s.gains(1_055, 45); // 955 and the bond; 45 returned
    s.conserved(0);
    assert_eq!(s.engagements(&s.seller), 0);
    assert_eq!(s.engagements(&s.buyer), 0);
}

#[test]
fn an_overdue_defect_on_an_open_order_still_lets_both_agree() {
    let s = setup();
    let t = Terms {
        bond: 100,
        ..s.retained()
    };
    let id = s.declared(&t);
    defect_due_during_lifting(&s, id);
    // The reservations have already returned 90 of bond: 10 remain.
    s.c().settle(&id, &100, &100, &10);
    s.gains(1_055, 45);
    s.conserved(0);
    assert_eq!(s.engagements(&s.seller), 0);
}

#[test]
fn a_lost_retention_does_not_touch_the_other_stages_of_the_plan() {
    let s = setup();
    let ids = s.plan(&[s.retained(), s.retained()]);
    let (first, second) = (ids.get_unchecked(0), ids.get_unchecked(1));
    s.c().declare_delivery(&second, &s.proof());
    s.c().declare_delivery(&first, &s.proof());
    defect_due_during_lifting(&s, first);
    s.wait(CONTEST);
    s.c().execute(&first);
    s.wait(WARRANTY + 1);
    s.c().execute(&first);
    s.gains(955, 45);
    s.conserved(1_000);
    s.c().accept(&second);
    s.wait(WARRANTY + 1);
    s.c().execute(&second);
    s.gains(1_955, 45);
    s.conserved(0);
}

#[test]
fn a_wholly_lost_retention_does_not_count_as_paid() {
    let s = setup();
    let t = Terms {
        retention_bps: 10_000,
        contest_delay: 0,
        ..s.retained()
    };
    let id = s.declared(&t);
    s.c().validate(&id, &900);
    s.c().flag_defect(&id);
    s.wait(BLOCK + 1);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Cancelled);
    s.gains(0, 1_000);
}

#[test]
fn the_advance_always_leaves_something_to_approve_after_the_penalty() {
    let s = setup();
    let t = Terms {
        advance: 500,
        bond: 100,
        ..s.late()
    };
    err(s.c().try_propose_order(&t), Error::BadTerms);
    let stages = Vec::from_array(&s.env, [t.clone()]);
    err(s.c().try_sign_plan(&stages), Error::BadTerms);

    let t = Terms { advance: 499, ..t };
    let id = s.ordered(&t);
    s.at(DEADLINE + 600);
    s.c().declare_delivery(&id, &s.proof());
    assert_eq!(s.order(id).penalty, 500);
    s.c().validate(&id, &500);
    s.wait(CONTEST + 1);
    s.c().execute(&id);
    assert_eq!(s.state(id), State::Accepted);
    s.gains(600, 500);
}

#[test]
fn changing_the_foreman_also_requires_the_beneficiaries_signature() {
    let s = setup();
    let mut t = s.retained();
    t.shares = Vec::from_array(
        &s.env,
        [Share {
            to: s.carrier.clone(),
            bps: 4_000,
        }],
    );
    let id = s.declared(&t);
    s.c().accept(&id);
    let puppet = Address::generate(&s.env);

    let args: Vec<Val> = (id, puppet.clone()).into_val(&s.env);
    let invoke = MockAuthInvoke {
        contract: &s.commerce,
        fn_name: "replace_foreman",
        args,
        sub_invokes: &[],
    };
    s.env.mock_auths(&[
        MockAuth {
            address: &s.buyer,
            invoke: &invoke,
        },
        MockAuth {
            address: &s.seller,
            invoke: &invoke,
        },
    ]);
    assert!(s.c().try_replace_foreman(&id, &puppet).is_err());

    s.env.mock_all_auths();
    s.c().replace_foreman(&id, &puppet);
    assert!(s.signers().contains(&s.carrier));
}

/// Numbers, hence the escrow keys carried by signatures, do not depend on what
/// others create between the collection of signatures and the submission.
#[test]
fn creations_by_others_change_no_number() {
    let run = |interloper: bool| {
        let s = setup();
        let other = s.member();
        if interloper {
            s.c().propose_order(&Terms {
                seller: other.clone(),
                ..s.bonded()
            });
            let mut flow = s.stream_terms(100);
            flow.worker = other;
            let id = s.c().open_stream(&flow);
            s.c().raise_cap(&id, &10);
            // The artisan themselves, for another content.
            s.c().propose_order(&Terms {
                amount: 7,
                ..s.bonded()
            });
        }
        let order = s.c().propose_order(&s.bonded());
        let again = s.c().propose_order(&s.bonded());
        let stage = s.plan(&[s.bonded()]).get_unchecked(0);
        let flow = s.c().open_stream(&s.stream_terms(100));
        s.c().raise_cap(&flow, &10);
        let tranche = s.flow(flow).tranches.get_unchecked(1).key;
        assert_ne!(order, again);
        [order, again, stage, flow, tranche]
    };
    assert_eq!(run(false), run(true));
}

/// The exact authorisations of a plan, prepared in advance, remain valid after a
/// third party's proposal.
#[test]
fn a_third_party_proposal_no_longer_invalidates_the_signatures_of_a_plan() {
    let base = {
        let s = setup();
        s.plan(&[s.terms()]).get_unchecked(0)
    };
    let s = setup();
    let t = s.terms();
    let stages = Vec::from_array(&s.env, [t.clone()]);
    s.c().propose_order(&Terms {
        seller: s.carrier.clone(),
        ..t
    });
    let args: Vec<Val> = (stages.clone(),).into_val(&s.env);
    let transfer = [MockAuthInvoke {
        contract: &s.token,
        fn_name: "transfer",
        args: (s.buyer.clone(), s.core.clone(), 1_000i128).into_val(&s.env),
        sub_invokes: &[],
    }];
    let lock = [MockAuthInvoke {
        contract: &s.core,
        fn_name: "lock",
        args: (base * 2, s.buyer.clone(), 1_000i128).into_val(&s.env),
        sub_invokes: &transfer,
    }];
    let root = |subs| MockAuthInvoke {
        contract: &s.commerce,
        fn_name: "sign_plan",
        args: args.clone(),
        sub_invokes: subs,
    };
    let (b, o) = (root(&lock), root(&[]));
    s.env.mock_auths(&[
        MockAuth {
            address: &s.buyer,
            invoke: &b,
        },
        MockAuth {
            address: &s.seller,
            invoke: &o,
        },
        MockAuth {
            address: &s.foreman,
            invoke: &o,
        },
    ]);
    assert_eq!(s.c().sign_plan(&stages).get_unchecked(0), base);
}

#[test]
fn refused_debts_are_merged_with_the_latest_dates() {
    let s = setup();
    let t = Terms {
        secured: false,
        contest_delay: 0,
        payment_delay: 1_000,
        ..s.terms()
    };
    let id = s.declared(&t);
    for i in 1..=5 {
        s.c().validate(&id, &i);
        s.wait(1);
    }
    s.c().accept(&id);
    let pending = s.order(id).pending;
    assert_eq!(pending.len(), 1);
    let p = pending.get_unchecked(0);
    assert_eq!(
        (p.amount, p.due, p.eligible_from),
        (998, s.now() + 1_000, s.now())
    );
    s.core().deposit(&s.buyer, &2);
    s.core().close_round(&s.seller);
    s.c().execute(&id);
    assert_eq!(s.debts(), [(998, p.due, p.eligible_from)]);
    assert_eq!(s.engagements(&s.seller), 0);
}

#[test]
fn an_overdue_defect_is_settled_before_the_next_retention() {
    let s = setup();
    let t = Terms {
        contest_delay: 0,
        ..s.retained()
    };
    let id = s.declared(&t);
    s.c().validate(&id, &900);
    s.c().flag_defect(&id); // defect on the 45 of the first tranche
    s.wait(BLOCK + 1);
    s.c().accept(&id);
    let o = s.order(id);
    assert_eq!((o.forfeited, o.held, o.defect_until), (45, 5, 0));
    s.gains(95 + 855, 45);
    err(s.c().try_clear_defect(&id), Error::BadState);
    s.wait(WARRANTY + 1);
    s.c().execute(&id);
    s.gains(955, 45);
    s.conserved(0);
}

#[test]
fn the_credit_retention_respects_the_signed_payment_delay() {
    let s = setup();
    let t = Terms {
        secured: false,
        payment_delay: 2_592_000,
        ..s.retained()
    };
    let id = s.declared(&t);
    s.c().accept(&id);
    s.wait(WARRANTY + 1);
    s.c().execute(&id);
    let debts = s.debts();
    assert_eq!(debts[0].1, START + 2_592_000);
    assert_eq!(debts[1].1, s.now() + 2_592_000);
}

/// Compiled contracts, network memory limit:
/// `stellar contract build`, then
/// `cargo test -p settlement-commerce --test audit_works -- --ignored`.
#[test]
#[ignore]
fn two_hundred_and_fifty_small_steps_leave_the_debt_registrable() {
    const MEMORY_LIMIT: i64 = 41_943_040;
    let dir = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../target/wasm32v1-none/release"
    );
    let core_wasm = std::fs::read(format!("{dir}/settlement_core.wasm")).unwrap();
    let commerce_wasm = std::fs::read(format!("{dir}/settlement_commerce.wasm")).unwrap();
    let mut s = setup();
    s.env.cost_estimate().disable_resource_limits();
    s.env.cost_estimate().budget().reset_unlimited();
    let admin = Address::generate(&s.env);
    s.core = s
        .env
        .register(core_wasm.as_slice(), (admin, config(&s.env, &s.token)));
    s.commerce = s.env.register(commerce_wasm.as_slice(), (s.core.clone(),));
    CoreClient::new(&s.env, &s.core).set_commerce(&s.commerce);
    (s.seller, s.buyer, s.carrier) = (s.member(), s.member(), s.member());

    let t = Terms {
        secured: false,
        contest_delay: 0,
        amount: 100_000,
        ..s.terms()
    };
    let id = s.declared(&t);
    for i in 1..=250 {
        s.c().validate(&id, &i);
    }
    s.c().accept(&id);
    assert_eq!(s.order(id).pending.len(), 1);

    s.core().deposit(&s.buyer, &2);
    s.core().close_round(&s.seller);
    assert!(s.debts().is_empty());
    s.c().execute(&id);
    assert!(s.env.cost_estimate().resources().mem_bytes < MEMORY_LIMIT);
    assert_eq!(s.debts().len(), 1);
    assert_eq!(s.debts()[0].0, 99_998);
    assert_eq!(s.order(id).pending.len(), 0);
}
