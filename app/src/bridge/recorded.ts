// Recorded executions, read from the deployment files at build time. Nothing is copied by hand.
import recordedFile from "../../../deployments/scenarios.json";
import wasmFile from "../../../deployments/wasm.json";
import type { Report } from "../../../scripts/lib/index.ts";

interface RecordedFile {
  network: string;
  date: string;
  wasm: { core: string; commerce: string };
  seconds: number;
  transactions: number;
  friendbotCalls: number;
  scenarios: Report[];
}

const file = recordedFile as unknown as RecordedFile;

export const deployment = { wasm: wasmFile as { core: string; commerce: string } };

/** A recording made with other contract code is not evidence: it is ignored entirely. */
export const recordingIsCurrent =
  file.network === "testnet" &&
  file.wasm.core === deployment.wasm.core &&
  file.wasm.commerce === deployment.wasm.commerce;

export const recorded = {
  date: file.date,
  seconds: file.seconds,
  transactions: file.transactions,
  friendbotCalls: file.friendbotCalls,
  reports: recordingIsCurrent ? file.scenarios : [],
  byId: new Map((recordingIsCurrent ? file.scenarios : []).map((r) => [r.id, r])),
};

export const recordedJson = () => JSON.stringify(recordingIsCurrent ? file : { scenarios: [] }, null, 2);
