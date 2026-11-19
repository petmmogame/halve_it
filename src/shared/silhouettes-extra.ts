import type { Pt } from './geometry';

/**
 * The second batch of recognisable outlines: countries, nature, animals,
 * everyday objects and food. Drawn like the originals, in their own units
 * with y pointing down; the generator scales, centres and tilts them.
 */
export type ExtraSilhouette = { name: string; label: string; pts: Pt[]; mirror: boolean };

const TAU = Math.PI * 2;

/* ---------------------------------------------------------------- */
/* Drawing helpers                                                   */
/* ---------------------------------------------------------------- */

type Part =
  | { circle: [number, number, number] }
  | { poly: Pt[] };

/** An axis-aligned rectangle as a convex polygon. */
const rect = (x0: number, y0: number, x1: number, y1: number): Part => ({
  poly: [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ],
});

/** An ellipse as a convex polygon, optionally turned by `turn` radians. */
const ellipse = (cx: number, cy: number, rx: number, ry: number, turn = 0): Part => ({
  poly: Array.from({ length: 24 }, (_, i): Pt => {
    const t = (i / 24) * TAU;
    const x = Math.cos(t) * rx;
    const y = Math.sin(t) * ry;
    return [cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)];
  }),
});

/** Far end of a ray from (cx, cy) in direction (dx, dy) through a convex polygon, or 0. */
const exitAlong = (poly: Pt[], cx: number, cy: number, dx: number, dy: number): number => {
  let enter = -Infinity;
  let exit = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (!a || !b) continue;
    // Outward normal for either winding: pick the side away from the centroid.
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    let nx = ey;
    let ny = -ex;
    const mid = poly.reduce((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length], [0, 0]);
    if ((a[0] - (mid[0] ?? 0)) * nx + (a[1] - (mid[1] ?? 0)) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const denom = nx * dx + ny * dy;
    const dist = nx * (a[0] - cx) + ny * (a[1] - cy);
    if (Math.abs(denom) < 1e-12) {
      if (dist < 0) return 0;
      continue;
    }
    const t = dist / denom;
    if (denom > 0) exit = Math.min(exit, t);
    else enter = Math.max(enter, t);
  }
  return exit >= Math.max(enter, 0) ? exit : 0;
};

/**
 * Outline of a union of circles and convex polygons, traced by casting rays
 * from a centre that can see the whole outline.
 */
const union = (parts: Part[], cx: number, cy: number, steps = 240): Pt[] =>
  Array.from({ length: steps }, (_, i): Pt => {
    const t = (i / steps) * TAU;
    const dx = Math.cos(t);
    const dy = Math.sin(t);
    let reach = 0;
    for (const part of parts) {
      if ('circle' in part) {
        const [x, y, r] = part.circle;
        const ox = cx - x;
        const oy = cy - y;
        const b = ox * dx + oy * dy;
        const c = ox * ox + oy * oy - r * r;
        const disc = b * b - c;
        if (disc >= 0) reach = Math.max(reach, -b + Math.sqrt(disc));
      } else {
        reach = Math.max(reach, exitAlong(part.poly, cx, cy, dx, dy));
      }
    }
    return [cx + dx * reach, cy + dy * reach];
  });

/**
 * A left-right symmetric outline from its right half, listed from the top of
 * the centre line, down the right side, to the bottom of the centre line.
 */
const sym = (half: Pt[]): Pt[] => {
  const mirror = half
    .slice(1, -1)
    .reverse()
    .map((p): Pt => [-p[0], p[1]]);
  return [...half, ...mirror];
};

/** A map outline from longitude and latitude, squashed for the latitude's scale. */
const map = (lonLat: [number, number][]): Pt[] => {
  const mid = lonLat.reduce((s, p) => s + p[1], 0) / lonLat.length;
  const squash = Math.cos((mid * Math.PI) / 180);
  return lonLat.map((p): Pt => [p[0] * squash, -p[1]]);
};

/* ---------------------------------------------------------------- */
/* Countries and states                                              */
/* ---------------------------------------------------------------- */

