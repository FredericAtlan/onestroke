// The money scene: characters, the safe, the debts, and everything that moves between them.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  clearedDebts, flowsBetween, money, signed, totalOf, FUND, SAFE,
  type Debt, type Flow, type Frame, type Scene,
} from "../../bridge/index.ts";
import { Counter, reducedMotion } from "../ui.tsx";
import { Avatar } from "./Avatar.tsx";
import { curve, layoutOf, type Layout, type Point } from "./layout.ts";

export interface StageEvent {
  /** Changes each time another step is shown. */
  key: string;
  /** True when this step directly follows the one shown before: only then does money fly. */
  forward: boolean;
  signers: string[];
  refused?: boolean;
  checked?: boolean;
}

interface Moment {
  flows: Flow[];
  cleared: Debt[];
  /** Debt that disappeared in this step. */
  cancelled: number;
  deltas: Record<string, number>;
  moved: Record<string, number>;
  id: number;
}

const still: Moment = { flows: [], cleared: [], cancelled: 0, deltas: {}, moved: {}, id: 0 };

function momentOf(before: Frame | undefined, after: Frame | undefined, forward: boolean, id: number): Moment {
  if (!before || !after) return { ...still, id };
  const deltas: Record<string, number> = {};
  const moved: Record<string, number> = {};
  for (const [key, h] of Object.entries(after.holdings)) {
    const prior = before.holdings[key];
    if (!prior) continue;
    if (Math.abs(h.total - prior.total) > 1e-6) deltas[key] = h.total - prior.total;
    else if (Math.abs(h.inCircle - prior.inCircle) > 1e-6) moved[key] = h.inCircle - prior.inCircle;
  }
  return { id, deltas, moved, flows: forward ? flowsBetween(before, after) : [], cleared: forward ? clearedDebts(before, after) : [],
    cancelled: forward ? owedIn(before) - owedIn(after) : 0 };
}

/** Height left for the characters so that the stage and its main button show without scrolling. */
function roomFor(field: HTMLElement) {
  const top = field.getBoundingClientRect().top + window.scrollY;
  const phone = window.innerWidth < 720;
  const wide = window.innerWidth >= 940;
  // Caption, then the action bar, then (on a phone) the tab bar.
  const below = phone ? 40 + 74 + 62 : wide ? 46 + 66 + 24 : 46 + 92;
  return window.innerHeight - top - below;
}

