// The engine: one scenario, one private circle, throwaway accounts held in memory.
import { Address, Asset, Keypair, Operation, hash, type contract } from "@stellar/stellar-sdk";
import { Chain, ContractError, FeeError, NetworkError, PASSPHRASE, sleep, txUrl, type Deployed, type Journal, type Sending } from "./chain.ts";
import { keep } from "./keeper.ts";
import type { ContractReason, Reason, Role, Scenario, Step, Target } from "./types.ts";

export const UNIT = 10_000_000n; // 7 decimals
export const amount = (n: number) => BigInt(Math.round(n * Number(UNIT)));
export const human = (x: bigint | number | string) => Number(x) / Number(UNIT);
/** Hash of a text; the bytes are explicit so that it also works in a browser. */
const digest = (text: string) => hash(new TextEncoder().encode(text) as any);
export const reference = (n: number) => digest(`reference ${n}`);
const CONVENTION = digest("onestroke convention");

/** Lead required on the chain date before acting, in seconds. */
const MARGIN = 7;

/** Refusal codes of each contract, by name. */
export const ERRORS: Record<Target, Partial<Record<ContractReason, number>>> = {
  commerce: { NotAllowed: 2, BadState: 3, TooEarly: 4, TooLate: 5, BadAmount: 8 },
  core: { NotMember: 2, NotAllowed: 3, BadState: 4, TooEarly: 5, TooLate: 6, Frozen: 10, Insolvent: 14, NotBetter: 15, BadAmount: 16 },
};

export interface Deployment {
  /** Code hashes of both contracts, already installed on testnet. */
  wasm: { core: string; commerce: string };
  rpcUrl?: string;
}

/** Everything needed to resume a session. Contains the secrets of the throwaway accounts. */
export interface SessionState {
  id: string;
  secrets: Record<string, string>;
  position: number;
  /** Scenario values, encoded by `pack`. */
  saved: string;
  contracts: Record<string, string>;
  results: StepResult[];
  start?: Money;
  stepByStep: boolean;
  ready: boolean;
  status: Report["status"];
  journal: Record<string, Sending>;
}

export interface SessionOptions {
  /** Shared between the sessions of a full replay. */
  chain?: Chain;
  fund?: (address: string, xlm: number) => Promise<void>;
  state?: SessionState;
  /** A judge reads between two steps: delays that no step waits for are lengthened. */
  stepByStep?: boolean;
  /** Called just before each transaction of a step is sent. */
  onSent?: (index: number, hash: string) => void;
  /** Called on each change of state, before each send. */
  onChange?: () => void;
}

/** JSON that keeps big integers and bytes. */
export const pack = (value: unknown) =>
  JSON.stringify(value, (_, v) =>
    typeof v === "bigint" ? { $n: String(v) } : v instanceof Uint8Array || v?.type === "Buffer" ? { $b: Array.from((v.data ?? v) as Uint8Array) } : v,
  );
export const unpack = (text: string) =>
  JSON.parse(text, (_, v) => (v?.$n !== undefined ? BigInt(v.$n) : v?.$b ? Uint8Array.from(v.$b) : v));

const ROLE_XLM = 15;

/** Money read back from the chain, in EURT. Roles are the keys of `Report.accounts`. */
export interface Money {
  /** Chain time at the read (ISO 8601). */
  at: string;
  /** Balance of each member in the circle. */
  balances: Record<string, number>;
  /** EURT in the wallet of each role that received some at the start. */
  wallets: Record<string, number>;
  /** Locked in the contract for open orders (excluding balances and guarantee fund). */
  locked: number;
  /** Fonds de garantie. */
  fund: number;
  /** Debts still registered in the circle. */
  debts: { debtor: string; creditor: string; amount: number }[];
}

export interface Refusal {
  /** Name of the contract error, or `authorization` / `fee`. */
  error: Reason;
  /** Number of the contract error. */
  code?: number;
  /** Phrase en clair, en anglais. */
  message: string;
  /** True: a failed transaction is on the chain. False: refused at simulation. */
  onChain: boolean;
}

/** One entry per call, refusal or check, in order. */
export interface StepResult extends Money {
  /** Number of the scenario step; several entries for calls launched together. */
  index: number;
  label: string;
  role?: string;
  kind: "done" | "refused" | "checked";
  contract?: Target;
  fn?: string;
  tx?: string;
  url?: string;
  /** Finding of a check. */
  detail?: string;
  refusal?: Refusal;
}

