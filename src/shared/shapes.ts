import { type Pt, type Ring, type Shape, leftShare, ringArea, shapeArea } from './geometry';
import { type Outline, outlinesForDay } from './outlines';
import { type Rng, hashString, mulberry32, shuffled } from './random';
import { CLASSIC_SILHOUETTES, SILHOUETTES } from './silhouettes';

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
const framed = (rng: Rng, forceTwo = false): Ring[] => {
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
  // Draw the random number either way, so puzzles made before forceTwo existed don't change.
  const two = rng() < 0.3 || forceTwo;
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
  const pick = CLASSIC_SILHOUETTES[int(rng, 0, CLASSIC_SILHOUETTES.length - 1)] ?? CLASSIC_SILHOUETTES[0];
  if (!pick) return { rings: [{ pts: regular(rng, 6, 0), hole: false }], name: 'hexagon' };
  const flip = pick.mirror && rng() < 0.5 ? -1 : 1;
  return {
    rings: [{ pts: normalise(pick.pts.map((p): Pt => [p[0] * flip, p[1]])), hole: false }],
    name: pick.name,
  };
};

/** A bar with three or four chunky teeth of uneven length hanging from it. */
const comb = (rng: Rng): Ring[] => {
  const teeth = int(rng, 3, 4);
  const top = -0.55;
  const spine = top + between(rng, 0.3, 0.42);
  const widths = Array.from({ length: teeth }, () => between(rng, 0.3, 0.46));
  const gaps = Array.from({ length: teeth - 1 }, () => between(rng, 0.16, 0.3));
  const span = widths.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
  const pts: Pt[] = [
    [-span / 2, top],
    [span / 2, top],
  ];
  // Walk the underside from right to left, dropping down each tooth.
  let x = span / 2;
  for (let i = teeth - 1; i >= 0; i--) {
    const width = widths[i] ?? 0.3;
    const length = spine + between(rng, 0.45, 1.15);
    pts.push([x, length], [x - width, length]);
    x -= width;
    if (i > 0) {
      pts.push([x, spine]);
      x -= gaps[i - 1] ?? 0.2;
      pts.push([x, spine]);
    }
  }
  return [{ pts, hole: false }];
};

/** A thick band curling about one and a quarter turns. */
const spiral = (rng: Rng): Ring[] => {
  const turns = between(rng, 1.05, 1.35) * TAU;
  const start = between(rng, 0.35, 0.5);
  const growth = between(rng, 0.11, 0.15);
  const band = between(rng, 0.38, 0.48);
  const steps = 90;
  const outer: Pt[] = [];
  const inner: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * turns;
    const r = start + growth * t;
    outer.push([Math.cos(t) * (r + band / 2), Math.sin(t) * (r + band / 2)]);
    inner.push([Math.cos(t) * (r - band / 2), Math.sin(t) * (r - band / 2)]);
  }
  return [{ pts: [...outer, ...inner.reverse()], hole: false }];
};

/** Rotates, then fits the shape into the middle of the 100x100 board. */
export const fit = (rings: Ring[], rotation: number): Ring[] => {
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
  'comb',
  'spiral',
  'framed2',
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

/** Area of the convex hull of an outline (monotone chain). */
const hullArea = (pts: readonly Pt[]): number => {
  const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Pt[]): Pt[] => {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2] as Pt, out[out.length - 1] as Pt, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return ringArea([...half(sorted), ...half([...sorted].reverse())]);
};

/** How much a shape curls in on itself, 0 for convex and towards 1 for very hooked outlines. */
const concavity = (shape: Shape): number => {
  const solids = shape.rings.filter((r) => !r.hole);
  const total = solids.reduce((sum, r) => sum + ringArea(r.pts), 0);
  if (total <= 0) return 0;
  // Each piece weighted by its share of the area; holes are scored separately.
  return solids.reduce((sum, r) => {
    const area = ringArea(r.pts);
    return sum + (area / total) * (1 - area / (hullArea(r.pts) || area));
  }, 0);
};

/** Points of difficulty a fully concave shape would add. */
const CONCAVITY_WEIGHT = 14;

