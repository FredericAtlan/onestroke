# Release: attested build, web application

Steps marked **[owner]** are public or hard to undo: they wait for the owner's explicit approval,
each one separately. Nothing here runs by itself except `CI`, on every push.

## 1. Attested build (SEP-55)

`.github/workflows/release.yml` builds both contracts with Stellar CLI 30.0.1, attests their
provenance and publishes them in one GitHub release. It has not been run yet. Attestations need
the repository to be public.

The attested hash is the hash of the file built by GitHub. A local build does not produce it, so
the contracts currently on testnet are not covered: release first, deploy the released files second.

stellar.expert will **not** show the source repository: it only accepts builds made by
[soroban-build-workflow](https://github.com/stellar-expert/soroban-build-workflow), which installs
Stellar CLI 28.1.0, too old for soroban-sdk 30. Do not claim that badge. The proof is
`gh attestation verify`.

1. **[owner]** Run the `release` workflow (Actions, "Run workflow", name `v0.1.0`).
2. Download and check the files, in a fresh clone:

   ```bash
   gh release download v0.1.0 --dir release
   for f in release/*.wasm; do gh attestation verify "$f" --repo FredericAtlan/onestroke; done
   (cd release && sed 's# dist/# #' SHA256SUMS | shasum -a 256 -c)
   ```

3. Put these exact files where the scripts read them, without rebuilding afterwards:

   ```bash
   mkdir -p target/wasm32v1-none/release
   cp release/settlement-core_v0.1.0.wasm target/wasm32v1-none/release/settlement_core.wasm
   cp release/settlement-commerce_v0.1.0.wasm target/wasm32v1-none/release/settlement_commerce.wasm
   ```

4. **[owner]** Redeploy on testnet: run `keep-alive.ts`, `demo.ts` (it deploys the files found
   there) and `scenarios.ts`, as in [redeploy.md](redeploy.md). `deployments/wasm.json` must show
   the released hashes.
5. Run `node --experimental-strip-types scripts/verify.ts`. Replace the old contract ids and hashes
   wherever they are written.
6. **[owner]** Commit `deployments/`, push, wait for a green `CI`.

## 2. Web application (GitHub Pages)

1. **[owner]** Once: Settings, Pages, Source "GitHub Actions".
2. **[owner]** Run the `pages` workflow on `main` (Actions, "Run workflow"). It builds with
   `ONESTROKE_RELEASE=1`, which refuses a stale or failed recording.
3. Open <https://fredericatlan.github.io/onestroke/> in a private window: home, one story, one live
   run, the proof links, "Sign with Face ID" on a phone.

## 3. Afterwards

Do not rewrite the public history: the attestation names a commit.
