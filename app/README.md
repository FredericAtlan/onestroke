# OneStroke web app

**Approve once. Settle in one stroke.** Static, testnet-only interface for the OneStroke contracts on Stellar.
Published at https://fredericatlan.github.io/onestroke/.
Test accounts and test money only. Not audited.

## Run

```bash
cd app
npm ci
npm run dev                        # http://localhost:5173
npm test                           # money flows, send guard, cash needed
npm run build                      # static site in dist/, relative base (works from a sub-folder)
ONESTROKE_RELEASE=1 npm run build  # also refuses a stale or failed recording
```

## What is in it

- **Home** — the promise, what netting changes in cash needed, an animated replay of a recorded debt loop, the timber
  pilot (three settlement methods, what one-by-one payments would need to do as well, and the cash each way takes).
- **Stories** — the 51 scenarios of the engine: watch the recorded run or play your own, step by step or at once;
  try to cheat; audit with transaction links, re-verification against the chain and JSON download.
- **Replay all** — the 51 scenarios replayed with fresh accounts, resumable after a reload.
- **Proofs** — contracts, "Judge in 5 minutes", known limits (read from the root README), every recorded result.
- **Sign with Face ID** (`#/faceid`) — the visitor approves a worksite payment with a passkey: no wallet, no seed
  phrase. The passkey is the only signer of an OpenZeppelin smart account (stellar-accounts v0.8.0), checked on chain
  by the WebAuthn verifier already deployed on testnet (formats follow `stellar/smart-account-kit` 0.11). Fees come
  from a Friendbot account; no relay.
- **Be the bot** — in a live story whose next step is a public `execute` of the automatic timer, the visitor can make
  the call from a brand new account.
- **If nobody acts** — every order still open shows its next date, a countdown and what then happens.
- **Build** — compose a worksite or a circle of debts and play it with the same audit. For a circle, a calculator
  (`#/build/circle`) gives the cash needed netted or one by one (exact search, `src/bridge/value.ts`) and, from the
  visitor's own rate and days, the financing cost avoided.

## Layers

1. **Engine** — `../scripts/lib` (not modified by the app) plus `../solver`.
2. **Bridge** — `src/bridge/`: runs the engine in a Web Worker and turns reports into scenes. The only place
   that knows the SDK, amounts and rules; components import from `src/bridge/index.ts`.
3. **Components** — `src/components/`, styles in `src/styles/`. System fonts, inline SVG, no third-party asset.

## Data and keys

- Recorded runs and contract code hashes are read from `../deployments/` at build time.
- No key is in the repository or the bundle. Throwaway test keys made for a visitor stay in this tab's
  `sessionStorage`, are never displayed, and can be erased with "Forget".
- "Sign with Face ID" remembers on the device (`localStorage`) the public key, its account and its proofs: no secret.
  "Revoke this key" removes the signer on chain, then erases them.
