// Bot: reads orders and pay-by-time contracts, and calls `execute` on whatever is due.
// It only signs to pay the fees: the contract alone chooses amounts and recipients.
import type { Keypair } from "@stellar/stellar-sdk";
import { Chain, ContractError, type Deployed, type Journal } from "./chain.ts";

/** Margin on the chain clock, in seconds. */
const MARGIN = 6;

/** What `execute` would do now on this order, or nothing. */
function orderDue(o: any, t: number): string | undefined {
  const after = (date: unknown) => t > Number(date) + MARGIN;
  const state = o.state.tag ?? o.state;
  if (state === "Proposed" && after(o.terms.offer_until)) return "offer expired";
  if (state === "Ordered" && after(o.terms.end_limit)) return "deadline missed";
  if ((state === "Declared" || state === "Blocked") && after(o.resolve_at)) return "blocking delay over";
  if (state === "Validated" && after(o.validated_at + o.terms.contest_delay)) return "contest delay over";
  // A defect only blocks `disputed`; contracts deployed before this field block the whole retention.
  const disputed: bigint = o.disputed ?? (o.defect_until ? o.held : 0n);
  if ((disputed > 0n && after(o.defect_until)) || (o.held > disputed && after(o.held_until))) return "retention due";
  if (o.pending.length > 0) return "debt to register";
}

function streamDue(s: any, t: number): string | undefined {
  const after = (date: unknown) => t > Number(date) + MARGIN;
  if (!s.closed && after(s.terms.until)) return "contract over";
  if (!s.closed && s.earned === s.cap && after(s.covered_until)) return "cap reached";
  if (s.closed && s.held > 0n && after(s.held_until)) return "retention due";
}

/** One pass over the given numbers. Returns the transactions sent. */
export async function keep(
  chain: Chain, bot: Keypair, commerce: Deployed, ids: string[], journal?: (id: string) => Journal,
  /** With it, a number that fails is reported and the others are still handled; without, the pass stops. */
  onError?: (id: string, error: unknown) => void,
) {
  const done: { id: string; reason: string; tx: string }[] = [];
  await chain.sync();
  const one = async (id: string) => {
    const already = await chain.settled(journal?.(id).get());
    if (already) {
      done.push({ id, reason: "sent before the interruption", tx: already.tx });
      return;
    }
    let reason: string | undefined;
    for (const [fn, due] of [["order", orderDue], ["stream", streamDue]] as const) {
      try {
        reason = due(await chain.view(commerce, fn, { id: BigInt(id) }), chain.now());
        break;
      } catch (e) {
        // BadState: this number is not of this family.
        if (!(e instanceof ContractError && e.code === 3)) throw e;
      }
    }
    if (!reason) return;
    try {
      const { tx } = await chain.invoke(bot, commerce, "execute", { id: BigInt(id) }, [], journal?.(id));
      done.push({ id, reason, tx });
    } catch (e) {
      // Beaten by another caller, or a few seconds too early: on the next pass.
      if (!(e instanceof ContractError && (e.code === 3 || e.code === 4))) throw e;
    }
  };
  for (const id of ids) {
    try {
      await one(id);
    } catch (e) {
      if (!onError) throw e;
      onError(id, e);
    }
  }
  return done;
}
