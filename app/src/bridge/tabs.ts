// A duplicated tab starts with a copy of the accounts and of the steps already sent. Two guards
// keep a step from being sent twice: one tab at a time may act on a run (a Web Lock, also seen by
// the workers), and a copy that has fallen behind is not resumed.
import type { SessionState } from "../../../scripts/lib/index.ts";

export const ELSEWHERE = "This run is working in another tab.";
export const MOVED_ON = "It has moved on in another tab since this copy was made.";

/** Runs the task while holding the lock; returns false, without running it, if another tab has it. */
export async function alone(name: string, task: () => Promise<unknown>): Promise<boolean> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (!locks) {
    await task();
    return true;
  }
  return locks.request(`onestroke.${name}`, { ifAvailable: true }, async (lock) => {
    if (!lock) return false;
    await task();
    return true;
  });
}

/** Only grows as a run goes on: what was sent, then what was done. */
export const progressOf = (session: Pick<SessionState, "journal" | "position">) =>
  Object.keys(session.journal).length + session.position;

// Counters only, shared by the tabs of this site: no key, no secret.
const key = (id: string) => `onestroke.seen.${id}`;

export function seen(id: string): number {
  try {
    return Number(localStorage.getItem(key(id))) || 0;
  } catch {
    return 0;
  }
}

export function mark(id: string, progress: number) {
  if (progress <= seen(id)) return;
  try {
    localStorage.setItem(key(id), String(progress));
  } catch {
    // Storage blocked: a duplicated tab does not copy anything either.
  }
}
