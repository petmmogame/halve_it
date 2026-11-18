import { type Pt, type Ring, type Shape, leftShare, ringArea, shapeArea } from './geometry';
import { SILHOUETTES } from './silhouettes';

export const SHAPES_PER_DAY = 5;

type Rng = () => number;

const hashString = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const mulberry32 = (seed: number): Rng => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const TAU = Math.PI * 2;
const between = (rng: Rng, lo: number, hi: number): number => lo + rng() * (hi - lo);
const int = (rng: Rng, lo: number, hi: number): number => Math.floor(between(rng, lo, hi + 1));

const polygon = (rng: Rng): Pt[] => {
  const n = int(rng, 3, 7);
  const start = rng() * TAU;
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const angle = start + ((i + between(rng, -0.3, 0.3)) / n) * TAU;
    const radius = between(rng, 0.5, 1);
    pts.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return pts;
};

const blob = (rng: Rng, wobble = 1): Pt[] => {
  const waves = [2, 3, 4, 5].map((k) => ({
    k,
    amp: (between(rng, 0.04, 0.2) * wobble) / Math.sqrt(k - 1),
    phase: rng() * TAU,
  }));
  const pts: Pt[] = [];
  const steps = 56;
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * TAU;
    const radius = waves.reduce((r, w) => r + w.amp * Math.sin(w.k * angle + w.phase), 1);
    pts.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return pts;
};

const star = (rng: Rng): Pt[] => {
  const points = int(rng, 4, 8);
  const inner = between(rng, 0.38, 0.62);
  const start = rng() * TAU;
  const pts: Pt[] = [];
  for (let i = 0; i < points * 2; i++) {
    const angle = start + (i / (points * 2)) * TAU;
    const radius = (i % 2 === 0 ? 1 : inner) * between(rng, 0.8, 1.1);
    pts.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return pts;
};

const ortho = (rng: Rng): Pt[] => {
  const w = between(rng, 1.4, 2);
  const h = between(rng, 1.4, 2);
  const t1 = between(rng, 0.4, 0.75);
  const t2 = between(rng, 0.4, 0.75);
  switch (int(rng, 0, 4)) {
    case 0: // L
      return [[0, 0], [t1, 0], [t1, h - t2], [w, h - t2], [w, h], [0, h]];
    case 1: {
      // T with an off-centre stem
      const c = between(rng, 0.15, w - t2 - 0.15);
      return [[0, 0], [w, 0], [w, t1], [c + t2, t1], [c + t2, h], [c, h], [c, t1], [0, t1]];
    }
    case 2: {
      // U with uneven arms
      const arm = between(rng, 0.2, h - t2 - 0.3);
      const leftW = between(rng, 0.35, 0.6);
      const rightW = between(rng, 0.35, 0.6);
      return [
        [0, 0], [leftW, 0], [leftW, h - t2], [w - rightW, h - t2],
        [w - rightW, arm], [w, arm], [w, h], [0, h],
      ];
    }
    case 3: {
      // lopsided plus
      const cx = between(rng, 0.3, w - t1 - 0.3);
      const cy = between(rng, 0.3, h - t2 - 0.3);
      return [
        [cx, 0], [cx + t1, 0], [cx + t1, cy], [w, cy], [w, cy + t2], [cx + t1, cy + t2],
        [cx + t1, h], [cx, h], [cx, cy + t2], [0, cy + t2], [0, cy], [cx, cy],
      ];
    }
    default: {
      // staircase
      const a = between(rng, 0.3, 0.45) * w;
      const b = between(rng, 0.65, 0.8) * w;
      const p = between(rng, 0.3, 0.45) * h;
      const q = between(rng, 0.65, 0.8) * h;
      return [[0, h], [0, q], [a, q], [a, p], [b, p], [b, 0], [w, 0], [w, h]];
    }
  }
};

const crescent = (rng: Rng): Pt[] => {
  const innerR = between(rng, 0.7, 0.92);
  const d = between(rng, 0.42, 0.7);
  const alpha = Math.acos((d * d + 1 - innerR * innerR) / (2 * d));
  const beta = Math.atan2(Math.sin(alpha), Math.cos(alpha) - d);
  const pts: Pt[] = [];
  const steps = 30;
  for (let i = 0; i <= steps; i++) {
    const angle = alpha + ((TAU - 2 * alpha) * i) / steps;
    pts.push([Math.cos(angle), Math.sin(angle)]);
  }
  for (let i = 1; i < steps; i++) {
    const angle = TAU - beta - ((TAU - 2 * beta) * i) / steps;
    pts.push([d + Math.cos(angle) * innerR, Math.sin(angle) * innerR]);
  }
  return pts;
};

const holed = (rng: Rng): Ring[] => {
  const outer = blob(rng, 0.5);
  const size = between(rng, 0.24, 0.36);
  const dist = between(rng, 0.12, 0.3);
  const dir = rng() * TAU;
  const sides = [3, 4, 5, 24][int(rng, 0, 3)] ?? 24;
  const spin = rng() * TAU;
  const hole: Pt[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = spin + (i / sides) * TAU;
    hole.push([
      Math.cos(dir) * dist + Math.cos(angle) * size,
      Math.sin(dir) * dist + Math.sin(angle) * size,
    ]);
  }
  return [
    { pts: outer, hole: false },
    { pts: hole, hole: true },
  ];
};

const transform = (pts: Pt[], scale: number, dx: number, dy: number): Pt[] =>
  pts.map((p) => [p[0] * scale + dx, p[1] * scale + dy]);

const pair = (rng: Rng): Ring[] => {
  const make = (): Pt[] => (rng() < 0.5 ? polygon(rng) : blob(rng, 0.6));
  const big = between(rng, 0.62, 0.72);
  const small = between(rng, 0.34, 0.55);
  return [
    { pts: transform(make(), big, -0.85, between(rng, -0.3, 0.3)), hole: false },
    { pts: transform(make(), small, 0.85, between(rng, -0.4, 0.4)), hole: false },
  ];
};

/** Centres an outline on its bounding box and scales it to span 2 units. */
const normalise = (pts: Pt[]): Pt[] => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const half = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 || 1;
  return pts.map((p): Pt => [(p[0] - cx) / half, (p[1] - cy) / half]);
};

