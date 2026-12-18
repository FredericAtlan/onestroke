// A single account funded by Friendbot funds all the others: pending requests leave
// together in one transaction, which spares the rate limits.
import { Keypair, Operation } from "@stellar/stellar-sdk";
import { NetworkError, type Chain, type Journal, type Sending } from "./chain.ts";

/** What Friendbot gives to an account, in test XLM. */
const GRANT = 10_000;

export interface TreasuryState { secret: string; left: number }

export class Treasury {
  private chain: Chain;
  private key?: Keypair;
  private left = 0;
  private waiting: { address: string; xlm: number; done: () => void; failed: (e: unknown) => void }[] = [];
  private flushing = false;
  private onChange: () => void;

  constructor(chain: Chain, state?: TreasuryState, onChange: () => void = () => {}) {
    this.chain = chain;
    this.onChange = onChange;
    if (state) {
      this.key = Keypair.fromSecret(state.secret);
      this.left = state.left;
      this.restoredKey = true;
    }
  }

  serialize(): TreasuryState | undefined {
    return this.key && { secret: this.key.secret(), left: this.left };
  }

  /** Pays the contract code rent if needed, on the same Friendbot budget. */
  async keepCode(wasmHashes: string[]) {
    if (!(await this.chain.codeNeedsRent(wasmHashes))) return;
    await this.newBudget(2_000);
    this.left -= Math.ceil(await this.chain.keepCode(this.key!, wasmHashes));
    this.onChange();
  }

  private restoredKey = false;

  private async newBudget(needed: number) {
    // A key kept from an earlier visit is gone if the test network was reset since.
    if (this.restoredKey && !(await this.chain.exists(this.key!.publicKey()))) this.key = undefined;
    this.restoredKey = false;
    if (this.key && this.left >= needed) return;
    const key = Keypair.random();
    await this.chain.fund(key.publicKey());
    this.key = key;
    this.left = GRANT;
  }

  /** Creates the account `address` with `xlm` test XLM. */
  fund = (address: string, xlm: number) =>
    new Promise<void>((done, failed) => {
      this.waiting.push({ address, xlm, done, failed });
      void this.flush();
    });

  private async flush() {
    if (this.flushing) return;
    this.flushing = true;
    // Lets simultaneous requests group together.
    await new Promise((r) => setTimeout(r, 300));
    while (this.waiting.length) {
      const batch = this.waiting.splice(0, 100);
      let sent: Sending | undefined;
      const journal: Journal = { get: () => undefined, set: (record) => (sent = record) };
      try {
        const total = batch.reduce((t, w) => t + w.xlm, 0);
        await this.newBudget(total + 20);
        this.left -= total + 1;
        this.onChange();
        await this.chain.sendMany(this.key!, batch.map((w) => Operation.createAccount({ destination: w.address, startingBalance: String(w.xlm) })), [], journal);
        for (const w of batch) w.done();
      } catch (e) {
        // Sent but its answer lost: ask what became of it before giving up, or the accounts
        // would be created a second time.
        const landed = e instanceof NetworkError && (await this.chain.settled(sent).catch(() => undefined));
        for (const w of batch) landed ? w.done() : w.failed(e);
      }
    }
    this.flushing = false;
  }
}