type Entry = Omit<StepResult, keyof Money>;

const MESSAGES: Record<Reason, string> = {
  authorization: "A required party did not sign, so the contract moves nobody's money.",
  fee: "This account cannot pay the network fee, so nothing was sent.",
  NotAllowed: "This account is not allowed to do this.",
  BadState: "The order or the round is not in a state that allows this action.",
  TooEarly: "Too early: the date that permits this action has not been reached.",
  TooLate: "Too late: the deadline for this action has passed.",
  BadAmount: "This amount is not accepted.",
  NotMember: "This account is not a member of the circle.",
  Frozen: "These funds or debts are held by a clearing round in progress.",
  Insolvent: "This settlement would leave a participant unable to pay.",
  NotBetter: "Another proposal already settles at least as much.",
};

export interface Report {
  id: string;
  group: string;
  title: string;
  explanation: string;
  expected: string;
  obtained: string;
  status: "passed" | "failed" | "running";
  contracts: Record<string, string>;
  accounts: Record<string, string>;
  /** The money before the first step. Absent if the setup did not complete. */
  start?: Money;
  /** Steps and refusals, in order, with the money after each. */
  results: StepResult[];
  notes: string[];
}

/** What the scenario definitions see of the current circle. */
export interface Run {
  chain: Chain;
  now(): number;
  /** Default delays, in seconds. */
  pace: { deadline: number; window: number };
  address(role: string): string;
  read(target: Target, fn: string, args?: object): Promise<any>;
  /** Calls and refusals already played, with their transaction. */
  results: StepResult[];
  /** Values kept from one step to the next (order numbers and terms). */
  saved: Record<string, any>;
  order(name: string): Promise<any>;
}

export class Session implements Run {
  readonly scenario: Scenario;
  readonly chain: Chain;
  readonly saved: Record<string, any> = {};
  readonly contracts: Record<string, string> = {};
  readonly results: StepResult[] = [];
  position = 0;
  status: Report["status"] = "running";
  error?: string;
  start?: Money;
  readonly stepByStep: boolean;
  private busy = false;
  private settingUp?: Promise<void>;

  private deployment: Deployment;
  private keys = new Map<string, Keypair>();
  private targets: Partial<Record<Target, Deployed>> = {};
  private specs!: Record<Target, contract.Spec>;
  private ready = false;
  private journal: Record<string, Sending> = {};
  private options: SessionOptions;

  constructor(scenario: Scenario, deployment: Deployment, options: SessionOptions = {}) {
    this.scenario = scenario;
    this.deployment = deployment;
    this.options = options;
    this.chain = options.chain ?? new Chain(deployment.rpcUrl);
    const state = options.state;
    this.stepByStep = state?.stepByStep ?? options.stepByStep ?? false;
    for (const key of ["manager", "issuer", ...scenario.roles.map((r) => r.key)]) {
      if (state && !state.secrets[key]) throw new Error("this saved run does not match the scenario any more: start over with a new run");
      this.keys.set(key, state ? Keypair.fromSecret(state.secrets[key]!) : Keypair.random());
    }
    if (!state) return;
    Object.assign(this.saved, unpack(state.saved));
    Object.assign(this.contracts, state.contracts);
    this.results.push(...state.results);
    this.position = state.position;
    this.status = state.status === "failed" ? "running" : state.status;
    this.start = state.start;
    this.journal = { ...state.journal };
    this.restored = state.ready;
  }

  private restored = false;

  serialize(): SessionState {
    return {
      id: this.scenario.id,
      secrets: Object.fromEntries([...this.keys].map(([role, k]) => [role, k.secret()])),
      position: this.position,
      saved: pack(this.saved),
      contracts: { ...this.contracts },
      results: [...this.results],
      start: this.start,
      stepByStep: this.stepByStep,
      ready: this.ready || this.restored,
      status: this.status,
      journal: { ...this.journal },
    };
  }

  private entry(key: string): Journal {
    return {
      get: () => this.journal[key],
      set: (record) => {
        this.journal[key] = record;
        this.options.onChange?.();
        const index = parseInt(key, 10);
        if (!Number.isNaN(index)) this.options.onSent?.(index, record.hash);
      },
    };
  }