const regular = (rng: Rng, sides: number, jitter: number): Pt[] => {
  const spin = rng() * TAU;
  return Array.from({ length: sides }, (_, i): Pt => {
    const angle = spin + (i / sides) * TAU;
    const radius = 1 - rng() * jitter;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });
};

/** A rounded square or squashed circle: |x|^p + |y|^p = 1. */
const squircle = (rng: Rng): Pt[] => {
  const power = between(rng, 2.6, 5);
  const aspect = between(rng, 0.72, 1);
  return Array.from({ length: 64 }, (_, i): Pt => {
    const t = (i / 64) * TAU;
    const c = Math.cos(t);
    const sn = Math.sin(t);
    return [Math.sign(c) * Math.abs(c) ** (2 / power), Math.sign(sn) * Math.abs(sn) ** (2 / power) * aspect];
  });
};

const holeOutline = (rng: Rng): Pt[] => {
  switch (int(rng, 0, 4)) {
    case 0:
      return regular(rng, 3, 0);
    case 1:
      return regular(rng, 4, 0);
    case 2:
      return regular(rng, 5, 0);
    case 3:
      return regular(rng, 36, 0);
    default: {
      const spin = rng() * TAU;
      return Array.from({ length: 10 }, (_, i): Pt => {
        const angle = spin + (i / 10) * TAU;
        const radius = i % 2 === 0 ? 1 : 0.5;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius];
      });
    }
  }
};

/**
 * An outer shape with one or two holes, each a triangle, square, pentagon,
 * circle or star of widely varying size and position. The quality gate
 * rejects any whose holes break the edge or touch each other.
 */
const framed = (rng: Rng): Ring[] => {
  let outer: Pt[];
  switch (int(rng, 0, 3)) {
    case 0:
      outer = regular(rng, int(rng, 3, 8), 0.15);
      break;
    case 1:
      outer = blob(rng, 0.5);
      break;
    case 2: {
      const points = int(rng, 5, 8);
      const inner = between(rng, 0.7, 0.82);
      const spin = rng() * TAU;
      outer = Array.from({ length: points * 2 }, (_, i): Pt => {
        const angle = spin + (i / (points * 2)) * TAU;
        const radius = i % 2 === 0 ? 1 : inner;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius];
      });
      break;
    }
    default:
      outer = squircle(rng);
  }
  const rings: Ring[] = [{ pts: outer, hole: false }];
  const two = rng() < 0.3;
  const dir = rng() * TAU;
  for (let h = 0; h < (two ? 2 : 1); h++) {
    // Single holes lean large: the quality gate trims any that leave too thin a rim.
    const size = two ? between(rng, 0.16, 0.3) : 0.2 + rng() ** 0.6 * 0.42;
    const dist = two ? between(rng, 0.28, 0.42) : between(rng, 0, 0.3);
    const angle = dir + h * Math.PI;
    rings.push({
      hole: true,
      pts: holeOutline(rng).map((p): Pt => [
        Math.cos(angle) * dist + p[0] * size,
        Math.sin(angle) * dist + p[1] * size,
      ]),
    });
  }
  return rings;
};

