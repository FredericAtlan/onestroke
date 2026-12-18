// The engine runs here, away from the screen.
import "./network.ts";
import {
  createReplay, getScenario, NetworkError, Session, verify,
  type Scenario,
} from "../../../scripts/lib/index.ts";
import { Keypair } from "@stellar/stellar-sdk";
import { orderOutcome, streamOutcome } from "./outcomes.ts";
import { attemptsFor, attemptStep } from "./attempts.ts";
import { END } from "./model.ts";
import { insert, playedScenario } from "./play.ts";
import { alone, ELSEWHERE } from "./tabs.ts";
import { deployment } from "./recorded.ts";
import type { FromWorker, Inserted, RunSpec, SavedRun, Snapshot, ToWorker } from "./protocol.ts";
import { plain } from "./text.ts";

interface Live {
  id: string;
  key: string;
  spec: RunSpec;
  scenario: Scenario;
  session: Session;
  inserted: Inserted[];
  offStory: boolean;
  busy: boolean;
  /** Counts the actions: a late reading of the dates never overwrites a newer action. */
  turn: number;
  stopped: boolean;
  view: Pick<Snapshot, "phase" | "message" | "hash" | "wait" | "deadline" | "problem" | "runningAll" | "outcomes" | "bot">;
  mine: number[];
}

const post = (message: FromWorker) => self.postMessage(message);
const runs = new Map<string, Live>();

function publish(live: Live) {
  // A run thrown away or replaced says nothing more.
  if (runs.get(live.key) !== live) return;
  const { session } = live;
  const saved: SavedRun = { id: live.id, spec: live.spec, session: session.serialize(), inserted: live.inserted, offStory: live.offStory, mine: live.mine };
  const total = session.steps.filter((s) => s.label !== END).length;
  const report = session.report();
  post({
    type: "snapshot",
    saved,
    snapshot: {
      key: live.key, report, inserted: live.inserted,
      position: Math.min(session.position, total), offStory: live.offStory, mine: live.mine, ...live.view,
    },
  });
}

const update = (live: Live, view: Partial<Live["view"]>) => {
  Object.assign(live.view, view);
  publish(live);
};

function open(key: string, spec: RunSpec, saved?: SavedRun) {
  const known = runs.get(key);
  if (known && JSON.stringify(known.spec) === JSON.stringify(spec)) return publish(known);
  if (known) known.stopped = true;
  const inserted = saved?.inserted ?? [];
  const scenario = playedScenario(spec, inserted);
  const live: Live = {
    id: saved?.id ?? crypto.randomUUID(), key, spec, scenario, inserted: [...inserted], offStory: saved?.offStory ?? false, busy: false, turn: 0, stopped: false, mine: [...(saved?.mine ?? [])],
    view: { phase: "idle" },
    session: new Session(scenario, deployment, {
      stepByStep: true,
      state: saved?.session,
      onSent: (_, hash) => update(live, { hash, phase: "sending" }),
      onChange: () => publish(live),
    }),
  };
  const pending = saved && (saved.session.ready ? saved.session.journal[String(saved.session.position)] : Object.keys(saved.session.journal).length > 0);
  if (pending) live.view.problem = { kind: "network", message: "The page was reloaded while something was on its way." };
  runs.set(key, live);
  publish(live);
}

