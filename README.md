# OneStroke

**B2B invoice settlement on Stellar.** Approve once. Settle in one stroke.

**[Try it live](https://fredericatlan.github.io/onestroke/)**: no install, no wallet, testnet only. [Proofs](https://fredericatlan.github.io/onestroke/#/proofs) ·
[Transactions](deployments/PROOFS.md)

**One idea: settle as much as possible of an underfunded web of debts born from approved work, with
every settlement checked by the contract.**

**What it changes:** in our constructed example, 22,000 of invoices clear with 2,000 of cash,
instead of at least 6,000 paying one by one. The saving comes from loops of debts: with no loop
there is none, and clearing all 46,000 takes 17,000 either way ([cash needed](#cash-needed)).

Companies owe each other money in chains, and each one waits to be paid before it can pay. Here a
closed circle of businesses settles those invoices together: debts that loop cancel each other and
only the differences take cash. Netting settles debts; it does not create cash. A recorded debt can
be settled at the next round, even before it is due.

A matching program runs off-chain and is not trusted: the contract checks every proposal (no
balance goes negative, a debt is paid whole or not at all), and a proposal replaces the current one
only if it is better: higher score; at equal score, more invoices, then a fixed tie-break.

## See it in 3 minutes

In the [web app](https://fredericatlan.github.io/onestroke/): no install, no wallet. Testnet and test money only.

1. [**Home**](https://fredericatlan.github.io/onestroke/), "What it changes" then "The pilot case": the tables
   below, computed on your device. Tap an invoice to dispute it. Then
   [**try your own invoices**](https://fredericatlan.github.io/onestroke/#/build/circle): cash needed netted
   or paid one by one.
2. [**Stories → L1**](https://fredericatlan.github.io/onestroke/#/story/L1): a site manager approves work bought on credit, the owner deposits
   1,000, and 3,000 of invoices along the supply chain are settled in one transaction. Each step links to
   its transaction.
3. [**Stories → B7**](https://fredericatlan.github.io/onestroke/#/story/B7): press **Run all**: the matching program proposes an impossible
   settlement and the contract refuses it.
4. [**Sign with Face ID**](https://fredericatlan.github.io/onestroke/#/faceid) (also on Home): approve a finished job with a passkey, the only
   signer of an [OpenZeppelin smart account](https://github.com/OpenZeppelin/stellar-contracts), verified
   on chain. The first preparation takes one to two minutes. Tried with Touch ID on a MacBook, not yet on
   a phone.
5. Check it yourself, no key (Node 22):
   `npm --prefix scripts ci && node --experimental-strip-types scripts/verify.ts` reads the recorded
   scenarios back from testnet.

## How to run

Live, nothing to install: <https://fredericatlan.github.io/onestroke/>.

On your machine, with Node 22. No environment variable, no secret, no wallet:

```bash
cd app && npm ci && npm run dev    # http://localhost:5173
```

Contracts, scripts and tests: [Build, test, deploy](#build-test-deploy).

More: [OneStroke on one page](GUIDE.md) (problems solved, the 51 scenarios, how to audit and replay them).

## Why Stellar (and not a bank database)

A database can compute a netting round, and banks and other Stellar projects already net debts.
What differs here is who has to be trusted:

- **One transaction, all or nothing.** The settled invoices and the advances they draw move
  together. Deposits sit in a contract whose code cannot be replaced. One trust point remains: the
  circle manager wires, once, the commerce contract that may register debts; a malicious one could
  take balances, so members must check that it is wired to the published address before depositing.
- **The calculation is open and checked.** Anyone can propose a settlement; the contract refuses
  one that leaves a balance negative and keeps only a better one (higher score; at equal score,
  more invoices, then a fixed tie-break). Today only our own matching program runs.
- **Judging is separate from paying.** A site manager approves or refuses work and can never
  receive the money.
- **Small fees, settlement in seconds.** The 53 transactions of the demo story cost a median of
  0.044 XLM in testnet fees (about $0.005 at $0.117 per XLM, 18 December 2026); the dearest, the
  first settlement of that story, cost 2.15 XLM (about $0.25).

The circle manager and the issuer of the settlement token keep real powers: see the
[threat model](#threat-model). The contracts have not been audited by a third party.

A constructed example: 46,000 of invoices between five firms that bring 11,000 in cash into the circle.
Amounts in EURT, practice money with no real value.

| Approach | How it works | Settled in the example |
|---|---|---|
| Pay one at a time | each payment waits for money to arrive; a loop with no cash never starts | 9,000 with the largest invoice first. A well chosen order also reaches 22,000, but someone has to find it and each firm has to wait its turn |
| All-or-nothing netting | every invoice clears together, or none does | 0 |
| OneStroke | the best valid subset proposed clears at once; the contract checks it | 22,000, and 46,000 with 6,000 of funded advances |

### Cash needed

Cash to be put in, starting from nothing, each firm adding money only when it has to pay; "one by
one" is the smallest total over every order of payment.

| To clear | Paying one by one | With netting |
|---|---|---|
| The 22,000 one round settles | 6,000 at least | 2,000 |
| All 46,000 | 17,000 | 17,000 |

Advances are not a specific advantage: clearing everything takes the same 17,000 either way, and the
6,000 advanced in story B4, lent to firms paying one at a time, clears all 46,000 too. The
difference on the first row comes from loops.

"Best" means the highest score among the proposals received: invoices long overdue weigh more, and
nothing guarantees that a solver found the optimum.

**What is new here.** Netting already exists on Stellar (SetOff, Tobin, SettleZK), and so do milestone
escrows. OneStroke's focus is a network of invoices that cannot all be paid: settle the part that can
be, let targeted advances unlock the rest, and let validated work feed the same network.

## Scale and adoption

**Scale.** Searching for the best set is the hard part, and it happens off-chain. The contract only
checks the answer, as one checks a filled sudoku without solving it. Measured locally on the
compiled contracts, with 64 debts, 64 members and 32 credit lines: about 51 M of the 400 M
instructions allowed per transaction to finalize a round (13 %), and 56 M (14 %) for the heaviest
call, a close that settles everything at once. The exact solver is compared with full enumeration
on 4,000 small random networks. A circle stops at 64 members and 64 open debts, and nothing nets
across circles.

**Who would bring a circle** (a hypothesis: nobody has been signed or interviewed): a firm or body
already at the centre of a supply chain, such as a building merchant, a developer, a buying group
or a factor.

- Who would pay or lend (a hypothesis, not tested): the firm at the centre of the chain, so that
  its suppliers get paid and keep delivering; a financier can also buy a single invoice at a
  discount (story B5: 2,000 bought for 1,900). The buyer is paid if and when the debtor pays, and
  that price is a test value, not a market price: over 30 days it would be about 64% a year. The
  contract pays a lender no interest or fee, and takes none itself; a price for advances is not
  designed yet.
- A firm whose incoming invoices cover its outgoing ones needs no cash: three of the five firms in
  the example deposit nothing. A net debtor still needs money or an advance.
- In the recorded story B4, the 24,000 of invoices still open settle with 6,000 of advances on top
  of the cash already in the circle. The two borrowers still owe the 6,000. A lender is repaid only
  from the borrower's later netting surpluses, with no interest, fee or due date, and can lose all
  that was drawn: neither the guarantee fund nor a suspension protects the loan.
- Members could use a euro stablecoin and a Stellar anchor for bank transfers, and sign with a
  passkey. No anchor or bank rail is connected: everything here is test money. The passkey path
  covers only the site manager's approval.
- `propose` and `execute` are open to any account, so independent solvers or bots could compete or
  trigger deadlines. None runs today, and no AI agent is involved.

## How it works

```mermaid
flowchart LR
    O["Order signed by both"] --> D["Work declared done, validated by the site manager"]
    D -->|paid up front| P["Escrow released"]
    D -->|on credit| I["Certain debt"]
    I --> R["Netting round"]
    I --> C["Claim sold to a financer"]
    I --> G["Unpaid: mutual guarantee fund"]
    S["Solver (off-chain)"] -->|proposes| R
```

Two contracts:

| Contract | Holds money | Does |
|---|---|---|
| `contracts/core` | yes | members, deposits, debts, netting rounds, funded credit lines, claim sales, guarantee fund, payment record |
| `contracts/commerce` | no | orders and staged plans, site manager validation, contest and blocking delays, bonds, advances, penalties, retention, pay-by-time |

## Funding from another chain (Circle CCTP V2)

On the "Deposit from another chain" screen (`#/deposit`), your EVM wallet burns test USDC on Arc Testnet or Base
Sepolia, Circle attests the burn and the USDC is minted on Stellar testnet. It then funds a building job on a
separate private circle: same contract code, Circle's testnet USDC as settlement token, the other parties played
by guest accounts run by the page. The bridge is Circle's, not ours.

What has been run: the whole path from Arc succeeded once with a real wallet on 18 December 2026, before the last
redeployment of our contracts
([settlement](https://stellar.expert/explorer/testnet/tx/2f4d8bea15c9f6ee804342ba134522d046b178da9a9105e26cb8278877d7285a),
[withdrawal](https://stellar.expert/explorer/testnet/tx/23f652ad7ed4c48e9ca97a276b72019dac0f9cf558e9fba39e073f331b05afd0)).
Base Sepolia is implemented and has never been run.

## Contracts on testnet

The demo deployment, with each of its transactions in [`deployments/PROOFS.md`](deployments/PROOFS.md):

- core: [`CDQQET773FN26UNOMWQD3Q54QFUPYL4UH7HVNN5NW4RSN44PO3A2CMAN`](https://stellar.expert/explorer/testnet/contract/CDQQET773FN26UNOMWQD3Q54QFUPYL4UH7HVNN5NW4RSN44PO3A2CMAN)
- commerce: [`CBZBXZMQWEONZWZKG7VWF6B6H7LWCYNR37H3G6J3DNFJPTDYVB3ZRPXS`](https://stellar.expert/explorer/testnet/contract/CBZBXZMQWEONZWZKG7VWF6B6H7LWCYNR37H3G6J3DNFJPTDYVB3ZRPXS)

Each of the 51 scenarios runs in its own circle; its contracts are listed in
[`deployments/SCENARIOS.md`](deployments/SCENARIOS.md).

## Build, test, deploy

Requirements: Rust with the `wasm32v1-none` target, [Stellar CLI](https://developers.stellar.org/docs/tools/cli), Node 22.

```bash
stellar contract build && cargo test
```

```bash
npm --prefix scripts ci && node --experimental-strip-types scripts/demo.ts
```

The second command creates test accounts, deploys both contracts on testnet, plays the timber
story and overwrites [`deployments/PROOFS.md`](deployments/PROOFS.md) and `deployments/testnet.json`
in your copy (`git checkout deployments` restores the published ones). It takes several minutes
because it waits for real settlement windows.

## Tests

Each safety promise and the test that proves it: [`docs/INVARIANTS.md`](docs/INVARIANTS.md).
The published testnet runs can be re-checked without any key:
`npm --prefix scripts ci && node --experimental-strip-types scripts/verify.ts`.

- Unit tests per module, including authorisation refusals.
- Random sequences of operations: the contract's token balance always equals what it owes, and
  a round whose window has passed can always be finished.
- Shared reference cases (`vectors/`) replayed by both the TypeScript solver (`solver/`) and
  the contract.
- Measured worst case (64 debts, 64 members, 32 credit lines): about 56 M instructions out of
  the 400 M per-transaction limit, measured locally on the compiled contract:
  `stellar contract build && cargo test -p settlement-core --test clearing -- --ignored --nocapture`.

## Building work

The only third party is an optional **site manager** (`foreman` in the code), who validates or refuses but never
touches the money. Without one, the owner validates. There is no arbitrator: a disagreement
is settled by an agreement both sign, by the signed delays, or in court.

- A validation pays after the signed contest delay (which may be zero). Lifting reservations is a
  validation: the lifted sum has its own full delay, and a contest within it blocks that sum for a
  full blocking delay.
- Replacing the site manager takes the signatures of the owner, the worker and every beneficiary.
- A contested, refused or unanswered declaration stays blocked; after the blocking delay the
  site manager's last word applies. Validated: the worker is paid. Refused: the owner is refunded and
  receives the bond. No answer at all: the contract did not work, the owner is refunded and the
  worker takes the bond back.
- A partial validation pays the approved part and returns the same share of the bond (rounded in
  the owner's favour). The rest of the bond follows the blocked money.
- Optional performance bond, advance, late penalty per period, retention with a warranty
  defect notice. A defect blocks the retention held when it is recorded, not what is retained
  afterwards. The advance plus the highest possible penalty stays below the price.
- A staged plan (up to 16 stages, 4 beneficiaries) is signed once and locked at once.
- Work without a clear deliverable can be paid by the second, against regular check-ins.
- `execute` is open to anyone and never chooses an amount or a recipient.
- Order and stream numbers come from a hash of the signed terms and of how many identical ones
  came before, so nobody else's activity can invalidate signatures being collected.

## Immutable by choice

Neither contract has a pause switch or an upgrade function, and no address can replace the code.
Members do not have to trust anyone to keep the rules as they read them. The price:

- A bug cannot be patched and funds cannot be frozen while one is investigated. The fix is a new
  deployment that members move to: they withdraw, then join again. Debts, credit lines, orders,
  the guarantee fund and payment records are not migrated, and open orders finish on the old
  contract.
- There is no recovery. A lost member key strands that member's balance. A lost manager key
  means no new invitations, removals or guarantee payouts; the manager cannot be replaced.
- The settlement token and every parameter are fixed at deployment. The core accepts one
  commerce contract, set once.

## Threat model

| Actor | Trusted for | Cannot |
|---|---|---|
| Circle manager | choosing members, approving guarantee claims, wiring the right commerce contract | call a withdrawal for a member, or pay more than the guarantee cap for one debtor |
| Commerce contract | creating debts and moving the amounts locked with it, on the rules in its code | lock a payer's money without the payer's signature; take free balances directly |
| Member | nothing | spend another member's money, or sign a debt for them |
| Solver | nothing | make a balance negative, pay part of a debt, replace a better proposal |
| Site manager | judging the work on the orders that name them | receive or redirect money |
| Token issuer | the asset itself (freeze or clawback rights apply to the contract too) | |

A defect notice that is not lifted or settled by agreement within the blocking delay gives the
retention it holds back to the owner.

The commerce address is the critical step: the core obeys it, including when it registers debts
that netting will then collect. A manager who wires a malicious contract can take members'
balances that way, so members should check the wired address before depositing: anyone can read it
with the core's `commerce` function and compare it with the published one. The manager
also decides who joins and which claims are paid: with accomplices admitted as members, the
guarantee fund can be drained.

Also in scope: members can delay others by closing rounds or filling the debt list (see Known
limits); storage that is never rewritten expires and must be extended or restored
(`ops/extend-ttl.sh`). Contracts target about 120 days, the instance and code climbing there in
30-day steps so that no single transaction carries the whole rent. Out of scope: stolen member
keys, collusion with the site manager, and legal enforceability. No independent security audit has
been done.

## What is simulated

Companies and the site manager are test accounts. The currency is a test asset. Membership is
by invitation: the circle manager is trusted for who joins and for guarantee fund payouts.
Nothing here has had a legal or security audit.

## Known limits

- **Everything is public.** Members, their balances, every open debt with its debtor, creditor and
  amount, order terms and settlements can be read by anyone from the contracts and the ledger.
  Addresses are pseudonymous, but identifying one reveals that firm's whole activity in the circle.
  There is no privacy layer.
- A site manager colluding with the worker can get unfinished work paid; one colluding with the
  owner can get finished work refunded, bond included.
- The blocking rule ends a dispute, it does not say who is right.
- A silent site manager refunds the owner after the blocking delay, even for finished work. Replacing
  the site manager needs the owner's signature, so an owner can refuse to.
- A worker who did nothing can still declare the work done: if the site manager then stays silent,
  the bond goes back to the worker. Only an explicit refusal gives it to the owner.
- Without a site manager, the worker has no protection against a silent or refusing owner: after the
  blocking delay the money returns to the owner (the bond returns to the worker).
- An advance larger than the bond is at risk: it is never recovered by the contract.
- On credit orders, payments the core refuses are merged into one pending debt that takes the
  latest of their due dates. It is registered whole once a slot is free.
- While a defect is open, retention from a later payment is not blocked and no second defect can
  be recorded: it goes to the worker at the end of its warranty.
- A removed lender takes back their guarantee contribution except as much as is drawn on their
  credit lines; that part returns as the borrower repays. Reserves not yet drawn do not hold it.
- Retention can only be disputed by the site manager, during the warranty. Without a site manager, or
  for pay-by-time retention, it cannot be disputed at all.
- A worker's bond is locked from the proposal until the owner signs or the offer expires.
- The owner can extend a deadline repeatedly, which keeps the bond locked; the worker ends
  this by declaring the work done.
- Pay-by-time check-ins are self-declared: the owner's only answer is to pause or stop, and
  time already covered up to that moment is earned. Nothing is paid for a lapsed window.
- On Stellar a refused call usually leaves no transaction: the proof is the refusal itself.
- Entries that are never rewritten expire after about 120 days and may need to be restored.
- Worst-case 16-stage plan, measured locally on the compiled contracts: about 160 M of the
  400 M instructions, 31 of 200 written entries, 43 KB of 132 KB written. Its signed
  transaction size (about 70 KB for a 132 KB limit) is only an estimate, not tried on a
  network.
- On credit orders nothing is locked for the owner: payment creates a debt.
- A recorded debt can be settled at the next round, even before it is due: recording it accepts
  early payment.
- A lender is repaid only from the borrower's later netting surpluses. There is no interest and no
  due date, and all that was drawn can be lost: neither the guarantee fund nor a suspension
  protects the loan.
- Netting does not create cash: it saves some only where debts form loops.
- Any active member can close a round once the minimum gap has passed: retained debtors cannot
  withdraw until it is finalized.
- When the circle has its maximum number of credit lines, a new offer evicts the oldest offer not
  yet accepted, whoever made it; its reserve goes back to its lender.
- A sold claim can no longer be covered by a credit line aimed at the previous creditor.
- A claim paid by the guarantee fund leaves netting.
- At most 64 open debts per circle, 48 of which can be typed in by members (16 are kept for
  orders). Members acting together can fill them, for good: a sold debt never expires and the
  manager cannot remove it.
- The payment record counts settled amounts, not money: two members who owe each other the
  same sum both get it recorded as paid on time, without any cash. Its lost-dispute counter is
  no longer written, since there is no arbitrator.
- A debt claimed from the guarantee fund never expires, even if the manager never approves it.
- A lender can offer a new line for the same borrower and creditor right after the borrower
  declined one, ahead of another lender.

## License

[MIT](LICENSE).

## Author

Frédéric ATLAN