/**
 * Difficulty for puzzles from 2026-11-20 on: the original measure plus a
 * penalty for concave outlines (spirals, combs, crescents, hooked
 * silhouettes), whose area is much harder to judge by eye than a middle cut
 * suggests. Puzzles before then keep the original measure.
 */
export const difficultyV3 = (shape: Shape): number => difficulty(shape) + CONCAVITY_WEIGHT * concavity(shape);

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
    case 'comb':
      rings = comb(rng);
      break;
    case 'spiral':
      rings = spiral(rng);
      break;
    case 'framed2':
      rings = framed(rng, true);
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

type Quality = typeof QUALITY;

/**
 * Looser limits for real-world outlines (countries, objects). A coastline or a
 * guitar neck is never the unfair sliver the default limits guard against.
 */
export const OUTLINE_QUALITY: Quality = { ...QUALITY, minThickness: 6, minAspect: 0.4 };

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
export const isWellFormed = (shape: Shape, limits: Quality = QUALITY): boolean => {
  const total = shapeArea(shape);
  if (total < limits.minArea) return false;

  const solids = shape.rings.filter((r) => !r.hole);
  const holes = shape.rings.filter((r) => r.hole);
  for (const ring of solids) {
    const area = ringArea(ring.pts);
    if ((2 * area) / perimeter(ring.pts) < limits.minThickness) return false;
    if (solids.length > 1 && area / total < limits.minPieceShare / solids.length) return false;
  }

  const xs = shape.rings.flatMap((r) => r.pts.map((p) => p[0]));
  const ys = shape.rings.flatMap((r) => r.pts.map((p) => p[1]));
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  if (Math.min(w, h) / Math.max(w, h) < limits.minAspect) return false;

  // Separate pieces must not overlap or nearly touch.
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i];
      const b = solids[j];
      if (a && b && !apart(a.pts, b.pts, limits.minGap)) return false;
    }
  }

  for (const [i, hole] of holes.entries()) {
    // A hole must sit wholly inside one piece, with a sturdy rim all round.
    const host = solids.find((solid) => hole.pts.every((p) => inside(p, solid.pts)));
    if (!host || gapBetween(hole.pts, host.pts) < limits.minRim) return false;
    // Holes must not overlap or nearly touch each other.
    for (const other of holes.slice(i + 1)) {
      if (!apart(hole.pts, other.pts, limits.minRim)) return false;
    }
  }
  return true;
};

/** Puzzles up to this date were already played with the original generator. */
const LAST_LEGACY_DATE = '2026-11-17';
/** Puzzles up to this date were played with the second generator (v2). */
const LAST_V2_DATE = '2026-11-19';
/** Puzzles up to this date were played with the third generator (v3); outlines start the day after. */
const LAST_V3_DATE = '2026-11-22';
const FIRST_V4_DATE = '2026-11-23';

/**
 * The five shapes for a date (YYYY-MM-DD). Same for every player, and the
 * round always runs from easiest to hardest.
 */
export const shapesForDate = (date: string): Shape[] => {
  if (date <= LAST_LEGACY_DATE) return legacyShapesForDate(date);
  if (date <= LAST_V2_DATE) return v2ShapesForDate(date);
  if (date <= LAST_V3_DATE) return v3ShapesForDate(date);
  return v4ShapesForDate(date);
};

/** The difficulty measure a given day's puzzle was built with. */
export const difficultyForDate = (date: string, shape: Shape): number =>
  date <= LAST_V2_DATE ? difficulty(shape) : difficultyV3(shape);