const africa = map([
  [-17.5, 14.7], [-16.8, 21.0], [-13.0, 27.5], [-9.6, 30.4], [-6.8, 34.0], [-5.9, 35.8], [-1.0, 35.7],
  [3.0, 36.8], [10.2, 37.2], [11.0, 35.2], [10.2, 33.8], [15.2, 32.3], [18.5, 30.3], [20.0, 32.1],
  [25.2, 31.6], [29.9, 31.2], [32.3, 31.3], [33.5, 27.2], [35.6, 23.9], [37.2, 19.6], [39.3, 15.7],
  [43.1, 12.7], [44.5, 10.4], [51.2, 11.8], [49.6, 8.0], [48.0, 5.0], [45.3, 2.0], [42.5, -0.4],
  [39.7, -4.0], [39.3, -6.8], [40.5, -10.5], [40.6, -15.0], [37.0, -17.9], [34.8, -19.8], [35.5, -23.9],
  [32.6, -25.9], [31.0, -29.9], [25.6, -33.9], [20.0, -34.8], [18.4, -33.9], [17.9, -30.0], [15.1, -26.6],
  [14.5, -22.9], [11.8, -17.2], [13.4, -12.6], [13.2, -8.8], [12.3, -6.1], [9.5, 0.4], [9.7, 4.0],
  [6.2, 4.3], [3.4, 6.4], [0.0, 5.6], [-4.0, 5.3], [-7.6, 4.4], [-10.8, 6.3], [-13.2, 8.5],
  [-15.6, 11.9], [-17.1, 13.0],
]);

const southAmerica = map([
  [-77.0, 8.6], [-75.5, 10.4], [-71.6, 12.4], [-71.6, 10.6], [-68.0, 10.5], [-63.0, 10.7], [-61.0, 8.5],
  [-57.5, 6.0], [-52.3, 5.0], [-50.0, 1.8], [-48.5, -1.3], [-44.3, -2.5], [-38.5, -3.7], [-34.8, -7.1],
  [-35.0, -9.6], [-38.5, -13.0], [-39.0, -17.5], [-40.3, -20.3], [-43.2, -22.9], [-46.3, -24.0],
  [-48.5, -27.6], [-51.0, -30.5], [-53.4, -33.7], [-56.2, -34.9], [-58.4, -34.6], [-57.5, -38.0],
  [-62.3, -38.7], [-65.0, -42.5], [-67.5, -46.0], [-69.2, -51.6], [-67.3, -55.5], [-70.5, -55.0],
  [-73.5, -52.0], [-75.5, -47.0], [-73.5, -42.5], [-73.2, -37.0], [-71.6, -33.0], [-71.3, -29.9],
  [-70.4, -23.6], [-70.3, -18.5], [-76.2, -14.0], [-77.0, -12.0], [-79.0, -8.1], [-81.3, -4.6],
  [-80.0, -2.2], [-80.1, 0.8], [-78.9, 1.8], [-77.5, 4.0], [-77.4, 7.0],
]);

const india = map([
  [68.8, 24.3], [68.5, 23.6], [69.0, 22.3], [70.5, 20.8], [72.6, 21.1], [72.8, 19.0], [73.8, 15.5],
  [74.8, 12.9], [76.2, 9.9], [77.5, 8.1], [78.1, 8.8], [79.8, 10.3], [80.3, 13.1], [80.1, 15.5],
  [82.3, 16.9], [83.3, 17.7], [85.8, 19.8], [87.0, 21.5], [88.3, 22.0], [89.0, 21.8], [89.8, 26.7],
  [88.0, 27.8], [84.0, 28.3], [80.5, 29.9], [78.9, 31.2], [77.8, 35.5], [74.5, 37.0], [73.6, 34.6],
  [74.6, 31.6], [71.4, 28.0], [69.5, 26.8], [70.6, 25.5],
]);

const france = map([
  [-4.7, 48.4], [-1.6, 49.6], [1.9, 50.9], [2.6, 51.1], [4.2, 49.9], [6.1, 49.5], [8.2, 48.9],
  [7.6, 47.6], [6.1, 46.1], [7.0, 45.2], [7.5, 43.8], [6.0, 43.1], [4.8, 43.4], [3.1, 42.4],
  [-1.8, 43.4], [-1.2, 46.1], [-2.2, 47.3], [-4.4, 47.8],
]);

const iberia = map([
  [-9.3, 43.0], [-7.0, 43.6], [-3.8, 43.5], [-1.8, 43.4], [0.7, 42.8], [3.2, 42.3], [2.2, 41.4],
  [0.9, 40.7], [-0.3, 39.5], [0.2, 38.7], [-0.7, 37.6], [-2.1, 36.7], [-4.4, 36.7], [-5.6, 36.0],
  [-6.3, 36.5], [-7.4, 37.2], [-8.9, 37.0], [-9.5, 38.7], [-8.9, 40.2], [-8.7, 41.2], [-8.9, 42.1],
]);

