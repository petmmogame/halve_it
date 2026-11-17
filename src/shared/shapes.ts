import { type Pt, type Ring, type Shape, leftShare, ringArea, shapeArea } from './geometry';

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

const KINDS = ['polygon', 'ortho', 'star', 'blob', 'crescent', 'holed', 'pair'] as const;
type Kind = (typeof KINDS)[number];

/** Directions sampled when judging difficulty, spread evenly over a half turn. */
const PROBE_ANGLES = 12;

/**
 * How misleading a shape is to the eye: the average distance from 50/50 of
 * straight cuts through the middle of its outline, where a player naturally
 * aims. Near 0 for shapes that are symmetric about their middle; large for
 * lopsided shapes, holes and split pieces. `fit` puts that middle at (50, 50).
 */
export const difficulty = (shape: Shape): number => {
  let sum = 0;
  for (let i = 0; i < PROBE_ANGLES; i++) {
    const angle = (i / PROBE_ANGLES) * Math.PI;
    const dx = Math.cos(angle) * 10;
    const dy = Math.sin(angle) * 10;
    sum += Math.abs(50 - leftShare(shape, [50 - dx, 50 - dy, 50 + dx, 50 + dy]));
  }
  return sum / PROBE_ANGLES;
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
 * generated shapes. Holes and stars stay near-symmetric so they open the round;
 * crescents and split pairs mislead the eye most so they close it.
 */
const ELIGIBLE: readonly (readonly Kind[])[] = [
  ['blob', 'holed', 'star', 'polygon'],
  ['star', 'blob', 'holed', 'polygon', 'ortho'],
  ['polygon', 'ortho', 'star', 'pair'],
  ['polygon', 'ortho', 'pair'],
  ['crescent', 'pair'],
];

/** Acceptable shapes considered per slot; the one nearest the target is kept. */
const CANDIDATES = 8;
/** Give up looking for acceptable shapes after this many tries in one slot. */
const MAX_ATTEMPTS = 60;

/** Quality limits, in board units (the board is 100×100, shapes span 68). */
const QUALITY = {
  /** Each solid piece must be at least this thick: 2·area ÷ perimeter, about a strip's width. */
  minThickness: 8,
  /** A split pair's smaller piece must hold at least this share of the total area. */
  minPieceShare: 0.2,
  /** The shape's bounding box must not be narrower than this fraction of its length. */
  minAspect: 0.45,
  /** Total area must be at least this much of the board, so nothing reads as a crumb. */
  minArea: 900,
  /** A hole must keep at least this much material between it and the outer edge. */
  minRim: 6,
};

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
    if (solids.length > 1 && area / total < QUALITY.minPieceShare) return false;
  }

  const xs = shape.rings.flatMap((r) => r.pts.map((p) => p[0]));
  const ys = shape.rings.flatMap((r) => r.pts.map((p) => p[1]));
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  if (Math.min(w, h) / Math.max(w, h) < QUALITY.minAspect) return false;

  for (const hole of holes) {
    for (const p of hole.pts) {
      for (const outer of solids) {
        for (let i = 0; i < outer.pts.length; i++) {
          const a = outer.pts[i];
          const b = outer.pts[(i + 1) % outer.pts.length];
          if (a && b && distanceToSegment(p, a, b) < QUALITY.minRim) return false;
        }
      }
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
  // Families are chosen from the hardest slot down: later slots have the fewest
  // options, so filling them first means no slot is left without a fresh family.
  const used = new Set<Kind>();
  const kinds: Kind[] = [];
  for (let slot = TARGETS.length - 1; slot >= 0; slot--) {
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
      accepted++;
      const score = difficulty(shape);
      if (!best || Math.abs(score - target) < Math.abs(best.score - target)) best = { shape, score };
    }
    // Never seen in testing, but if a family keeps failing the quality gate,
    // fall back to a blob: they are round enough to always pass.
    if (!best) {
      let shape = build('blob', rng);
      while (!isWellFormed(shape)) shape = build('blob', rng);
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