  get steps() {
    return this.scenario.steps;
  }
  get done() {
    return this.position >= this.steps.length;
  }
  now() {
    return this.chain.now();
  }

  /** Lengthening of the commerce delays and of the round window, step by step. */
  get pace() {
    const pace = this.basePace;
    return { ...pace, window: Math.max(pace.window, this.scenario.window ?? 0) };
  }
  private get basePace() {
    if (!this.stepByStep) return { deadline: 180, window: 30 };
    const waits = this.steps.filter((s) => s.wait);
    if (!waits.length) return { deadline: 1_800, window: 300 };
    // Some steps wait for a deadline: leave time to read without making it endless.
    const grace = waits.some((s) => s.wait!.why === "grace period");
    return { deadline: 300, window: grace ? 30 : 90 };
  }
  key(role: string) {
    const key = this.keys.get(role);
    if (!key) throw new Error(`unknown role ${role}`);
    return key;
  }
  address(role: string) {
    return this.key(role).publicKey();
  }
  /** Public addresses only: secrets never leave the engine. */
  get accounts() {
    return Object.fromEntries([...this.keys].map(([role, k]) => [role, k.publicKey()]));
  }
  private target(t: Target) {
    const target = this.targets[t];
    if (!target) throw new Error(`call setup() first (${t} is not deployed)`);
    return target;
  }
  read(target: Target, fn: string, args: object = {}) {
    return this.chain.view(this.target(target), fn, args);
  }
  order(name: string) {
    return this.read("commerce", "order", { id: this.saved[name].id });
  }

  /** Gives a role to an account brought from outside, for a role that holds nothing and has not signed yet. */
  useAccount(role: string, key: Keypair) {
    this.key(role); // refuses an unknown role
    this.keys.set(role, key);
  }

  /** Creates the accounts, the test currency and a private circle. About a minute. */
  setup(onProgress: (message: string) => void = () => {}): Promise<void> {
    if (this.ready) return Promise.resolve();
    // Asked twice at once: the second call waits for the first instead of creating again.
    this.settingUp ??= this.prepare(onProgress).finally(() => {
      this.settingUp = undefined;
    });
    return this.settingUp;
  }

  private async prepare(onProgress: (message: string) => void) {
    const chain = this.chain;
    await chain.sync();
    const { wasm } = this.deployment;
    const manager = this.key("manager");
    const issuer = this.key("issuer");
    const roles = this.scenario.roles;
    const issuerRole: Role = { key: "issuer", label: "", member: false, funds: 0 };
    if (!this.restored && !(await chain.exists(manager.publicKey()))) {
      onProgress("Creating test accounts");
      // The manager funds the others: a single external funding per session.
      const needed = [issuerRole, ...roles].reduce((total, r) => total + (r.broke ? 1 : (r.xlm ?? ROLE_XLM)), 30);
      await (this.options.fund ? this.options.fund(manager.publicKey(), needed) : chain.fund(manager.publicKey()));
    }
    await this.payCodeRent(onProgress);
    this.specs = { core: await chain.spec(wasm.core), commerce: await chain.spec(wasm.commerce) };
    const target = (t: Target, id: string) => (this.targets[t] = { id, spec: this.specs[t] });
    if (this.restored) {
      if (!(await chain.contractExists(this.contracts.core!))) {
        throw new Error("the Stellar test network was reset: this run is no longer on it, start over with a new run");
      }
      target("core", this.contracts.core!);
      if (this.contracts.commerce) target("commerce", this.contracts.commerce);
      this.ready = true;
      return;
    }

    onProgress("Creating test accounts");
    const asset = new Asset("EURT", issuer.publicKey());
    await this.createAccounts([issuerRole], asset, "setup:issuer");
    for (let i = 0; i < roles.length; i += 16) await this.createAccounts(roles.slice(i, i + 16), asset, `setup:accounts:${i}`);

    onProgress("Deploying the test currency and a private circle");
    const token = asset.contractId(PASSPHRASE);
    const contractOf = (from: Keypair, wasmHash: string, spec: contract.Spec, args: object, key: string) =>
      chain.deployed(from, Operation.createCustomContract({
        address: new Address(from.publicKey()),
        wasmHash: bytes(wasmHash) as any,
        constructorArgs: spec.funcArgsToScVals("__constructor", args),
      }), this.entry(key));
    const config = {
      token, convention: CONVENTION, window: BigInt(this.pace.window), min_gap: 1n, max_members: 16, max_lines: 8, quota: 8,
      ttl_rounds: 12, score_base: 4, age_cap: 12, min_amount: amount(1), max_amount: amount(100_000),
      grace: BigInt(this.pace.window + 10), guarantee_cap: amount(5_000),
    };
    const [, core] = await together([
      chain.send(issuer, () => Operation.createStellarAssetContract({ asset }), [], this.entry("setup:token")),
      contractOf(manager, wasm.core, this.specs.core, { admin: manager.publicKey(), config }, "setup:core"),
    ] as const);
    target("core", core.id);
    Object.assign(this.contracts, { core: core.id, token });

    const members = roles.filter((r) => r.member).map((r) => r.key);
    onProgress(`Enrolling ${members.length} members`);
    const commerce = async () => {
      if (!this.scenario.commerce) return;
      const deployed = await contractOf(issuer, wasm.commerce, this.specs.commerce, { core: core.id }, "setup:commerce");
      target("commerce", deployed.id);
      this.contracts.commerce = deployed.id;
    };
    const enrol = (source: Keypair, fn: string, args: object, key: string) =>
      chain.invoke(source, this.target("core"), fn, args, [], this.entry(key));
    const invitations = async () => {
      for (const m of members) await enrol(manager, "invite", { member: this.address(m) }, `setup:invite:${m}`);
    };
    await together([commerce(), invitations()]);
    if (this.scenario.commerce) await enrol(manager, "set_commerce", { commerce: this.contracts.commerce! }, "setup:link");
    await together(
      members.map((m) => enrol(this.key(m), "join", { member: this.address(m), convention: CONVENTION }, `setup:join:${m}`)),
    );
    this.start = await this.money();
    this.ready = true;
    this.options.onChange?.();
  }

