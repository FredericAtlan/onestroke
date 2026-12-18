import type { Scene } from "../../bridge/index.ts";

export interface Point {
  x: number;
  y: number;
}

export interface Layout {
  height: number;
  center: Point;
  nodes: Record<string, Point>;
  /** Half the width given to one character. */
  half: number;
  /** Smaller drawings. */
  compact?: boolean;
}

/** Natural layout, squeezed towards a compact one when the screen is short. */
export function layoutOf(scene: Scene, width: number, budget?: number): Layout {
  const natural = place(scene, width, false);
  if (!budget || natural.height <= budget) return natural;
  const tight = place(scene, width, true);
  const t = Math.max(0, Math.min(1, (budget - tight.height) / (natural.height - tight.height || 1)));
  const mix = (a: number, b: number) => a + (b - a) * t;
  const point = (a: Point, b: Point) => ({ x: mix(a.x, b.x), y: mix(a.y, b.y) });
  return {
    height: mix(tight.height, natural.height),
    center: point(tight.center, natural.center),
    nodes: Object.fromEntries(Object.entries(natural.nodes).map(([key, p]) => [key, point(tight.nodes[key]!, p)])),
    half: natural.half,
    compact: t < 0.6,
  };
}

function place(scene: Scene, width: number, tight: boolean): Layout {
  const narrow = width < 520;
  const half = narrow ? 48 : 70;
  const nodes: Record<string, Point> = {};

  if (scene.layout === "ring") {
    // Companies form the ring, in the order of the chain; those who only sign stand below it.
    const ring = scene.actors.filter((a) => a.kind === "money");
    const helpers = scene.actors.filter((a) => a.kind !== "money");
    const n = ring.length;
    const angles = ring.map((_, i) => -Math.PI / 2 + (i * 2 * Math.PI) / n);
    // Short screen: the circle is only as tall as it takes for no drawing to cover the safe.
    const tightRy = 114;
    // Room above the top company for the "Signs" badge.
    const tightTop = 46 + tightRy;
    const ringHeight = tight ? tightTop + Math.max(...angles.map(Math.sin)) * tightRy + 66
      : n <= 3 ? (narrow ? 370 : 400) : n > 5 ? (narrow ? 470 : 500) : narrow ? 420 : 450;
    const rx = Math.min(width / 2 - half - 2, n === 4 ? 230 : 290);
    const ry = tight ? tightRy : Math.max(146, ringHeight / 2 - (narrow ? 60 : 72));
    const center = { x: width / 2, y: tight ? tightTop : Math.max(ringHeight / 2 - 2, 46 + ry) };
    ring.forEach((actor, i) => {
      nodes[actor.key] = { x: center.x + rx * Math.cos(angles[i]!), y: center.y + ry * Math.sin(angles[i]!) };
    });
    // Those who only sign never cover the lowest company, its figure or its change.
    const lowest = Math.max(...ring.map((actor) => nodes[actor.key]!.y));
    const under = Math.max(ringHeight + 40, lowest + (tight ? 100 : 118));
    helpers.forEach((actor, i) => {
      const step = Math.min(width / Math.max(1, helpers.length), 160);
      nodes[actor.key] = { x: width / 2 + (i - (helpers.length - 1) / 2) * step, y: under };
    });
    return { height: helpers.length ? under + (tight ? 44 : 68) : Math.max(ringHeight, lowest + (tight ? 70 : 100)), center, nodes, half, compact: tight };
  }

  const others = scene.actors.filter((a) => !["owner", "artisan", "foreman"].includes(a.key));
  const perRow = narrow ? 3 : 5;
  const rows = Math.ceil(others.length / perRow);
  const top = tight ? 48 : narrow ? 76 : 86;
  const middle = tight ? 142 : top + (narrow ? 118 : 128);
  const rowStep = tight ? 92 : 120;
  const firstRow = tight ? 100 : 148;
  const height = tight
    ? middle + (rows ? firstRow + (rows - 1) * rowStep + 74 : 92)
    : middle + (rows ? firstRow + (rows - 1) * rowStep + 100 : 118);
  const center = { x: width / 2, y: middle };
  const reach = Math.min(width / 2 - half - 4, 330);
  nodes.owner = { x: center.x - reach, y: middle };
  nodes.artisan = { x: center.x + reach, y: middle };
  nodes.foreman = { x: center.x, y: top - 8 };
  others.forEach((actor, i) => {
    const row = Math.floor(i / perRow);
    const count = Math.min(perRow, others.length - row * perRow);
    const step = Math.min((2 * reach) / Math.max(1, count - 1), narrow ? width / 3 : 190);
    nodes[actor.key] = { x: center.x + (i - row * perRow - (count - 1) / 2) * step, y: middle + firstRow + row * rowStep };
  });
  return { height, center, nodes, half, compact: tight };
}

/** Quadratic curve between two characters, bowed away from a straight line. */
export function curve(a: Point, b: Point, center: Point, bow = 0.22) {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const control = {
    x: mid.x + (center.x - mid.x) * bow - (dy / length) * 22,
    y: mid.y + (center.y - mid.y) * bow + (dx / length) * 22,
  };
  const toward = (from: Point, to: Point, by: number) => {
    const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    return { x: from.x + ((to.x - from.x) / d) * by, y: from.y + ((to.y - from.y) / d) * by };
  };
  const from = toward(a, control, 34);
  const to = toward(b, control, 38);
  const point = (t: number) => ({
    x: (1 - t) ** 2 * from.x + 2 * (1 - t) * t * control.x + t * t * to.x,
    y: (1 - t) ** 2 * from.y + 2 * (1 - t) * t * control.y + t * t * to.y,
  });
  // The amount slides along its curve so that it never hides the figure in the middle.
  const label = [0.5, 0.3, 0.7, 0.22, 0.78].map(point)
    .find((p) => Math.abs(p.x - center.x) > 76 || Math.abs(p.y - center.y) > 46) ?? point(0.5);
  return { d: `M${from.x} ${from.y} Q${control.x} ${control.y} ${to.x} ${to.y}`, label };
}
