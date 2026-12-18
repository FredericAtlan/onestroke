// Pay-by-time (C1 to C6).
import { amount, human, reference, type Run } from "../session.ts";
import type { Scenario, Step, Wait } from "../types.ts";
import { ARTISAN, OWNER, ROBOTS, SECOND_ARTISAN, STRANGER, balances, byId, call, check, expect, id, pause, refused } from "./steps.ts";

const RATE = 5; // EURT per second
const robot = ROBOTS[0]!;
const list: Scenario[] = [];
const time = (s: Omit<Scenario, "group" | "commerce">) => list.push({ group: "C", commerce: true, end: {}, ...s });

const read = (r: Run, name: string) => r.read("commerce", "stream", { id: id(r, name) });
const open = (name: string, cap: number, window: number, worker = "artisan", maxPause = 600) =>
  call("owner", "open_stream", (r) => ({
    terms: {
      worker: r.address(worker), owner: r.address("owner"), cap: amount(cap), rate: amount(RATE), window: BigInt(window),
      max_pause: BigInt(maxPause), until: BigInt(r.now() + 1_800), retention_bps: 500, retention_delay: 120n, reference: reference(7),
    },
  }), `Owner and artisan open a stream: ${cap} locked, ${RATE} per second`, { save: name });
const checkIn = (name: string, worker = "artisan") => call(worker, "check_in", byId(name), `${worker === "artisan" ? "Artisan" : "Second artisan"} checks in`);
const stop = (name: string, who = "owner", wait?: Wait) =>
  call(who, "stop", (r) => ({ id: id(r, name), who: r.address(who) }), `${who === "owner" ? "Owner" : "Artisan"} stops the stream`, { wait });
const covered = (name: string, seconds: number): Wait => ({ seconds, why: "end of the last check-in window", until: async (r) => Number((await read(r, name)).covered_until) });
const release = (name: string) =>
  call(robot.key, "execute", byId(name), "Third party releases the retention", {
    wait: { seconds: 120, why: "end of the warranty", until: async (r) => Number((await read(r, name)).held_until) },
  });
const earned = (name: string, value: number) =>
  check(`Earned: exactly ${value}`, async (r) => expect("earned", human((await read(r, name)).earned), value));

/**
 * Earned to the artisan, rest to the owner. The amount depends on the instant: it is recomputed
 * separately, from the ledger times of the check-in and of the end of counting (pause or stop).
 */
const splitAtStop = (name: string, cap: number, window: number): Step[] => [
  release(name),
  check("The artisan has what was earned, the owner the rest", async (r) => {
    const value = human((await read(r, name)).earned);
    const at = (fn: string) => r.chain.timeOf(r.results.find((x) => x.kind === "done" && x.fn === fn)!.tx!);
    const paused = r.results.some((x) => x.kind === "done" && x.fn === "pause");
    const [from, to] = await Promise.all([at("check_in"), at(paused ? "pause" : "stop")]);
    const computed = Math.min(Math.min(to - from, window) * RATE, cap);
    expect("earned amount", value, computed);
    if (!(value > 0 && value < cap)) throw new Error(`the stop should leave something to both: ${value} of ${cap}`);
    const members = await r.read("core", "members");
    const of = (who: string) => human(members.find((m: any) => m[0] === r.address(who))[1]);
    expect("artisan balance", of("artisan"), value);
    expect("owner balance", of("owner"), cap - value);
    return `${computed / RATE} paid seconds at ${RATE}: artisan ${value}, owner ${cap - value}`;
  }),
];

const PARTIES = [OWNER, ARTISAN, robot];

time({
  id: "C1", title: "Regular check-ins up to the cap",
  explanation: "Time is paid while check-ins last; 5 % is kept for a warranty.",
  expected: "artisan paid the full 600, retention after the warranty",
  roles: PARTIES, balances: { artisan: 600, owner: 0 },
  steps: [
    open("s", 600, 60), checkIn("s"), pause(30, "Work goes on"), checkIn("s"),
    call("artisan", "withdraw", byId("s"), "Artisan withdraws what is earned, minus retention"),
    pause(30, "Work goes on"), checkIn("s"), pause(30, "Work goes on"), checkIn("s"),
    call(robot.key, "execute", byId("s"), "Cap reached: third party closes the stream", { wait: covered("s", 60) }),
    earned("s", 600), balances({ artisan: 570, owner: 0 }), release("s"),
  ],
});

