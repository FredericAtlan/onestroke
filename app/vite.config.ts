import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

/**
 * Release guard (`ONESTROKE_RELEASE=1`): a published site shows recorded runs as proofs, so the build
 * fails unless every recorded run passed, on testnet, with the contract code of this deployment.
 */
function releaseRecordingGuard(): Plugin {
  const read = (name: string) => JSON.parse(readFileSync(path.join(root, "deployments", name), "utf8"));
  return {
    name: "release-recording-guard",
    buildStart() {
      if (process.env.ONESTROKE_RELEASE !== "1") return;
      const recording = read("scenarios.json");
      const wasm = read("wasm.json");
      if (recording.network !== "testnet") this.error("Release blocked: the recording is not from testnet.");
      if (recording.wasm.core !== wasm.core || recording.wasm.commerce !== wasm.commerce) {
        this.error("Release blocked: the recording was made with other contract code.");
      }
      const failed = recording.scenarios.filter((s: { status: string }) => s.status !== "passed");
      if (failed.length || recording.scenarios.length === 0) this.error(`Release blocked: ${failed.length} recorded run(s) did not pass.`);
    },
  };
}

export default defineConfig({
  // Relative base: the site is served from a sub-folder on GitHub Pages.
  base: "./",
  plugins: [react(), releaseRecordingGuard()],
  resolve: { dedupe: ["@stellar/stellar-sdk"] },
  worker: { format: "es" },
  build: { chunkSizeWarningLimit: 1_600 },
  server: {
    fs: { allow: [here, ...["solver", "scripts/lib", "deployments", "README.md"].map((p) => path.resolve(root, p))] },
  },
});