const greatBritain = map([
  [-5.7, 50.1], [-3.5, 50.3], [1.3, 51.1], [1.7, 52.6], [0.3, 53.5], [-1.5, 55.0], [-2.0, 55.8],
  [-3.1, 56.0], [-1.8, 57.5], [-3.0, 58.6], [-5.0, 58.6], [-5.7, 57.0], [-5.6, 56.0], [-4.9, 55.0],
  [-3.0, 54.9], [-3.4, 54.4], [-3.0, 53.4], [-4.6, 53.3], [-4.0, 52.5], [-5.3, 51.8], [-3.2, 51.4],
  [-4.6, 51.0],
]);

const texas = map([
  [-106.6, 32.0], [-103.0, 32.0], [-103.0, 36.5], [-100.0, 36.5], [-100.0, 34.6], [-97.0, 33.7],
  [-94.0, 33.6], [-94.0, 31.0], [-93.8, 29.7], [-94.8, 29.3], [-97.2, 27.8], [-97.4, 25.9],
  [-99.5, 27.5], [-101.0, 29.8], [-103.0, 29.0], [-104.5, 29.7], [-106.6, 31.8],
]);

const florida = map([
  [-87.6, 31.0], [-85.0, 31.0], [-82.2, 30.6], [-81.5, 30.7], [-80.6, 28.4], [-80.0, 26.7],
  [-80.4, 25.2], [-81.1, 25.1], [-81.8, 26.1], [-82.6, 27.8], [-82.8, 29.2], [-84.0, 30.0],
  [-85.4, 29.7], [-86.5, 30.4], [-87.4, 30.4],
]);

const usa = map([
  [-124.7, 48.4], [-123.0, 49.0], [-95.2, 49.0], [-89.6, 48.0], [-84.8, 46.5], [-82.5, 41.7],
  [-79.0, 43.3], [-76.5, 44.2], [-71.5, 45.0], [-67.8, 47.1], [-67.0, 44.8], [-70.6, 42.6],
  [-70.0, 41.7], [-74.0, 40.6], [-75.5, 38.5], [-76.0, 37.0], [-75.5, 35.2], [-78.0, 33.9],
  [-81.0, 32.0], [-81.5, 30.7], [-80.6, 28.4], [-80.0, 26.7], [-80.4, 25.2], [-81.8, 26.1],
  [-82.6, 27.8], [-84.0, 30.0], [-86.5, 30.4], [-89.6, 30.2], [-89.2, 29.0], [-91.0, 29.6],
  [-93.8, 29.7], [-94.8, 29.3], [-97.2, 27.8], [-97.4, 25.9], [-99.5, 27.5], [-101.0, 29.8],
  [-103.0, 29.0], [-104.5, 29.7], [-106.6, 31.8], [-108.2, 31.3], [-111.0, 31.3], [-114.8, 32.5],
  [-117.1, 32.5], [-118.5, 34.0], [-120.6, 34.6], [-122.4, 37.8], [-123.8, 39.8], [-124.4, 42.0],
  [-124.0, 46.2],
]);

/* ---------------------------------------------------------------- */
/* Nature                                                            */
/* ---------------------------------------------------------------- */

const oak = union(
  [
    { circle: [0, -0.35, 0.45] },
    { circle: [-0.42, -0.1, 0.34] },
    { circle: [0.42, -0.1, 0.34] },
    { circle: [-0.22, -0.65, 0.32] },
    { circle: [0.25, -0.62, 0.3] },
    rect(-0.13, 0, 0.13, 0.85),
  ],
  0,
  -0.15
);

const apple = union(
  [
    { circle: [-0.24, 0.12, 0.46] },
    { circle: [0.24, 0.12, 0.46] },
    { circle: [0, 0.32, 0.4] },
    ellipse(0.2, -0.5, 0.22, 0.1, -0.5),
    rect(-0.04, -0.55, 0.04, -0.2),
  ],
  0,
  0.1
);

const pear = union(
  [
    { circle: [0, 0.35, 0.5] },
    { circle: [0, -0.2, 0.33] },
    ellipse(0, 0.05, 0.38, 0.4),
    rect(-0.04, -0.75, 0.04, -0.45),
  ],
  0,
  0.1
);