/** Two or three separate pieces of mixed kinds and sizes. */
const cluster = (rng: Rng): Ring[] => {
  const piece = (): Pt[] => {
    switch (int(rng, 0, 2)) {
      case 0:
        return normalise(polygon(rng));
      case 1:
        return normalise(blob(rng, 0.6));
      default:
        return normalise(star(rng));
    }
  };
  const count = rng() < 0.65 ? 2 : 3;
  const scales = Array.from({ length: count }, () => between(rng, count === 2 ? 0.45 : 0.6, 1));
  const gap = between(rng, 0.2, 0.45);
  if (count === 2) {
    const [a = 1, b = 1] = scales;
    const shift = between(rng, -0.35, 0.35);
    return [
      { pts: transform(piece(), a, -(a + gap / 2), -shift), hole: false },
      { pts: transform(piece(), b, b + gap / 2, shift), hole: false },
    ];
  }
  // Three pieces sit on a triangle, just far enough apart that the largest two cannot meet.
  const reach = (Math.max(...scales) + gap / 2) / Math.sin(Math.PI / 3);
  const spin = rng() * TAU;
  return scales.map((scale, i) => {
    const angle = spin + (i / 3) * TAU;
    return { pts: transform(piece(), scale, Math.cos(angle) * reach, Math.sin(angle) * reach), hole: false };
  });
};

/** A recognisable outline: a heart, a house, Australia… */
const silhouette = (rng: Rng): { rings: Ring[]; name: string } => {
  const pick = SILHOUETTES[int(rng, 0, SILHOUETTES.length - 1)] ?? SILHOUETTES[0];
  if (!pick) return { rings: [{ pts: regular(rng, 6, 0), hole: false }], name: 'hexagon' };
  const flip = pick.mirror && rng() < 0.5 ? -1 : 1;
  return {
    rings: [{ pts: normalise(pick.pts.map((p): Pt => [p[0] * flip, p[1]])), hole: false }],
    name: pick.name,
  };
};

/** Rotates, then fits the shape into the middle of the 100x100 board. */
const fit = (rings: Ring[], rotation: number): Ring[] => {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const turned = rings.map((r) => ({
    hole: r.hole,
    pts: r.pts.map((p): Pt => [p[0] * cos - p[1] * sin, p[0] * sin + p[1] * cos]),
  }));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of turned) {
    for (const p of r.pts) {
      minX = Math.min(minX, p[0]);
      maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    }
  }
  const scale = 68 / Math.max(maxX - minX, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const round = (n: number): number => Math.round(n * 100) / 100;
  return turned.map((r) => ({
    hole: r.hole,
    pts: r.pts.map((p): Pt => [round(50 + (p[0] - cx) * scale), round(50 + (p[1] - cy) * scale)]),
  }));
};

const KINDS = [
  'polygon',
  'ortho',
  'star',
  'blob',
  'crescent',
  'holed',
  'pair',
  'framed',
  'cluster',
  'silhouette',
] as const;
type Kind = (typeof KINDS)[number];

/** Directions sampled when judging difficulty, spread evenly over a half turn. */
const PROBE_ANGLES = 12;

/**
 * Extra difficulty for structure the player has to reason about, on top of
 * how misleading the outline is. A hole near the middle barely moves the
 * "cut through the middle" error, yet judging the missing area is plainly
 * harder; the same goes for splitting area across separate pieces.
 */
const HOLE_PENALTY = 5;
const PIECE_PENALTY = 3;

/**
 * How hard a shape is to halve by eye. The main part is how misleading it is:
 * the average distance from 50/50 of straight cuts through the middle of its
 * outline, where a player naturally aims (`fit` puts that middle at 50, 50).
 * Near 0 for shapes symmetric about their middle; large for lopsided ones.
 * Holes and extra pieces then add a fixed amount each.
 */
export const difficulty = (shape: Shape): number => {
  const holes = shape.rings.filter((r) => r.hole).length;
  const pieces = shape.rings.length - holes;
  let sum = 0;
  for (let i = 0; i < PROBE_ANGLES; i++) {
    const angle = (i / PROBE_ANGLES) * Math.PI;
    const dx = Math.cos(angle) * 10;
    const dy = Math.sin(angle) * 10;
    sum += Math.abs(50 - leftShare(shape, [50 - dx, 50 - dy, 50 + dx, 50 + dy]));
  }
  return sum / PROBE_ANGLES + holes * HOLE_PENALTY + Math.max(0, pieces - 1) * PIECE_PENALTY;
};