function problemOf(error: unknown): NonNullable<Snapshot["problem"]> {
  const message = (error as Error).message ?? String(error);
  if (error instanceof NetworkError) {
    // The engine words are for developers; the screen only says what happened.
    return { kind: "network", message: /Friendbot/.test(message) ? "The test network refused to create new accounts. Wait a minute." : "The test network is not answering." };
  }
  if (/contract error #(5|6)\b/.test(message)) return { kind: "expired", message: "The date for this action has passed." };
  return { kind: "failed", message: plain(message.split("\n")[0]!.slice(0, 200)) };
}

async function prepare(live: Live) {
  if (live.session.start) return live.session.setup();
  update(live, { phase: "preparing", message: "Creating test accounts" });
  await live.session.setup((message) => update(live, { message: plain(message) }));
}

/** Every order still open, with the date that changes something if everyone stays still. */
async function outcomesOf(live: Live): Promise<NonNullable<Snapshot["outcomes"]>> {
  const { session, scenario } = live;
  if (!scenario.commerce || scenario.group === "C" || !session.start) return [];
  const ids = Object.values(session.saved).flatMap((v: any) => (typeof v?.id === "bigint" ? [v.id] : Array.isArray(v?.id) ? v.id : []));
  const found: NonNullable<Snapshot["outcomes"]> = [];
  for (const id of [...new Set<bigint>(ids)].slice(-6)) {
    // Orders and continuous contracts share their numbers: ask for one, then for the other.
    const next = await session.read("commerce", "order", { id }).then(orderOutcome)
      .catch(() => session.read("commerce", "stream", { id }).then(streamOutcome))
      .catch(() => undefined);
    if (next && next[0] > session.now()) found.push({ id: String(id), at: Math.round(Date.now() / 1000) + next[0] - session.now(), text: next[1] });
  }
  return found.sort((a, b) => a.at - b.at);
}

/** The next step, when it is a public `execute` that an account with no rights would send. */
function botStep(live: Live) {
  const { session } = live;
  const step = session.steps[session.position];
  if (!step || !(step.kind === "keeper" || (step.kind === "call" && step.fn === "execute"))) return;
  const role = live.scenario.roles.find((r) => r.key === step.by);
  // The visitor's account takes this role for good: only a role that holds nothing and has not signed yet.
  if (!role || role.member || role.funds > 0 || role.broke || session.results.some((r) => r.role === step.by)) return;
  return step;
}

async function settle(live: Live) {
  const turn = live.turn;
  const outcomes = await outcomesOf(live).catch(() => []);
  let bot: Snapshot["bot"];
  if (!live.offStory && botStep(live)) {
    const at = await live.session.readyAt().catch(() => undefined);
    if (at !== undefined) bot = { at: Math.round(Date.now() / 1000) + (at === null ? 0 : at - live.session.now()) };
  }
  if (turn !== live.turn) return;
  update(live, { outcomes, deadline: outcomes[0], bot });
}

/** "Be the bot": a brand new account, funded just now, makes the call instead of the timer. */
const beTheBot = (live: Live) =>
  exclusive(live, async () => {
    const step = botStep(live);
    if (!step || !("by" in step)) return;
    await prepare(live);
    const { session } = live;
    const you = Keypair.random();
    update(live, { phase: "sending", message: "Creating your own account" });
    await session.chain.fund(you.publicKey());
    (session as unknown as { keys: Map<string, Keypair> }).keys.set(step.by, you);
    const at = session.position;
    // Kept before sending, so that a resumed step is still yours.
    live.mine.push(at);
    await session.next((seconds, why) => update(live, { phase: "waiting", wait: { until: Date.now() / 1000 + seconds, why } }));
    publish(live);
  });

async function exclusive(live: Live, task: () => Promise<void>) {
  if (live.busy) return;
  live.busy = true;
  live.turn++;
  live.stopped = false;
  update(live, { problem: undefined, hash: undefined, deadline: undefined, outcomes: undefined, bot: undefined, phase: "sending" });
  try {
    if (!(await alone(live.id, task))) {
      live.busy = false;
      return update(live, { phase: "idle", wait: undefined, message: undefined, runningAll: false, problem: { kind: "refused", message: ELSEWHERE } });
    }
    // Free before the dates are read: the button on screen is live again, so the click must count.
    live.busy = false;
    update(live, { phase: "idle", wait: undefined, message: undefined, runningAll: false });
    await settle(live);
  } catch (error) {
    live.busy = false;
    update(live, { phase: "idle", wait: undefined, message: undefined, runningAll: false, problem: problemOf(error) });
  }
}

const advance = (live: Live, all: boolean) =>
  exclusive(live, async () => {
    update(live, { runningAll: all });
    await prepare(live);
    const { session } = live;
    do {
      if (session.done) break;
      update(live, { phase: "sending", wait: undefined, message: undefined });
      const expires = await session.expiresAt();
      if (expires !== null && session.now() > expires) throw new Error("contract error #5: too late");
      await session.next((seconds, why) => update(live, { phase: "waiting", wait: { until: Date.now() / 1000 + seconds, why } }));
      publish(live);
    } while (all && !live.stopped);
  });

/** Accounts made ahead of the first action, so that nobody waits after deciding to play. */
const prepareAhead = (live: Live) => {
  // Accounts that exist already leave the screen as it is; the answer only frees the button.
  if (live.session.start) {
    update(live, {});
    // After a reload, the dates are read again from the chain.
    return live.busy ? undefined : void live.session.setup().then(() => (live.busy ? undefined : settle(live))).catch(() => {});
  }
  return exclusive(live, async () => {
    await prepare(live);
    live.view.hash = undefined;
  });
};

/** Refusal codes of the contracts that the engine knows by name. */
const REASONS: Record<"core" | "commerce", Record<number, string>> = {
  commerce: { 2: "NotAllowed", 3: "BadState", 4: "TooEarly", 5: "TooLate", 8: "BadAmount" },
  core: { 2: "NotMember", 3: "NotAllowed", 4: "BadState", 5: "TooEarly", 6: "TooLate", 10: "Frozen", 14: "Insolvent", 15: "NotBetter", 16: "BadAmount" },
};
const OTHER: Record<"core" | "commerce", Record<number, string>> = {
  commerce: { 6: "These terms are not accepted.", 7: "The amount signed no longer matches what is held." },
  core: { 9: "There is not enough money on this account.", 11: "A funded advance must be repaid first.", 18: "This member is suspended." },
};

const attempt = (live: Live, attemptId: string) =>
  exclusive(live, async () => {
    const chosen = attemptsFor(live.scenario).find((a) => a.id === attemptId);
    if (!chosen) return;
    await prepare(live);
    const { session, scenario } = live;
    const at = session.position;
    const length = scenario.steps.length;
    const status = session.status;
    const remove = () => {
      scenario.steps.splice(at, scenario.steps.length - length);
      session.status = status;
    };
    let reason: string | undefined;
    for (let pass = 0; pass < 2; pass++) {
      const asRefusal = chosen.kind === "cheat" || !!reason;
      insert(scenario, at, attemptStep(chosen, asRefusal, reason as never));
      live.inserted.push({ at, attempt: chosen.id, reason });
      try {
        await session.next();
        if (!asRefusal) live.offStory = true;
        return;
      } catch (error) {
        // Network trouble: keep the step, "Check again" resumes it without sending twice.
        if (error instanceof NetworkError) throw error;
        remove();
        live.inserted.pop();
        const message = (error as Error).message;
        const code = Number(message.match(/contract error #(\d+)/)?.[1]);
        reason = REASONS[chosen.contract][code];
        if (reason && pass === 0) continue;
        const why = (chosen.id === "steal-balance" && code === 9 ? "Nothing to take yet: the contract looks at the balance first. Try again once money is in." : undefined)
          ?? OTHER[chosen.contract][code]
          ?? (message.startsWith("There is nothing") ? message : undefined)
          ?? (/no other signature/.test(message) ? "This account is already allowed to do it." : "The contract refused this action.");
        update(live, { problem: { kind: "refused", message: why } });
        return;
      }
    }
  });

let replay: ReturnType<typeof createReplay> | undefined;

async function startReplay(id: string, state?: string) {
  if (!(await alone(id, () => playReplay(state)))) post({ type: "replay-end", error: "This replay is running in another tab." });
}

async function playReplay(state?: string) {
  if (replay) return;
  try {
    replay = createReplay(deployment, {
      state,
      onState: (text) => post({ type: "replay-state", state: text }),
      onEvent: (event) => {
        const id = event.id;
        if (event.type === "scenario-start") post({ type: "replay-scenario", id, progress: { position: 0, total: getScenario(id).steps.length } });
        else if (event.type === "step") post({ type: "replay-scenario", id, progress: { position: event.position, total: event.total } });
        else if (event.type === "wait") post({ type: "replay-scenario", id, progress: { position: -1, total: -1, wait: { until: Date.now() / 1000 + event.seconds, why: event.why } } });
        else post({ type: "replay-scenario", id, report: event.report });
      },
    });
    const summary = await replay.run();
    post({ type: "replay-end", summary: { ...summary, reports: [] } });
  } catch (error) {
    post({ type: "replay-end", error: (error as Error).message });
  } finally {
    replay = undefined;
  }
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  switch (data.type) {
    case "open": return open(data.key, data.spec, data.saved);
    case "replay": return void startReplay(data.id, data.state);
    case "replay-stop": return replay?.stop();
    case "verify":
      return void verify(data.report).then(
        (results) => post({ type: "verified", request: data.request, results }),
        (error) => post({ type: "verified", request: data.request, error: (error as Error).message }),
      );
    case "drop": {
      const gone = runs.get(data.key);
      if (gone) gone.stopped = true;
      return void runs.delete(data.key);
    }
    default: {
      const live = runs.get(data.key);
      if (!live) return;
      if (data.type === "stop") live.stopped = true;
      else if (data.type === "advance") void advance(live, data.all);
      else if (data.type === "prepare") void prepareAhead(live);
      else if (data.type === "bot") void beTheBot(live);
      else void attempt(live, data.attempt);
    }
  }
};