  /**
   * The contract code rent is paid before any deployment: otherwise the first caller,
   * weeks later, would owe hundreds of XLM that a replay account does not have.
   */
  private async payCodeRent(onProgress: (message: string) => void) {
    const chain = this.chain;
    const hashes = [this.deployment.wasm.core, this.deployment.wasm.commerce];
    if (!(await chain.codeNeedsRent(hashes))) return;
    onProgress("Paying the storage rent of the contracts");
    // A manager funded by Friendbot can afford it; otherwise a dedicated account.
    let payer = this.key("manager");
    if (this.options.fund || this.restored) {
      payer = Keypair.random();
      await chain.fund(payer.publicKey());
    }
    await chain.keepCode(payer, hashes);
  }

  /** A single classic transaction: creation, trustline and EURT endowment. */
  private async createAccounts(roles: Role[], asset: Asset, key: string) {
    const manager = this.key("manager");
    const holders = roles.filter((r) => r.funds > 0);
    const operations = [
      ...roles.map((r) =>
        Operation.createAccount({ destination: this.address(r.key), startingBalance: String(r.broke ? 1 : (r.xlm ?? ROLE_XLM)) }),
      ),
      ...holders.flatMap((r) => [
        Operation.changeTrust({ asset, source: this.address(r.key) }),
        Operation.payment({ destination: this.address(r.key), asset, amount: String(r.funds), source: this.address("issuer") }),
      ]),
    ];
    const signers = holders.length ? [...holders.map((r) => this.key(r.key)), this.key("issuer")] : [];
    await this.chain.sendMany(manager, operations, signers, this.entry(key));
  }

  /** (Chain) date before which the next step waits; nothing if it can go. */
  async readyAt(): Promise<number | null> {
    const step = this.steps[this.position];
    if (!step?.wait) return null;
    return (await step.wait.until(this)) + MARGIN;
  }

  /** Seconds still to wait before the next step. */
  async waiting() {
    const at = await this.readyAt();
    return at === null ? 0 : Math.max(0, at - this.now());
  }