const build = (kind: Kind, rng: Rng): Shape => {
  const solid = (pts: Pt[]): Ring[] => [{ pts, hole: false }];
  let rings: Ring[];
  switch (kind) {
    case 'polygon':
      rings = solid(polygon(rng));
      break;
    case 'ortho':
      rings = solid(ortho(rng));
      break;
    case 'star':
      rings = solid(star(rng));
      break;
    case 'blob':
      rings = solid(blob(rng));
      break;
    case 'crescent':
      rings = solid(crescent(rng));
      break;
    case 'holed':
      rings = holed(rng);
      break;
    case 'pair':
      rings = pair(rng);
      break;
    case 'framed':
      rings = framed(rng);
      break;
    case 'cluster':
      rings = cluster(rng);
      break;
    case 'silhouette': {
      const made = silhouette(rng);
      // Silhouettes only tilt a little so they stay recognisable.
      return { kind, name: made.name, rings: fit(made.rings, between(rng, -0.3, 0.3)) };
    }
  }
  return { kind, rings: fit(rings, rng() * TAU) };
};

/**
 * Target difficulty for each slot, rising through the round. Values are in the
 * units of `difficulty` (average points off 50/50 for a cut through the middle).
 */
const TARGETS = [2, 4, 7, 12, 18] as const;

/**
 * Families that can reach each slot's target, from measuring thousands of
 * generated shapes. Plain solid shapes open the round; holes come no earlier
 * than the middle; crescents and split pairs mislead the eye most so they
 * close it.
 */
const ELIGIBLE: readonly (readonly Kind[])[] = [
  ['blob', 'star', 'polygon', 'silhouette'],
  ['star', 'polygon', 'ortho', 'blob', 'silhouette'],
  ['polygon', 'ortho', 'star', 'framed', 'silhouette'],
  ['polygon', 'ortho', 'framed', 'cluster', 'silhouette'],
  ['crescent', 'cluster'],
];

/**
 * Shapes in the first two slots must score below this. Every holed shape scores
 * at least HOLE_PENALTY, so a hole can never land before the third slot.
 */
const EARLY_CAP = HOLE_PENALTY;
const EARLY_SLOTS = 2;

/** Acceptable shapes considered per slot; the one nearest the target is kept. */
const CANDIDATES = 8;
/** Give up looking for acceptable shapes after this many tries in one slot. */
const MAX_ATTEMPTS = 60;

/** Quality limits, in board units (the board is 100×100, shapes span 68). */
const QUALITY = {
  /** Each solid piece must be at least this thick: 2·area ÷ perimeter, about a strip's width. */
  minThickness: 8,
  /**
   * Every separate piece must hold at least this share of the total area,
   * divided by the number of pieces: 20% each for two, about 13% for three.
   */
  minPieceShare: 0.4,
  /** The shape's bounding box must not be narrower than this fraction of its length. */
  minAspect: 0.45,
  /** Total area must be at least this much of the board, so nothing reads as a crumb. */
  minArea: 900,
  /** A hole must keep at least this much material between it and the outer edge. */
  minRim: 6,
  /** Separate pieces, and separate holes, must stay at least this far apart. */
  minGap: 4,
};

const inside = (p: Pt, ring: readonly Pt[]): boolean => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b) continue;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

/** Smallest distance from any point of one outline to the edges of another. */
const gapBetween = (from: readonly Pt[], to: readonly Pt[]): number => {
  let best = Infinity;
  for (const p of from) {
    for (let i = 0; i < to.length; i++) {
      const a = to[i];
      const b = to[(i + 1) % to.length];
      if (a && b) best = Math.min(best, distanceToSegment(p, a, b));
    }
  }
  return best;
};

/** True when two outlines neither overlap nor come closer than `gap`. */
const apart = (a: readonly Pt[], b: readonly Pt[], gap: number): boolean =>
  !a.some((p) => inside(p, b)) &&
  !b.some((p) => inside(p, a)) &&
  Math.min(gapBetween(a, b), gapBetween(b, a)) >= gap;

const perimeter = (pts: readonly Pt[]): number =>
  pts.reduce((sum, p, i) => {
    const q = pts[(i + 1) % pts.length] ?? p;
    return sum + Math.hypot(q[0] - p[0], q[1] - p[1]);
  }, 0);

