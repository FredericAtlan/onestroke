// Shapes the components display. No SDK type leaks past the bridge.
export type ActorKind = "money" | "helper";

export interface Actor {
  key: string;
  name: string;
  kind: ActorKind;
  /** Drawing to use. */
  look: string;
  /** Number of accounts behind one drawing (third parties). */
  count: number;
}

export interface Holding {
  total: number;
  /** Share of the total that sits inside the circle (not in the wallet). */
  inCircle: number;
}

export interface Debt {
  from: string;
  to: string;
  amount: number;
}

export interface Frame {
  holdings: Record<string, Holding>;
  held: number;
  fund: number;
  debts: Debt[];
  /** Chain time of the reading. */
  at: string;
}

export interface Call {
  label: string;
  signer?: string;
  signerName?: string;
  kind: "done" | "refused" | "checked";
  fn?: string;
  contract?: string;
  tx?: string;
  url?: string;
  detail?: string;
  refusal?: { message: string; onChain: boolean };
}

export interface Beat {
  /** Position of the step in the story. */
  index: number;
  label: string;
  why: string;
  kind: "done" | "refused" | "checked";
  calls: Call[];
  signers: string[];
  /** Present once the step has been played. */
  after?: Frame;
}

export interface Scene {
  layout: "site" | "ring";
  actors: Actor[];
  /** The stage shows a safe in the middle (held money), otherwise the total still owed. */
  safe: boolean;
}

export interface Run {
  /** Built by the visitor: nothing was promised in advance, so only "every step went through" can be said. */
  custom: boolean;
  start?: Frame;
  beats: Beat[];
  status: "passed" | "failed" | "running" | "none";
  expected: string;
  obtained: string;
  contracts: { name: string; id: string; url: string }[];
  accounts: { name: string; address: string; url: string }[];
}