  /** Executes a step; waits first if needed. */
  async next(onWait: (seconds: number, why: string) => void = () => {}): Promise<StepResult[]> {
    if (this.busy) throw new Error("a step is already running in this session");
    this.busy = true;
    try {
      if (!this.ready) await this.setup();
      if (this.done) {
        // The last step went through but its final check could not be read: read it now.
        if (this.status !== "passed") await this.finish();
        return [];
      }
      const step = this.steps[this.position]!;
      const seconds = await this.waiting();
      if (seconds > 0) {
        onWait(seconds, step.wait!.why);
        await sleep(seconds);
      }
      const before = this.results.at(-1) ?? this.start!;
      const entries = await this.play(step, this.position);
      // Calls launched together: the money is read back once, after the last one.
      const money = await this.money();
      if (step.kind === "refused" && funds(money) !== funds(before)) {
        throw new Error(`money moved although "${step.label}" was refused: ${funds(before)} then ${funds(money)}`);
      }
      const results = entries.map((entry) => ({ ...entry, ...money }));
      this.results.push(...results);
      this.error = undefined;
      this.position++;
      if (this.done) await this.finish();
      else this.options.onChange?.();
      return results;
    } catch (e) {
      // Network outage: unknown; calling next() again resumes the same step without sending twice.
      this.status = e instanceof NetworkError ? "running" : "failed";
      this.error = (e as Error).message;
      throw e;
    } finally {
      this.busy = false;
    }
  }

  private async finish() {
    await this.checkBalances();
    this.status = "passed";
    this.error = undefined;
    this.options.onChange?.();
  }

  /**
   * (Chain date, unix seconds) after which the next step would be refused as "TooLate";
   * null if it does not expire.
   */
  async expiresAt(): Promise<number | null> {
    const step = this.steps[this.position];
    if (!step || !this.ready) return null;
    const dates = await Promise.all((step.kind === "group" ? step.steps : [step]).map((s) => this.expiry(s)));
    const known = dates.filter((d): d is number => d !== null);
    return known.length ? Math.min(...known) : null;
  }

  private async expiry(step: Step): Promise<number | null> {
    if (step.kind !== "call") return null;
    if (step.contract === "core") {
      return step.fn === "propose" ? Number((await this.read("core", "round")).window_end) : null;
    }
    // The terms of the proposals are built at send time: they do not expire before.
    const timed = ["sign_order", "sign_plan", "declare_delivery", "validate", "reserve", "reject", "contest", "extend", "lift", "flag_defect", "clear_defect", "check_in", "raise_cap"];
    if (!timed.includes(step.fn)) return null;
    const args: any = await step.args(this);
    const id = args.id ?? args.ids?.[0];
    if (id === undefined) return null;
    if (step.fn === "check_in" || step.fn === "raise_cap") return Number((await this.read("commerce", "stream", { id })).terms.until);
    const order = await this.read("commerce", "order", { id });
    const t = order.terms;
    switch (step.fn) {
      case "sign_order":
      case "sign_plan":
        return Number(t.offer_until);
      case "declare_delivery":
        return Number(t.end_limit);
      case "flag_defect":
        return Number(order.held_until);
      case "clear_defect":
        return Number(order.defect_until);
      default: {
        const state = order.state.tag ?? order.state;
        if (state === "Validated") return Number(order.validated_at) + Number(t.contest_delay);
        return state === "Declared" || state === "Blocked" ? Number(order.resolve_at) : null;
      }
    }
  }

  async runAll(onStep: (result: StepResult) => void = () => {}, onWait?: (seconds: number, why: string) => void) {
    await this.setup();
    while (!this.done || this.status !== "passed") for (const r of await this.next(onWait)) onStep(r);
    return this.report();
  }

  /** Plays a step; a refusal that escapes says which contract it came from. */
  private async play(step: Step, index: number, key = String(index)): Promise<Entry[]> {
    try {
      return await this.perform(step, index, key);
    } catch (e) {
      if (e instanceof ContractError) e.contract ??= step.kind === "keeper" ? "commerce" : "contract" in step ? step.contract : undefined;
      throw e;
    }
  }