const cactus: Pt[] = [
  [-0.18, -0.9], [-0.1, -1], [0.1, -1], [0.18, -0.9], [0.18, -0.15], [0.36, -0.15], [0.36, -0.6],
  [0.42, -0.68], [0.54, -0.68], [0.6, -0.6], [0.6, 0.1], [0.18, 0.1], [0.18, 1], [-0.18, 1],
  [-0.18, 0.35], [-0.6, 0.35], [-0.6, -0.4], [-0.54, -0.48], [-0.42, -0.48], [-0.36, -0.4],
  [-0.36, 0.1], [-0.18, 0.1],
];

const mapleLeaf = sym([
  [0, -1], [0.12, -0.62], [0.3, -0.75], [0.28, -0.4], [0.62, -0.55], [0.55, -0.3], [0.85, -0.2],
  [0.62, 0.05], [0.7, 0.2], [0.35, 0.2], [0.4, 0.42], [0.08, 0.35], [0.07, 0.75], [0, 0.75],
]);

const flower = union(
  [
    ...Array.from({ length: 5 }, (_, i): Part => {
      const a = -Math.PI / 2 + (i / 5) * TAU;
      return { circle: [Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.4] };
    }),
    { circle: [0, 0, 0.35] },
  ],
  0,
  0
);

const acorn = union(
  [
    ellipse(0, 0.25, 0.48, 0.58),
    ellipse(0, -0.32, 0.62, 0.26),
    rect(-0.05, -0.75, 0.05, -0.5),
  ],
  0,
  0
);

/* ---------------------------------------------------------------- */
/* Animals                                                           */
/* ---------------------------------------------------------------- */

const bird = union(
  [
    ellipse(0, 0.1, 0.62, 0.38),
    { circle: [0.5, -0.32, 0.27] },
    { poly: [[0.72, -0.4], [1.0, -0.3], [0.74, -0.24]] },
    { poly: [[-0.5, 0], [-1.0, -0.35], [-0.95, 0.15]] },
  ],
  0.05,
  0
);

const rabbit = union(
  [
    { circle: [0, 0.4, 0.55] },
    { circle: [0.25, -0.25, 0.32] },
    ellipse(0.12, -0.8, 0.1, 0.32, -0.15),
    ellipse(0.4, -0.78, 0.1, 0.32, 0.25),
    { circle: [-0.55, 0.55, 0.14] },
  ],
  0.1,
  0.1
);

const whale = union(
  [
    ellipse(-0.1, 0.1, 0.75, 0.38),
    // The tail fluke as two triangles, since each part must be convex.
    { poly: [[0.55, -0.05], [1.0, -0.42], [0.86, 0.05]] },
    { poly: [[0.55, 0.05], [0.86, 0.0], [1.05, 0.32]] },
    { circle: [-0.55, -0.02, 0.33] },
  ],
  0,
  0.05
);

const butterfly = union(
  [
    ellipse(-0.42, -0.32, 0.42, 0.34, 0.5),
    ellipse(0.42, -0.32, 0.42, 0.34, -0.5),
    ellipse(-0.32, 0.38, 0.3, 0.26, -0.5),
    ellipse(0.32, 0.38, 0.3, 0.26, 0.5),
    ellipse(0, 0, 0.09, 0.6),
  ],
  0,
  0
);

const snail = union(
  [
    { circle: [-0.1, -0.1, 0.5] },
    { poly: [[-0.75, 0.32], [0.95, 0.32], [0.95, 0.5], [-0.75, 0.5]] },
    ellipse(0.75, 0.18, 0.2, 0.28),
  ],
  0,
  0.1
);

const turtle = union(
  [
    ellipse(0, 0, 0.6, 0.42),
    { circle: [0.78, -0.08, 0.2] },
    { circle: [-0.4, 0.4, 0.15] },
    { circle: [0.4, 0.4, 0.15] },
    { circle: [-0.4, -0.38, 0.15] },
    { circle: [0.4, -0.38, 0.15] },
    { poly: [[-0.55, -0.05], [-0.85, 0.05], [-0.55, 0.12]] },
  ],
  0,
  0
);

