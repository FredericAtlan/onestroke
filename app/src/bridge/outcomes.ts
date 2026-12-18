// What happens if nobody does anything, read from the chain: the next date of each open order and
// what `execute` (open to anyone) would then do. Mirrors contracts/commerce `execute`.
export interface Outcome {
  id: string;
  /** Chain time, unix seconds. */
  at: number;
  text: string;
}

export function orderOutcome(o: any): [number, string] | undefined {
  const state: string = o.state.tag ?? o.state;
  const secured = Boolean(o.terms.secured);
  if (state === "Proposed") return [Number(o.terms.offer_until), "the offer lapses and the builder gets the bond back"];
  if (state === "Ordered") {
    return [Number(o.terms.end_limit), secured ? "the owner can be refunded, bond included" : "the order is cancelled and no debt is recorded"];
  }
  if (state === "Validated") {
    return [Number(o.validated_at) + Number(o.terms.contest_delay), secured ? "the builder can be paid" : "the invoice is recorded"];
  }
  if (state === "Declared" || state === "Blocked") {
    const at = Number(o.resolve_at);
    if (!secured) return [at, o.approved > o.paid ? "the approved amount is recorded as a debt" : "the order closes without a new debt"];
    return [at, o.refused ? "the refusal applies: the owner gets the money and the bond"
      : o.contested ? "the approval applies: the builder can be paid"
      : o.paid > 0n ? "the part still held can go back to the owner"
      : "each side can take back its own money"];
  }
  if (o.held > 0n) {
    // A defect blocks `disputed` only. Orders of contracts without this field: the whole retention.
    const disputed: bigint = o.disputed ?? (o.defect_until ? o.held : 0n);
    const free = o.held - disputed;
    if (disputed > 0n && (free <= 0n || Number(o.defect_until) < Number(o.held_until))) {
      return [Number(o.defect_until), "the unrepaired defect stands: the frozen warranty money goes back to the owner"];
    }
    return [Number(o.held_until), disputed > 0n
      ? "the warranty money no defect blocks is released to the builder"
      : "the warranty money is released to the builder"];
  }
}

export function streamOutcome(s: any): [number, string] | undefined {
  if (!s.closed) return [Number(s.terms.until), "the contract ends and only the time worked is paid"];
  if (s.held > 0n) return [Number(s.held_until), "the warranty money is released to the builder"];
}
