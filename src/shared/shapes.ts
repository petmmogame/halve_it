import type { Pt, Ring, Shape } from './geometry';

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
 * The five shapes for a date (YYYY-MM-DD). Same for every player, and they
 * get stranger as the round goes on.
 */
export const shapesForDate = (date: string): Shape[] => {
  const rng = mulberry32(hashString(`halve-it:${date}`));
  const coin = (a: Kind, b: Kind): [Kind, Kind] => (rng() < 0.5 ? [a, b] : [b, a]);
  const [angular, otherAngular] = coin('ortho', 'star');
  const [curvy, otherCurvy] = coin('blob', 'crescent');
  const [late, finale] = coin('holed', 'pair');
  const fourth = rng() < 0.5 ? otherAngular : otherCurvy;
  const kinds: Kind[] = ['polygon', angular, curvy, rng() < 0.5 ? fourth : late, finale];
  return kinds.map((kind) => build(kind, rng));
};