const duck = union(
  [
    ellipse(-0.1, 0.25, 0.65, 0.38),
    { circle: [0.42, -0.35, 0.28] },
    { poly: [[0.62, -0.38], [0.95, -0.3], [0.62, -0.22]] },
    { poly: [[-0.6, 0.1], [-0.92, -0.15], [-0.7, 0.35]] },
  ],
  0,
  0.05
);

/* ---------------------------------------------------------------- */
/* Objects                                                           */
/* ---------------------------------------------------------------- */

const key: Pt[] = (() => {
  const bow: Pt[] = Array.from({ length: 30 }, (_, i): Pt => {
    const a = 0.42 + (i / 29) * (TAU - 0.84);
    return [-0.55 + Math.cos(a) * 0.42, Math.sin(a) * 0.42];
  });
  return [...bow, [0.9, -0.17], [0.9, 0.5], [0.68, 0.5], [0.68, 0.17], [0.5, 0.17], [0.5, 0.42], [0.3, 0.42], [0.3, 0.17]];
})();

const bell = sym([
  [0, -1], [0.14, -0.94], [0.14, -0.8], [0.36, -0.7], [0.5, -0.42], [0.55, 0.15], [0.78, 0.48],
  [0.78, 0.6], [0.16, 0.6], [0.14, 0.76], [0, 0.8],
]);

const guitar = union(
  [
    { circle: [0, 0.45, 0.48] },
    { circle: [0, -0.12, 0.36] },
    rect(-0.08, -1.0, 0.08, -0.3),
    rect(-0.14, -1.2, 0.14, -0.95),
  ],
  0,
  0.2,
  360
);

const teapot = union(
  [
    ellipse(0, 0.1, 0.55, 0.45),
    { poly: [[0.45, 0.0], [0.95, -0.42], [1.0, -0.32], [0.55, 0.3]] },
    ellipse(-0.6, 0.05, 0.22, 0.3),
    ellipse(0, -0.38, 0.3, 0.1),
    { circle: [0, -0.52, 0.09] },
  ],
  0,
  0.05
);

const umbrella = (() => {
  const top: Pt[] = Array.from({ length: 25 }, (_, i): Pt => {
    const a = Math.PI + (i / 24) * Math.PI;
    return [Math.cos(a), Math.sin(a) * 0.8 - 0.1];
  });
  // Scalloped hem from right to left, then the handle down the middle.
  const hem: Pt[] = [];
  for (let k = 0; k < 4; k++) {
    const x0 = 1 - k * 0.5;
    hem.push([x0 - 0.25, -0.02]);
    if (k === 1) hem.push([0.08, -0.1], [0.08, 0.8], [-0.08, 0.8], [-0.08, -0.1]);
    hem.push([x0 - 0.5, -0.1]);
  }
  return [...top, ...hem.slice(0, -1)];
})();

const rocket = sym([
  [0, -1], [0.15, -0.8], [0.25, -0.5], [0.25, 0.4], [0.5, 0.72], [0.5, 0.95], [0.25, 0.8], [0.15, 0.95], [0, 0.9],
]);

const boot: Pt[] = [
  [-0.42, -1], [0.12, -1], [0.12, 0.18], [0.66, 0.32], [0.88, 0.55], [0.88, 0.85], [-0.46, 0.85], [-0.46, 0.2],
];

const lightBulb = union(
  [
    { circle: [0, -0.25, 0.62] },
    { poly: [[-0.32, 0.2], [0.32, 0.2], [0.24, 0.55], [-0.24, 0.55]] },
    rect(-0.24, 0.55, 0.24, 0.85),
  ],
  0,
  0
);

const mitten = union(
  [ellipse(0.05, -0.1, 0.45, 0.7), ellipse(-0.38, 0.12, 0.17, 0.36, 0.45), rect(-0.36, 0.35, 0.46, 0.85)],
  0,
  0.05
);

const hourglass = sym([
  [0, -1], [0.62, -1], [0.62, -0.84], [0.5, -0.84], [0.14, -0.08], [0.14, 0.08], [0.5, 0.84],
  [0.62, 0.84], [0.62, 1], [0, 1],
]);

/* ---------------------------------------------------------------- */
/* Food                                                              */
/* ---------------------------------------------------------------- */

const pizza: Pt[] = (() => {
  const crust: Pt[] = Array.from({ length: 16 }, (_, i): Pt => {
    const a = -Math.PI / 2 - 0.62 + (i / 15) * 1.24;
    return [Math.cos(a) * 1.8, Math.sin(a) * 1.8 + 1.0];
  });
  return [[0, 1], ...crust];
})();