/** A single check-in, then nothing: exactly one window is paid. */
const oneWindow: Step[] = [open("s", 900, 30), checkIn("s"), stop("s", "owner", covered("s", 30)), earned("s", 150)];

time({
  id: "C2", title: "Artisan stops checking in, owner stops",
  explanation: "One check-in covers one window: that time is paid, not a second more.",
  expected: "artisan paid up to the end of the last window (150), 750 refunded",
  roles: PARTIES, balances: { artisan: 150, owner: 750 },
  steps: [...oneWindow, balances({ artisan: 142.5, owner: 750 }), release("s")],
});

time({
  id: "C3", title: "A second artisan takes over",
  explanation: "After the first one stops, the owner takes back the remaining 750 and a new stream pays another artisan from it.",
  expected: "new stream on the remaining 750: each artisan paid 150, owner gets 600 back",
  roles: [...PARTIES, SECOND_ARTISAN], balances: { artisan: 150, second: 150, owner: 600 },
  steps: [
    ...oneWindow,
    call("owner", "withdraw", (r) => ({ member: r.address("owner"), amount: amount(750) }), "Owner takes back the remaining 750", { contract: "core" }),
    open("next", 750, 30, "second"), checkIn("next", "second"),
    stop("next", "owner", covered("next", 30)), release("s"), release("next"),
  ],
});

time({
  id: "C4", title: "Stopped midway",
  explanation: "The owner stops during a window: what is earned is the artisan's, the rest comes back.",
  expected: "earned amount to the artisan, the rest to the owner",
  roles: PARTIES, balances: {},
  steps: [open("s", 900, 90), checkIn("s"), pause(20, "Work goes on"), stop("s"), ...splitAtStop("s", 900, 90)],
});

time({
  id: "C5", title: "Owner pauses for too long",
  explanation: "Past the allowed pause the artisan can stop himself, with the same split.",
  expected: "artisan stops the stream himself, same split",
  roles: PARTIES, balances: {},
  steps: [
    open("s", 900, 120, "artisan", 20), checkIn("s"), pause(15, "Work goes on"),
    call("owner", "pause", byId("s"), "Owner pauses"),
    check("Time is frozen", async (r) => { r.saved.frozen = (await read(r, "s")).earned; }),
    refused("artisan", "stop", (r) => ({ id: id(r, "s"), who: r.address("artisan") }), "TooEarly", "Artisan stops within the allowed pause"),
    pause(30, "The pause goes on"), stop("s", "artisan"),
    check("Nothing earned during the pause", async (r) => expect("earned", (await read(r, "s")).earned, r.saved.frozen)),
    ...splitAtStop("s", 900, 120),
  ],
});

time({
  id: "C6", title: "Check-in, withdrawal or stop by the wrong person",
  explanation: "Each action belongs to one party.",
  expected: "refused",
  roles: [...PARTIES, STRANGER], balances: {},
  steps: [
    open("s", 600, 90),
    refused("owner", "check_in", byId("s"), "authorization", "Owner checks in instead of the artisan", { missing: "artisan" }),
    checkIn("s"), pause(10, "Work goes on"),
    refused("stranger", "withdraw", byId("s"), "authorization", "A stranger withdraws", { missing: "artisan" }),
    refused("stranger", "stop", (r) => ({ id: id(r, "s"), who: r.address("stranger") }), "NotAllowed", "A stranger stops the stream"),
    refused("artisan", "stop", (r) => ({ id: id(r, "s"), who: r.address("artisan") }), "TooEarly", "Artisan stops without a pause"),
    stop("s"), ...splitAtStop("s", 600, 90),
  ],
});

export default list;
