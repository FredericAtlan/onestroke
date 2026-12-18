# After a testnet reset

The Stellar testnet is reset from time to time (dates announced in advance by the Stellar
Development Foundation). Everything disappears: accounts, contracts, token, balances,
transaction history. There is nothing to restore, everything has to be redeployed. The local
`stellar keys` identities remain, but their accounts are no longer funded.

## Steps

From the repository root:

1. `stellar contract build && cargo test && cargo test -- --ignored`, then
   `npm install --prefix scripts` and `node --experimental-strip-types scripts/keep-alive.ts`:
   installs both codes and pays their rent in advance (see "Rent" below). Without this, the
   first replay does it by itself.
2. `node --experimental-strip-types scripts/demo.ts`: creates fresh accounts with
   Friendbot, deploys the token, the core and the commerce contract, wires the commerce contract,
   replays the scenario and rewrites `deployments/testnet.json` and `deployments/PROOFS.md`.
3. Check that `set_commerce` designates the commerce contract just deployed: it can only be
   called once.
4. Restart the application: it reads the identifiers in `deployments/testnet.json`. Transaction
   hashes and contract identifiers written elsewhere (submission file, video, web page) have to
   be replaced.
5. Extend the lifetimes:

   ```bash
   stellar keys generate upkeep --network testnet --fund   # once per reset
   SOURCE=upkeep ops/extend-ttl.sh
   ```

   If the identity already exists: `stellar keys fund upkeep --network testnet`.
6. `node --experimental-strip-types scripts/scenarios.ts`: replays the 51 scenarios and rewrites
   `deployments/scenarios.json`, `SCENARIOS.md` and `wasm.json`.
7. Commit `deployments/` to git.

## Rent of the contract code

A contract targets 120 days of life for its code: when more than one is missing, the first call
that writes pays the difference (30 days at most per call, about 4 test XLM per day for the
core, 2 for the commerce contract; 127 XLM measured for a constructor on new code). A replay
account does not have that much.

The engine therefore pays it before deploying (`Chain.keepCode`): it extends both codes to the
network maximum (180 days), in slices of 45 days, with the Friendbot budget of the replay. Nobody
pays after that for 60 days, and then the next replay starts again. A judge can replay weeks
later without preparing anything. `scripts/keep-alive.ts` does the same thing by hand.

## Lifetimes, apart from resets

- Contracts target about 120 days. Each write pushes back the expiry of what it writes; the
  instance and code climb in steps of about 30 days. Reading extends nothing.
- An entry that is never rewritten (dormant order, payment record of a pruned account) ends up
  archived. Run `ops/extend-ttl.sh` before that: once a month is plenty.
- Orders created since the deployment do not appear in the proofs: pass the hashes of their
  transactions as arguments to the script. Horizon keeps them until the next reset.
- An archived entry is restored with `stellar contract restore` (same options as `extend`).