  private async perform(step: Step, index: number, key: string): Promise<Entry[]> {
    const chain = this.chain;
    const base = { index, label: step.label };
    switch (step.kind) {
      case "pause":
        await sleep(step.seconds);
        return [{ ...base, kind: "checked" }];
      case "check":
        return [{ ...base, kind: "checked", detail: (await step.verify(this)) || undefined }];
      case "group": {
        return (await together(step.steps.map((s, i) => this.play(s, index, `${index}.${i}`)))).flat();
      }
      case "keeper": {
        const ids = step.orders.map((name) => String(this.saved[name].id));
        const done: Awaited<ReturnType<typeof keep>> = [];
        // The chain clock may lag by a few seconds: the bot goes again.
        for (let attempt = 1; done.length < ids.length && attempt <= 5; attempt++) {
          if (attempt > 1) await sleep(5);
          const left = ids.filter((id) => !done.some((d) => d.id === id));
          done.push(...(await keep(chain, this.key(step.by), this.target("commerce"), left, (id) => this.entry(`${key}:${id}`))));
        }
        if (done.length !== ids.length) throw new Error(`keeper: ${done.length} calls instead of ${ids.length}`);
        return done.map((d) => ({ ...base, label: `${step.label} (${d.reason})`, role: step.by, kind: "done" as const, contract: "commerce" as const, fn: "execute", tx: d.tx, url: txUrl(d.tx) }));
      }
      case "call": {
        const target = this.target(step.contract);
        const sent = ({ value, tx }: { value: any; tx: string }): Entry[] => {
          if (step.save) this.saved[step.save] = { ...this.saved[step.save], id: value };
          return [{ ...base, role: step.by, kind: "done", contract: step.contract, fn: step.fn, tx, url: txUrl(tx) }];
        };
        // Resumption: a send that already succeeded is neither recomputed nor redone.
        const already = await chain.settled(this.journal[key]);
        if (already) return sent(chain.decode(target, step.fn, already));
        // The chain clock may lag by a few seconds on a deadline.
        for (let attempt = 1; ; attempt++) {
          try {
            const signers = [...this.keys.values()].filter((k) => k !== this.key(step.by));
            return sent(await chain.invoke(this.key(step.by), target, step.fn, await step.args(this), signers, this.entry(key)));
          } catch (e) {
            const early = e instanceof ContractError && e.code === ERRORS[step.contract].TooEarly;
            if (!early || !step.wait || attempt >= 5) throw e;
            await sleep(5);
          }
        }
      }
      case "refused": {
        const args = await step.args(this);
        const source = this.key(step.by);
        const target = this.target(step.contract);
        const code = ERRORS[step.contract][step.reason as ContractReason];
        const refused = (tx?: string): Entry[] => [
          {
            ...base, role: step.by, kind: "refused", contract: step.contract, fn: step.fn, tx, url: tx ? txUrl(tx) : undefined,
            refusal: { error: step.reason, code, message: MESSAGES[step.reason], onChain: !!tx },
          },
        ];
        if (step.reason === "authorization") {
          const missing = step.missing ? this.address(step.missing) : undefined;
          return refused(await chain.invokeAlone(source, target, step.fn, args, this.entry(key), missing));
        }
        try {
          await chain.invoke(source, target, step.fn, args);
        } catch (e) {
          if (step.reason === "fee" && e instanceof FeeError) return refused();
          if (e instanceof ContractError && e.code === code) return refused();
          throw e;
        }
        throw new Error(`should have been refused: ${step.label}`);
      }
    }
  }