export function MoneyStage({ scene, frame, event, note, fit, start, opening, setup, rent }: {
  scene: Scene;
  frame?: Frame;
  event: StageEvent;
  note: string;
  /** Keep the whole stage inside the first screen. */
  fit?: boolean;
  /** The accounts before the story, to show what changed since. */
  start?: Frame;
  opening?: boolean;
  /** Stage of the preparation of the accounts, while it lasts. */
  setup?: number;
  /** The preparation is paying the storage rent of the contracts. */
  rent?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [{ width, budget }, setSize] = useState<{ width: number; budget?: number }>({ width: 0 });
  useLayoutEffect(() => {
    const node = box.current!;
    const measure = () => setSize((s) => {
      const next = { width: node.clientWidth, budget: fit ? roomFor(node) : undefined };
      return next.width === s.width && next.budget === s.budget ? s : next;
    });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [fit]);
  const layout = useMemo(() => layoutOf(scene, width || 360, budget), [scene, width, budget]);

  const previous = useRef<{ key: string; frame?: Frame }>({ key: event.key, frame });
  const [moment, setMoment] = useState<Moment>(still);
  useEffect(() => {
    const before = previous.current;
    previous.current = { key: event.key, frame };
    if (before.key === event.key && before.frame === frame) return;
    setMoment(momentOf(before.frame, frame, event.forward, moment.id + 1));
  }, [event.key, frame]);

  const owed = frame?.debts.reduce((t, d) => t + d.amount, 0) ?? 0;
  const at = (key: string): Point => (key === SAFE || key === FUND ? layout.center : layout.nodes[key] ?? layout.center);
  const showSafe = scene.safe && !(frame && frame.debts.length > 0 && frame.held === 0);

  return (
    <figure className={`stage ${layout.compact ? "stage-compact" : ""} ${budget !== undefined && budget < 420 ? "stage-short" : ""}`} aria-label="Who holds the money">
      <div className="stage-field" ref={box} style={{ height: layout.height }}>
        {width > 0 && (
          <>
            {showSafe && (
              <svg className="lanes" width="100%" height={layout.height} aria-hidden="true">
                {scene.actors.filter((a) => a.kind === "money").map((a) => (
                  <line key={a.key} x1={at(a.key).x} y1={at(a.key).y} x2={layout.center.x} y2={layout.center.y} />
                ))}
              </svg>
            )}
            <Debts layout={layout} debts={frame?.debts ?? []} moment={moment} />
            <div className={`core ${showSafe ? "core-safe" : "core-hub"} ${event.refused ? "core-guard" : ""} ${moment.flows.some((f) => f.to === SAFE) ? "core-fill" : ""}`} key={event.refused || moment.flows.length ? `core-${event.key}` : "core"}
              style={{ left: layout.center.x, top: layout.center.y }}>
              {showSafe ? <SafeArt open={!frame?.held} /> : null}
              <span className="core-label">{showSafe ? "Held safely" : "Still owed"}</span>
              <strong>{frame ? <Counter value={showSafe ? frame.held : owed} /> : "—"}</strong>
              {!!frame?.fund && <span className="core-fund">Guarantee fund <Counter value={frame.fund} /></span>}
              {!showSafe && !!frame?.held && <span className="core-fund">Held safely <Counter value={frame.held} /></span>}
            </div>

            {scene.actors.map((actor, index) => {
              const p = at(actor.key);
              const holding = frame?.holdings[actor.key];
              const before = start?.holdings[actor.key];
              const since = holding && before && !opening ? holding.total - before.total : 0;
              const moved = moment.moved[actor.key];
              const receives = moment.flows.findIndex((f) => f.to === actor.key);
              const pays = moment.flows.some((f) => f.from === actor.key);
              const signing = event.signers.includes(actor.key) || (actor.key === "robots" && event.signers.some((s) => s.startsWith("robot")));
              const size = actor.kind === "helper" && scene.layout === "ring" ? (layout.compact ? 34 : 40) : layout.compact ? 42 : width < 520 ? 50 : 62;
              return (
                <div key={actor.key}
                  className={`actor ${signing ? "actor-signing" : ""} ${signing && event.refused ? "actor-refused" : ""} ${pays ? "actor-pays" : ""} ${setup === 0 ? "actor-waiting" : setup !== undefined ? "actor-arrived" : ""}`}
                  style={{ left: p.x, top: p.y, width: layout.half * 2, "--in": `${index * 0.28}s` } as React.CSSProperties}>
                  <span className="actor-face" key={receives >= 0 ? `got-${moment.id}` : "face"}>
                    <Avatar look={actor.look} size={size} />
                    {actor.count > 1 && <em className="actor-count">×{actor.count}</em>}
                    {signing && <em key={event.key} className="actor-act">{event.refused ? "Refused" : "Signs"}</em>}
                    {receives >= 0 && <Burst delay={900} />}
                  </span>
                  <span className="actor-name">{actor.name}</span>
                  {actor.kind === "money" && <strong className="actor-money">{holding ? <Counter value={holding.total} /> : "—"}</strong>}
                  {actor.kind === "money" && opening && holding && <span className="delta opening">to start</span>}
                  {Math.abs(since) > 1e-6 && <span key={since} className={`delta ${since > 0 ? "up" : "down"}`}>{signed(since)}</span>}
                  {Math.abs(since) <= 1e-6 && moved !== undefined && (
                    <span key={moment.id} className="delta moved">{moved > 0 ? `${money(moved)} into the circle` : `${money(-moved)} out of the circle`}</span>
                  )}
                </div>
              );
            })}

            {moment.cancelled > 0 && frame && (
              <div key={`clear-${moment.id}`} className="all-clear" style={{ left: layout.center.x, top: layout.center.y, "--delay": "0.6s" } as React.CSSProperties} aria-hidden="true">
                <b>{frame.debts.length ? `${money(moment.cancelled)} of debts cancelled out` : "All settled"}</b>
                {moment.cleared.length > 1 && <small>in one transaction, all at once</small>}
                <Burst delay={700} big />
              </div>
            )}

            <Coins key={`coins-${moment.id}`} flows={moment.flows} at={at} />
            {event.refused && <Bounce key={`bounce-${event.key}`} from={at(event.signers[0] ?? "stranger")} to={layout.center} />}
            {event.refused && (
              <div key={`slam-${event.key}`} className="refusal" aria-hidden="true">
                <i style={{ background: `radial-gradient(circle at ${layout.center.x}px ${layout.center.y}px, rgba(255, 69, 58, 0.55), transparent 65%)` }} />
                <b style={{ left: layout.center.x, top: layout.center.y }}>Refused<small>Nothing moved</small></b>
              </div>
            )}
          </>
        )}
      </div>
      <figcaption>
        {event.refused ? <span className="stamp" key={event.key}>Refused · nothing moved</span>
          : <span>{setup !== undefined ? (
              <span className="stage-setup">
                <span aria-hidden="true">{[0, 1, 2].map((i) => <i key={i} className={i < setup ? "done" : i === setup ? "now" : ""} />)}</span>
                <b>{setup + 1} of 3</b> {rent ? "Paying the storage rent of the contracts…" : SETUP_SHORT[setup]}
              </span>
            )
            : !frame ? "No money read yet"
            : opening ? <>Before the story starts: <b>{money(totalOf(frame))}</b> on their accounts</>
            : <>In play <b>{money(totalOf(frame))}</b> · nothing created, nothing lost</>}</span>}
        <span className="stage-note">{note}</span>
      </figcaption>
      <p className="sr-only" role="status">
        {moment.flows.map((f) => `${money(f.amount)} moved.`).join(" ")}
        {event.refused ? " Refused, nothing moved." : ""}
      </p>
    </figure>
  );
}

/** Sparks thrown when money lands. */
function Burst({ delay, big }: { delay: number; big?: boolean }) {
  const sparks = big ? 14 : 9;
  return (
    <span className={`burst ${big ? "burst-big" : ""}`} style={{ "--delay": `${delay}ms` } as React.CSSProperties} aria-hidden="true">
      {Array.from({ length: sparks }, (_, i) => <i key={i} style={{ "--a": `${(i * 360) / sparks}deg` } as React.CSSProperties} />)}
    </span>
  );
}

const SETUP_SHORT = ["Creating a test account for each character…", "Setting up a private circle on testnet…", "Each member is joining the circle…"];

const owedIn = (frame: Frame) => frame.debts.reduce((sum, d) => sum + d.amount, 0);

function SafeArt({ open }: { open: boolean }) {
  return (
    <svg className="safe-art" viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <rect x="5" y="6" width="38" height="34" rx="8" fill="#232a55" stroke="#8f98d8" strokeWidth="2" />
      <circle cx="24" cy="23" r="10" fill="none" stroke={open ? "#8f98d8" : "#ffd25e"} strokeWidth="3" />
      <path className="safe-dial" d="M24 13v6M24 27v6M14 23h6M28 23h6" stroke={open ? "#8f98d8" : "#ffd25e"} strokeWidth="2.500" strokeLinecap="round" />
      <path d="M11 40v4M37 40v4" stroke="#8f98d8" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const pairKey = (d: Debt) => `${d.from}>${d.to}`;

function Debts({ layout, debts, moment }: { layout: Layout; debts: Debt[]; moment: Moment }) {
  const draw = (d: Debt) => {
    const a = layout.nodes[d.from];
    const b = layout.nodes[d.to];
    return a && b ? curve(a, b, layout.center) : undefined;
  };
  const seen: Record<string, number> = {};
  return (
    <svg className="debts" width="100%" height={layout.height} aria-hidden="true">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0L10 5L0 10z" fill="#aab2ff" />
        </marker>
      </defs>
      {debts.map((d) => {
        const n = (seen[pairKey(d)] = (seen[pairKey(d)] ?? 0) + 1);
        const c = draw(d);
        return c && (
          <g key={`${pairKey(d)}#${n}`} className="debt">
            <path d={c.d} markerEnd="url(#arrow)" pathLength={1} />
            <g transform={`translate(${c.label.x} ${c.label.y + (n - 1) * 20})`}>
              <rect x="-28" y="-10" width="56" height="20" rx="10" />
              <text textAnchor="middle" dominantBaseline="central">{money(d.amount)}</text>
            </g>
          </g>
        );
      })}
      {moment.cleared.map((d, i) => {
        const c = draw(d);
        return c && (
          <g key={`${moment.id}-${i}`} className="cleared" style={{ "--delay": "0s" } as React.CSSProperties}>
            <path className="cleared-line" d={c.d} pathLength={1} />
            <path className="cleared-spark" d={c.d} pathLength={1} />
            <g transform={`translate(${c.label.x} ${c.label.y})`}>
              <g className="cleared-tag">
                <circle r="13" />
                <path d="M-5 0.500l3.500 3.500L6-4" />
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

function arc(a: Point, b: Point) {
  const lift = Math.min(90, 40 + Math.hypot(b.x - a.x, b.y - a.y) * 0.18);
  const c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - lift };
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
  });
}

function Flying({ points, delay, className, children, duration = 900 }: {
  points: (Point & { scale?: number; opacity?: number })[];
  delay: number;
  className: string;
  duration?: number;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (reducedMotion()) return;
    const frames = points.map((p, i) => ({
      transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${p.scale ?? 1})`,
      opacity: p.opacity ?? (i === 0 ? 0.2 : i === points.length - 1 ? 0 : 1),
    }));
    const animation = ref.current!.animate(frames, { duration, delay, easing: "cubic-bezier(.45,.05,.35,1)", fill: "both" });
    return () => animation.cancel();
  }, []);
  return <span ref={ref} className={`flying ${className}`} aria-hidden="true">{children}</span>;
}

function Coins({ flows, at }: { flows: Flow[]; at: (key: string) => Point }) {
  return (
    <>
      {/* One step is one instant of the chain: everything it moves leaves together. */}
      {flows.map((flow, f) => {
        const path = arc(at(flow.from), at(flow.to));
        const delay = 0;
        return [
          ...[0, 1, 2, 3, 4].map((i) => <Flying key={`${f}-${i}`} points={path} delay={delay + i * 75} className="coin" />),
          <Flying key={`${f}-tag`} points={path.map((p) => ({ x: p.x, y: p.y - 24 }))} delay={delay + 60} duration={1400} className="coin-tag">
            {money(flow.amount)}
          </Flying>,
        ];
      })}
    </>
  );
}

/** A refused attempt: it flies at the safe, hits the shield and falls back. */
function Bounce({ from, to }: { from: Point; to: Point }) {
  const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const wall = { x: to.x - ((to.x - from.x) / d) * 62, y: to.y - ((to.y - from.y) / d) * 62 };
  const lerp = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const fall = { x: from.x + (wall.x - from.x) * 0.35, y: Math.max(from.y, wall.y) + 70 };
  const points = [
    { ...from, opacity: 0.4 }, lerp(from, wall, 0.35), lerp(from, wall, 0.7), { ...wall, scale: 1.5, opacity: 1 },
    { ...lerp(wall, from, 0.25), y: wall.y - 34 }, { ...fall, scale: 0.6, opacity: 0 },
  ];
  return (
    <>
      <Flying points={points} delay={150} duration={1300} className="intruder">✕</Flying>
      <span className="shock" style={{ left: wall.x, top: wall.y }} aria-hidden="true" />
    </>
  );
}