/** The second generator, kept so the puzzles of 2026-11-18 and 19 stay the same. */
const v2ShapesForDate = (date: string): Shape[] => {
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

/* ------------------------------------------------------------------ */
/* Third generator (from 2026-11-20)                                   */
/* ------------------------------------------------------------------ */

/** Difficulty targets for each slot, in the units of difficultyV3. */
const TARGETS_V3 = [2.5, 6, 9, 13, 20] as const;

/** Families that can fill each middle slot; the opener and finale come from bags. */
const ELIGIBLE_V3: readonly (readonly Kind[])[] = [
  ['blob', 'polygon'],
  ['polygon', 'star', 'comb', 'spiral'],
  ['star', 'comb', 'spiral', 'framed', 'polygon', 'cluster', 'ortho'],
  ['ortho', 'cluster', 'framed2', 'framed', 'star', 'comb', 'polygon'],
  ['crescent', 'cluster', 'framed2', 'ortho'],
];

/** Openers rotate through these, never the same two days running. */
const OPENER_BAG: readonly Kind[] = ['blob', 'polygon'];
/** The final, hardest shape rotates through these, never the same two days running. */
const FINALE_BAG: readonly Kind[] = ['crescent', 'cluster', 'framed2', 'ortho'];

/** framed and framed2 count as one family for "no repeats within a day". */
const familyOf = (kind: Kind): string => (kind === 'framed2' ? 'framed' : kind);

const FIRST_PUZZLE = '2026-11-17';
const DAY_MS = 86_400_000;
const dayIndex = (date: string): number =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${FIRST_PUZZLE}T00:00:00Z`)) / DAY_MS);

/**
 * A "shuffle bag": every item comes up once, in shuffled order, before any
 * repeats. Across the boundary between bags, nothing from the last third of
 * one bag may appear in the first third of the next, so an item never returns
 * within about a third of a cycle (and never two days running). Worked out
 * from the day alone, so nothing is stored; bags are remembered once built.
 */
const bagCache = new Map<string, unknown[][]>();

const bagOrder = <T>(items: readonly T[], salt: string, block: number): T[] => {
  const key = `${salt}:${items.length}`;
  const built = (bagCache.get(key) ?? []) as T[][];
  const spacing = Math.max(1, Math.floor(items.length / 3));
  for (let b = built.length; b <= block; b++) {
    const order = shuffled(items, `${salt}:${b}`);
    const previous = built[b - 1];
    if (!previous) {
      built.push(order);
      continue;
    }
    const tail = new Set(previous.slice(-spacing));
    const fresh = order.filter((item) => !tail.has(item));
    const recent = order.filter((item) => tail.has(item));
    built.push([...fresh.slice(0, spacing), ...recent, ...fresh.slice(spacing)]);
  }
  bagCache.set(key, built);
  return built[block] ?? [...items];
};

const bagPick = <T>(items: readonly T[], salt: string, index: number): T => {
  const block = Math.floor(index / items.length);
  return bagOrder(items, salt, block)[index % items.length] ?? (items[0] as T);
};

/** One named silhouette, tilted slightly and maybe mirrored. */
const buildSilhouette = (name: string, rng: Rng): Shape => {
  const pick = SILHOUETTES.find((s) => s.name === name) ?? SILHOUETTES[0];
  const flip = pick?.mirror && rng() < 0.5 ? -1 : 1;
  const pts = normalise((pick?.pts ?? []).map((p): Pt => [p[0] * flip, p[1]]));
  return {
    kind: 'silhouette',
    name: pick?.name ?? name,
    rings: fit([{ pts, hole: false }], between(rng, -0.3, 0.3)),
  };
};

type Candidate = { shape: Shape; score: number };

/**
 * The third generator. Each day has exactly one silhouette, dealt from a
 * shuffle bag of every outline so none repeats until all have appeared; it
 * takes the slot that suits its difficulty. The opener and the final shape
 * come from their own bags, so neither repeats yesterday's. Every other shape
 * must score between the opener and the finale, keeping the round in order.
 */
const v3ShapesForDate = (date: string): Shape[] => {
  const index = dayIndex(date);
  const rng = mulberry32(hashString(`halve-it:v3:${date}`));
  const slots = TARGETS_V3.length;

  // The silhouette first: its difficulty decides which slot it fills.
  const silName = bagPick(
    SILHOUETTES.map((s) => s.name),
    'silhouette',
    index
  );
  const silCandidates: Candidate[] = [];
  for (let i = 0; i < CANDIDATES; i++) {
    const shape = buildSilhouette(silName, rng);
    if (isWellFormed(shape)) silCandidates.push({ shape, score: difficultyV3(shape) });
  }
  const byScore = [...silCandidates].sort((a, b) => a.score - b.score);
  const typical = byScore[Math.floor(byScore.length / 2)]?.score ?? TARGETS_V3[2];
  let silSlot = 0;
  TARGETS_V3.forEach((target, slot) => {
    if (Math.abs(typical - target) < Math.abs(typical - (TARGETS_V3[silSlot] ?? 0))) silSlot = slot;
  });

  // Families for every slot.
  const kinds: (Kind | null)[] = Array.from({ length: slots }, () => null);
  kinds[silSlot] = 'silhouette';
  if (silSlot !== slots - 1) kinds[slots - 1] = bagPick(FINALE_BAG, 'finale', index);
  if (silSlot !== 0) kinds[0] = bagPick(OPENER_BAG, 'opener', index);
  const used = new Set(kinds.filter((k): k is Kind => k !== null).map(familyOf));
  for (let slot = slots - 2; slot >= 1; slot--) {
    if (kinds[slot]) continue;
    const options = (ELIGIBLE_V3[slot] ?? []).filter((kind) => !used.has(familyOf(kind)));
    const kind = options[Math.floor(rng() * options.length)] ?? 'polygon';
    used.add(familyOf(kind));
    kinds[slot] = kind;
  }

  /** Best shape of a slot's kind, scoring strictly between `low` and `high`. */
  const choose = (slot: number, low: number, high: number): Candidate => {
    const target = TARGETS_V3[slot] ?? 9;
    const kind = kinds[slot] ?? 'polygon';
    const fits = (c: Candidate) =>
      c.score > low && c.score < high && (slot >= EARLY_SLOTS || !c.shape.rings.some((r) => r.hole));
    const nearest = (list: Candidate[]) =>
      list.reduce<Candidate | null>(
        (best, c) => (!best || Math.abs(c.score - target) < Math.abs(best.score - target) ? c : best),
        null
      );
    if (kind === 'silhouette') {
      return (
        nearest(silCandidates.filter(fits)) ??
        nearest(silCandidates) ?? { shape: buildSilhouette(silName, rng), score: target }
      );
    }
    const found: Candidate[] = [];
    let fallback: Candidate | null = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS * 2 && found.length < CANDIDATES; attempt++) {
      const shape = build(kind, rng);
      if (!isWellFormed(shape)) continue;
      const candidate = { shape, score: difficultyV3(shape) };
      if (fits(candidate)) found.push(candidate);
      else if (!fallback || Math.abs(candidate.score - target) < Math.abs(fallback.score - target)) {
        fallback = candidate;
      }
    }
    return nearest(found) ?? fallback ?? { shape: build('blob', rng), score: 0 };
  };

  // The finale first, then the opener below it, then the middle slots between them.
  const picked: Candidate[] = [];
  const finale = choose(slots - 1, -Infinity, Infinity);
  const opener = choose(0, -Infinity, finale.score);
  picked[slots - 1] = finale;
  picked[0] = opener;
  // Each middle slot must beat the one before it, so the round only gets harder.
  for (let slot = 1; slot <= slots - 2; slot++) {
    picked[slot] = choose(slot, picked[slot - 1]?.score ?? opener.score, finale.score);
  }
  return picked.sort((a, b) => a.score - b.score).map((p) => p.shape);
};

/** An outline placed on the board, tilted a little unless the tilt would make it unfair. */
const placeOutline = (outline: Outline, rng: Rng): Shape => {
  const tilted: Shape = { kind: 'outline', name: outline.id, rings: fit(outline.rings, between(rng, -0.25, 0.25)) };
  if (isWellFormed(tilted, OUTLINE_QUALITY)) return tilted;
  return { kind: 'outline', name: outline.id, rings: fit(outline.rings, 0) };
};

/**
 * The fourth generator: five recognisable outlines a day (see outlines.ts for
 * how they're dealt), ordered from easiest to hardest.
 */
const v4ShapesForDate = (date: string): Shape[] => {
  const rng = mulberry32(hashString(`v4:${date}`));
  return outlinesForDay(dayIndex(date) - dayIndex(FIRST_V4_DATE))
    .map((outline) => {
      const shape = placeOutline(outline, rng);
      return { shape, score: difficultyV3(shape) };
    })
    .sort((a, b) => a.score - b.score)
    .map((placed) => placed.shape);
};