const iceCream = union(
  [
    { poly: [[-0.42, -0.05], [0.42, -0.05], [0, 1]] },
    { circle: [0, -0.35, 0.46] },
    { circle: [-0.3, -0.18, 0.24] },
    { circle: [0.3, -0.18, 0.24] },
  ],
  0,
  -0.15
);

const strawberry = union(
  [
    { poly: [[-0.62, -0.35], [0.62, -0.35], [0.3, 0.55], [0, 0.85], [-0.3, 0.55]] },
    { circle: [-0.32, -0.25, 0.32] },
    { circle: [0.32, -0.25, 0.32] },
    ellipse(-0.22, -0.62, 0.22, 0.08, -0.4),
    ellipse(0.22, -0.62, 0.22, 0.08, 0.4),
    ellipse(0, -0.68, 0.08, 0.2),
  ],
  0,
  -0.1
);

const lemon = union([ellipse(0, 0, 0.75, 0.52), { poly: [[0.7, -0.1], [0.98, 0], [0.7, 0.1]] }, { poly: [[-0.7, -0.1], [-0.98, 0], [-0.7, 0.1]] }], 0, 0);

export const EXTRA_SILHOUETTES: readonly ExtraSilhouette[] = [
  { name: 'africa', label: 'Africa', pts: africa, mirror: false },
  { name: 'south-america', label: 'South America', pts: southAmerica, mirror: false },
  { name: 'india', label: 'India', pts: india, mirror: false },
  { name: 'france', label: 'France', pts: france, mirror: false },
  { name: 'iberia', label: 'Spain and Portugal', pts: iberia, mirror: false },
  { name: 'great-britain', label: 'Great Britain', pts: greatBritain, mirror: false },
  { name: 'texas', label: 'Texas', pts: texas, mirror: false },
  { name: 'florida', label: 'Florida', pts: florida, mirror: false },
  { name: 'usa', label: 'the USA', pts: usa, mirror: false },
  { name: 'oak', label: 'an oak tree', pts: oak, mirror: true },
  { name: 'apple', label: 'an apple', pts: apple, mirror: true },
  { name: 'pear', label: 'a pear', pts: pear, mirror: true },
  { name: 'cactus', label: 'a cactus', pts: cactus, mirror: true },
  { name: 'maple-leaf', label: 'a maple leaf', pts: mapleLeaf, mirror: false },
  { name: 'flower', label: 'a flower', pts: flower, mirror: true },
  { name: 'acorn', label: 'an acorn', pts: acorn, mirror: true },
  { name: 'bird', label: 'a bird', pts: bird, mirror: true },
  { name: 'rabbit', label: 'a rabbit', pts: rabbit, mirror: true },
  { name: 'whale', label: 'a whale', pts: whale, mirror: true },
  { name: 'butterfly', label: 'a butterfly', pts: butterfly, mirror: false },
  { name: 'snail', label: 'a snail', pts: snail, mirror: true },
  { name: 'turtle', label: 'a turtle', pts: turtle, mirror: true },
  { name: 'duck', label: 'a duck', pts: duck, mirror: true },
  { name: 'key', label: 'a key', pts: key, mirror: true },
  { name: 'bell', label: 'a bell', pts: bell, mirror: false },
  { name: 'guitar', label: 'a guitar', pts: guitar, mirror: false },
  { name: 'teapot', label: 'a teapot', pts: teapot, mirror: true },
  { name: 'umbrella', label: 'an umbrella', pts: umbrella, mirror: false },
  { name: 'rocket', label: 'a rocket', pts: rocket, mirror: false },
  { name: 'boot', label: 'a boot', pts: boot, mirror: true },
  { name: 'light-bulb', label: 'a light bulb', pts: lightBulb, mirror: false },
  { name: 'mitten', label: 'a mitten', pts: mitten, mirror: true },
  { name: 'hourglass', label: 'an hourglass', pts: hourglass, mirror: false },
  { name: 'pizza', label: 'a pizza slice', pts: pizza, mirror: false },
  { name: 'ice-cream', label: 'an ice cream', pts: iceCream, mirror: false },
  { name: 'strawberry', label: 'a strawberry', pts: strawberry, mirror: false },
  { name: 'lemon', label: 'a lemon', pts: lemon, mirror: false },
];
