# OneStroke on one page

**Approve once. Settle in one stroke.** Stellar testnet, test money, not audited by a third party, example figures.

**One idea: settle as much as possible of an underfunded web of debts born from approved work, with
every settlement checked by the contract.**

**What it changes:** in our constructed example, 22,000 of invoices clear with 2,000 of cash, instead of at least 6,000 paying one by one. The saving comes from loops of debts; clearing all 46,000 takes 17,000 either way.

Pilot case: 46,000 of invoices between five firms that bring 11,000 in cash into the circle. Amounts in EURT, practice money with no real value.

| Approach | How it works | Settled in the pilot case |
|---|---|---|
| Pay one at a time | each payment waits for money to arrive; a loop with no cash never starts | 9,000 with the largest invoice first (a well chosen order also reaches 22,000, but someone has to find it and each firm has to wait its turn) |
| All-or-nothing netting | every invoice clears together, or none does | 0 |
| OneStroke | the best valid subset proposed clears at once; the contract checks it | 22,000, and 46,000 with 6,000 of funded advances |

## Why it matters

A building owner pays a builder, who owes a sawmill, who owes a haulier. Each waits for the one before. One late payment can stop the whole chain.

## What OneStroke solves

| Problem | Answer |
|---|---|
| "Will I be paid once the work is done?" | The price is held by a contract before work starts: reserved, not yet earned (a silent site manager refunds the owner) |
| "Will my money leave before the work is done?" | It moves only on approval, with penalties, bonds and a warranty retention |
| "What if nobody answers?" | Every order has a deadline and a known outcome; anyone can trigger it |
| "Who decides in a dispute?" | The site manager validates. Otherwise the parties agree, or go to court; after the blocking delay the written rules apply |
| "We all owe each other and cash is short" | Debts that loop cancel each other: 22,000 of invoices clear with 2,000 of cash instead of at least 6,000 one by one; all 46,000 take 17,000 either way (constructed example). A recorded debt can be settled at the next round, even before it is due |

The two halves connect: approved work bought on credit becomes a debt that enters the next clearing round.

## The 51 scenarios

| Group | Count | What they show |
|---|---|---|
| F: building work | 14 | normal path, extension, lateness, shared payment, warranty, stages, signed plan, advance, reservations |
| D: things going wrong | 16 | fake approval, race against the date, bot down, contest, silent or refusing site manager, default, defect |
| C: pay by the time | 6 | check-ins, silence, pause, stop, takeover |
| B: between companies | 12 | loop, net balance, timber pilot, advances, invoice sale, unpaid invoice, rogue solver, excluded member |
| L: site to supply chain | 3 | one approval creates the debt, one round pays builder, sawmill and haulier; loop closes; refused work |

## How to audit

1. Open **Stories**, pick one. Each step shows who signs, what happens and the money afterwards.
2. Open the proof of a step: it links to the transaction on stellar.expert.
3. Press **Verify on the chain**: the transactions are read again and compared with the story. A call refused before being sent has no transaction and is shown as not verifiable.
4. **JSON** (in a story) or **Download everything (JSON)** (in Proofs) to check it yourself. All recorded runs: `deployments/scenarios.json` and `deployments/SCENARIOS.md`.

## Check the published runs without any key

Node 22 or later. No account, nothing is sent:

```bash
cd scripts && npm ci && cd ..
node --experimental-strip-types scripts/verify.ts        # everything, under a minute
node --experimental-strip-types scripts/verify.ts F1 B3  # some scenarios
```

It reads every recorded transaction back from testnet, then reads the wired commerce address, balances, locked money, guarantee fund and open debts from each contract and compares them with the published run and with what the scenario expects. Exit code 0: everything matches; 1: something does not; 2: something could not be read. Refusals rejected at simulation left no transaction and are only counted. Testnet is reset from time to time: after a reset the recorded runs are gone and have to be replayed ([ops/redeploy.md](ops/redeploy.md)).

Which test proves which promise: [docs/INVARIANTS.md](docs/INVARIANTS.md).

## How to do it again

**In the app, no wallet:** open a story, choose **Your run**, then **Next step** or **Run all steps**. **Try to cheat** lets you attempt what the story does not allow. **Replay all on Stellar** plays the 51 with fresh test accounts (about 20 minutes, keep the tab visible). **Build** composes your own case, and for a circle of debts shows the cash needed netted or paid one by one.

**From the command line** (Node 22 or later):

```bash
cd scripts && npm ci && cd ..
node --experimental-strip-types scripts/scenarios.ts F1 D1 L1
node --experimental-strip-types scripts/scenarios.ts
```

**The app locally:**

```bash
cd app && npm ci && npm run dev
```

Details, security model and known limits: [README.md](README.md).