const distanceToSegment = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/** Rejects shapes that would look absurd or be unfair: slivers, crumbs, paper-thin rims. */
export const isWellFormed = (shape: Shape): boolean => {
  const total = shapeArea(shape);
  if (total < QUALITY.minArea) return false;

  const solids = shape.rings.filter((r) => !r.hole);
  const holes = shape.rings.filter((r) => r.hole);
  for (const ring of solids) {
    const area = ringArea(ring.pts);
    if ((2 * area) / perimeter(ring.pts) < QUALITY.minThickness) return false;
    if (solids.length > 1 && area / total < QUALITY.minPieceShare / solids.length) return false;
  }

  const xs = shape.rings.flatMap((r) => r.pts.map((p) => p[0]));
  const ys = shape.rings.flatMap((r) => r.pts.map((p) => p[1]));
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  if (Math.min(w, h) / Math.max(w, h) < QUALITY.minAspect) return false;

  // Separate pieces must not overlap or nearly touch.
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i];
      const b = solids[j];
      if (a && b && !apart(a.pts, b.pts, QUALITY.minGap)) return false;
    }
  }

  for (const [i, hole] of holes.entries()) {
    // A hole must sit wholly inside one piece, with a sturdy rim all round.
    const host = solids.find((solid) => hole.pts.every((p) => inside(p, solid.pts)));
    if (!host || gapBetween(hole.pts, host.pts) < QUALITY.minRim) return false;
    // Holes must not overlap or nearly touch each other.
    for (const other of holes.slice(i + 1)) {
      if (!apart(hole.pts, other.pts, QUALITY.minRim)) return false;
    }
  }
  return true;
};

/** Puzzles up to this date were already played with the original generator. */
const LAST_LEGACY_DATE = '2026-11-17';

/**
 * The five shapes for a date (YYYY-MM-DD). Same for every player. Each slot
 * uses a different family, and the round always runs from easiest to hardest.
 */
export const shapesForDate = (date: string): Shape[] => {
  if (date <= LAST_LEGACY_DATE) return legacyShapesForDate(date);
  const rng = mulberry32(hashString(`halve-it:v2:${date}`));
  // The opener is drawn first so it varies evenly day to day. The rest are
  // chosen from the hardest slot down: later slots have the fewest options, so
  // filling them first means no slot is left without a fresh family.
  const used = new Set<Kind>();
  const kinds: Kind[] = [];
  for (const slot of [0, 4, 3, 2, 1]) {
    const options = (ELIGIBLE[slot] ?? []).filter((kind) => !used.has(kind));
    const kind = options[Math.floor(rng() * options.length)] ?? 'polygon';
    used.add(kind);
    kinds[slot] = kind;
  }
  const picked = TARGETS.map((target, slot) => {
    const kind = kinds[slot] ?? 'polygon';
    let best: { shape: Shape; score: number } | null = null;
    let accepted = 0;
    for (let attempt = 0; attempt < MAX_ATTEMPTS && accepted < CANDIDATES; attempt++) {
      const shape = build(kind, rng);
      if (!isWellFormed(shape)) continue;
      const score = difficulty(shape);
      if (slot < EARLY_SLOTS && score >= EARLY_CAP) continue;
      accepted++;
      if (!best || Math.abs(score - target) < Math.abs(best.score - target)) best = { shape, score };
    }
    // Never seen in testing, but if a family keeps failing the quality gate,
    // fall back to a blob: they are round enough to always pass.
    if (!best) {
      let shape = build('blob', rng);
      while (!isWellFormed(shape) || (slot < EARLY_SLOTS && difficulty(shape) >= EARLY_CAP)) {
        shape = build('blob', rng);
      }
      best = { shape, score: difficulty(shape) };
    }
    return best;
  });
  // The nearest candidate can still overshoot a neighbour, so settle the order.
  return picked.sort((a, b) => a.score - b.score).map((p) => p.shape);
};

/** The original generator, kept so puzzles already played stay the same. */
const legacyShapesForDate = (date: string): Shape[] => {
  const rng = mulberry32(hashString(`halve-it:${date}`));
  const coin = (a: Kind, b: Kind): [Kind, Kind] => (rng() < 0.5 ? [a, b] : [b, a]);
  const [angular, otherAngular] = coin('ortho', 'star');
  const [curvy, otherCurvy] = coin('blob', 'crescent');
  const [late, finale] = coin('holed', 'pair');
  const fourth = rng() < 0.5 ? otherAngular : otherCurvy;
  const kinds: Kind[] = ['polygon', angular, curvy, rng() < 0.5 ? fourth : late, finale];
  return kinds.map((kind) => build(kind, rng));
};

/** The family names, for tests and tuning. */
export const SHAPE_KINDS: readonly string[] = KINDS;

/** One shape of the given family from a fixed seed, for tests and tuning. */
export const sampleShape = (kind: (typeof KINDS)[number], seed: number): Shape =>
  build(kind, mulberry32(seed));
