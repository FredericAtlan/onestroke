// What went wrong, in the words shown on screen.
import { ContractError, ERRORS, NetworkError } from "../../../scripts/lib/index.ts";
import type { Snapshot } from "./protocol.ts";
import { plain } from "./text.ts";

/** The date of the next step is already behind: found before sending anything. */
export class ExpiredError extends Error {
  constructor() {
    super("The date for this action has passed.");
  }
}

const tooLate = (error: unknown) =>
  error instanceof ContractError && !!error.contract && error.code === ERRORS[error.contract].TooLate;

export function problemOf(error: unknown): NonNullable<Snapshot["problem"]> {
  const message = (error as Error).message ?? String(error);
  if (error instanceof NetworkError) {
    // The engine words are for developers; the screen only says what happened.
    return { kind: "network", message: /Friendbot/.test(message) ? "The test network refused to create new accounts. Wait a minute." : "The test network is not answering." };
  }
  if (error instanceof ExpiredError || tooLate(error)) return { kind: "expired", message: "The date for this action has passed." };
  return { kind: "failed", message: plain(message.split("\n")[0]!.slice(0, 200)) };
}