  /** The circle's money, read back from the chain. */
  async money(): Promise<Money> {
    const chain = this.chain;
    const asset = new Asset("EURT", this.address("issuer"));
    const roles = this.scenario.roles;
    const holders = roles.filter((r) => r.funds > 0);
    const issued = holders.reduce((t, r) => t + amount(r.funds), 0n);
    // The balances come from separate reads, and one server can lag a ledger behind another: a
    // total that does not add up is read again before it is called a loss.
    let read;
    for (let attempt = 1; ; attempt++) {
      const [members, fund, debts, held, wallets] = await Promise.all([
        this.read("core", "members") as Promise<any[]>,
        this.read("core", "fund"),
        this.read("core", "debts") as Promise<any[]>,
        chain.contractBalance(this.contracts.core!, asset),
        Promise.all(holders.map((r) => chain.walletBalance(this.address(r.key), asset))),
      ]);
      const total = held + wallets.reduce((t, w) => t + w, 0n);
      if (total === issued) {
        read = { members, fund, debts, held, wallets };
        break;
      }
      if (attempt === 5) throw new Error(`money not conserved: ${human(total)} instead of ${human(issued)}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
    const { members, fund, debts, held, wallets } = read;
    // A debt designates its parties by their slot in the circle.
    const byAddress = new Map([...this.keys].map(([role, k]) => [k.publicKey(), role]));
    const roleAt = (slot: number) => byAddress.get(members[slot]?.[0]) ?? String(slot);
    const byMember = new Map(members.map((m) => [m[0], m[1] as bigint]));
    const pot = BigInt(fund[0]);
    const locked = held - members.reduce((t, m) => t + BigInt(m[1]), 0n) - pot;
    return {
      at: new Date(chain.now() * 1000).toISOString(),
      balances: Object.fromEntries(roles.filter((r) => r.member).map((r) => [r.key, human(byMember.get(this.address(r.key)) ?? 0n)])),
      wallets: Object.fromEntries(holders.map((r, i) => [r.key, human(wallets[i]!)])),
      locked: human(locked),
      fund: human(pot),
      debts: debts.map((d) => ({ debtor: roleAt(d.debtor), creditor: roleAt(d.creditor), amount: human(d.amount) })),
    };
  }

  /** Internal core balances, in EURT units, of the scenario members. */
  async balances(): Promise<Record<string, number>> {
    const members: any[] = await this.read("core", "members");
    const byAddress = new Map(members.map((m) => [m[0], human(m[1])]));
    return Object.fromEntries(
      this.scenario.roles.filter((r) => r.member).map((r) => [r.key, byAddress.get(this.address(r.key)) ?? 0]),
    );
  }

  /** The final state, read back from the chain, against what the scenario expects. */
  private async checkBalances() {
    const actual = await this.balances();
    const { balances, end, roles } = this.scenario;
    // With `end` and written balances, every absent member must finish at 0.
    const members = end && Object.keys(balances).length ? roles.filter((r) => r.member).map((r) => r.key) : Object.keys(balances);
    for (const role of members) {
      const expected = balances[role] ?? 0;
      if (actual[role] !== expected) throw new Error(`${role} balance: expected ${expected}, got ${actual[role]}`);
    }
    if (!end) return;
    const money = await this.money();
    const found = { locked: money.locked, fund: money.fund, debts: money.debts.length };
    for (const [what, value] of Object.entries(found)) {
      const expected = end[what as keyof typeof found] ?? 0;
      if (value !== expected) throw new Error(`${what}: expected ${expected}, got ${value}`);
    }
  }

  report(): Report {
    const s = this.scenario;
    const refusals = this.results.filter((r) => r.kind === "refused").length;
    const notes = this.results.filter((r) => r.kind === "checked" && r.detail).map((r) => r.detail!);
    // What is obtained is what was read back from the chain, never a copy of the expectation.
    const last = this.results.at(-1);
    const credited = Object.entries(last?.balances ?? {}).map(([role, value]) => `${role} ${value}`).join(", ");
    const held = [
      last?.locked ? `; ${last.locked} still held` : "",
      last?.fund ? `; ${last.fund} in the guarantee fund` : "",
      last?.debts.length ? `; ${last.debts.length} invoice(s) still open` : "",
    ].join("");
    const obtained =
      this.status === "passed"
        ? [`balances: ${credited}${held}`, ...notes, ...(refusals ? [`${refusals} refusal(s) as expected`] : [])].join("; ")
        : (this.error ?? "not finished").slice(0, 600);
    return {
      id: s.id, group: s.group, title: s.title, explanation: s.explanation, expected: s.expected, obtained,
      status: this.status, contracts: { ...this.contracts }, accounts: this.accounts,
      start: this.start, results: [...this.results], notes,
    };
  }
}

/**
 * Like Promise.all, but all are waited for, even after a failure: nothing keeps sending behind
 * the caller's back. A refusal weighs more than an outage: trying again will not heal it.
 */
async function together<T extends readonly unknown[] | []>(promises: T): Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }> {
  const all = await Promise.allSettled(promises as readonly unknown[]);
  const failures = all.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));
  if (failures.length) throw failures.find((e) => !(e instanceof NetworkError)) ?? failures[0];
  return all.map((r) => (r as PromiseFulfilledResult<unknown>).value) as any;
}

/** All the money of a read, without its time: two equal reads, nothing has moved. */
const funds = (m: Money) => JSON.stringify([m.balances, m.wallets, m.locked, m.fund, m.debts]);

function bytes(hex: string) {
  return Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));
}
