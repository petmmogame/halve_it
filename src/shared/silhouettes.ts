import type { Pt } from './geometry';

/**
 * Recognisable outlines for the "silhouette" shape family. Each is drawn in its
 * own units with y pointing down; the generator scales, centres and tilts them.
 * They only ever tilt slightly, so they stay recognisable;
 * `mirror` says whether flipping left-to-right still looks right.
 */
export type Silhouette = { name: string; pts: Pt[]; mirror: boolean };

/** Display names, for showing players what they are cutting. */
export const SILHOUETTE_LABELS: Record<string, string> = {
  heart: 'a heart',
  drop: 'a raindrop',
  cloud: 'a cloud',
  ghost: 'a ghost',
  cat: 'a cat',
  house: 'a house',
  fish: 'a fish',
  bolt: 'a lightning bolt',
  mushroom: 'a mushroom',
  tree: 'a pine tree',
  crown: 'a crown',
  arrow: 'an arrow',
  australia: 'Australia',
  italy: 'Italy',
};

const TAU = Math.PI * 2;

const curve = (steps: number, f: (t: number) => Pt): Pt[] =>
  Array.from({ length: steps }, (_, i) => f((i / steps) * TAU));

/** Outline of a union of circles, traced as rays from a centre that sees all of it. */
const circles = (parts: [number, number, number][], cx: number, cy: number, steps = 72): Pt[] =>
  curve(steps, (t) => {
    const dx = Math.cos(t);
    const dy = Math.sin(t);
    let reach = 0;
    for (const [x, y, r] of parts) {
      // Far intersection of the ray (cx, cy) + s·(dx, dy) with this circle.
      const ox = cx - x;
      const oy = cy - y;
      const b = ox * dx + oy * dy;
      const c = ox * ox + oy * oy - r * r;
      const disc = b * b - c;
      if (disc >= 0) reach = Math.max(reach, -b + Math.sqrt(disc));
    }
    return [cx + dx * reach, cy + dy * reach];
  });

const heart = curve(64, (t) => [
  16 * Math.sin(t) ** 3,
  -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
]);

const drop = curve(56, (t) => [Math.sin(t) * (1 - Math.cos(t)) * 0.55, -Math.cos(t)]);

const cloud = circles(
  [
    [-0.55, 0.12, 0.38],
    [-0.12, -0.18, 0.5],
    [0.38, -0.05, 0.42],
    [0.72, 0.18, 0.3],
    [0.1, 0.22, 0.4],
  ],
  0.08,
  0.05
);

const ghostTop = curve(40, (t) => [Math.cos(t / 2) * 1, -Math.sin(t / 2) * 1]).filter((p) => p[1] <= 0);
const ghost: Pt[] = [
  ...ghostTop,
  [-1, 0.9],
  [-0.66, 0.62],
  [-0.33, 0.9],
  [0, 0.62],
  [0.33, 0.9],
  [0.66, 0.62],
  [1, 0.9],
].map((p): Pt => [p[0], p[1]]);

/** A round head with two pointed ears: the arc runs round the bottom, the ears close the top. */
const catHead: Pt[] = [
  ...Array.from({ length: 48 }, (_, i): Pt => {
    const t = -0.6 + (i / 47) * (Math.PI + 1.2);
    return [Math.cos(t) * 0.8, 0.15 + Math.sin(t) * 0.8];
  }),
  [-0.74, -0.98],
  [-0.26, -0.6],
  [0.26, -0.6],
  [0.74, -0.98],
];

export const SILHOUETTES: readonly Silhouette[] = [
  { name: 'heart', pts: heart, mirror: true },
  { name: 'drop', pts: drop, mirror: true },
  { name: 'cloud', pts: cloud, mirror: true },
  { name: 'ghost', pts: ghost, mirror: true },
  { name: 'cat', pts: catHead, mirror: true },
  {
    name: 'house',
    pts: [
      [0, -50],
      [52, -8],
      [40, -8],
      [40, 45],
      [-40, 45],
      [-40, -8],
      [-52, -8],
      [-26, -29],
      [-26, -46],
      [-14, -46],
      [-14, -39],
    ],
    mirror: true,
  },
  {
    name: 'fish',
    pts: [
      [-55, 0],
      [-35, -22],
      [-5, -30],
      [25, -22],
      [40, -8],
      [62, -28],
      [56, 0],
      [62, 28],
      [40, 8],
      [25, 22],
      [-5, 30],
      [-35, 22],
    ],
    mirror: true,
  },
  {
    name: 'bolt',
    pts: [
      [22, -60],
      [-50, 18],
      [-2, 18],
      [-20, 60],
      [50, -20],
      [2, -20],
    ],
    mirror: true,
  },
  {
    name: 'mushroom',
    pts: [
      ...curve(40, (t) => [Math.cos(t / 2) * 55, -Math.sin(t / 2) * 42 - 4]).filter((p) => p[1] <= -4),
      [-55, -4],
      [-18, -4],
      [-22, 46],
      [22, 46],
      [18, -4],
      [55, -4],
    ],
    mirror: true,
  },
  {
    name: 'tree',
    pts: [
      [0, -60],
      [24, -26],
      [12, -26],
      [36, 6],
      [20, 6],
      [46, 40],
      [9, 40],
      [9, 58],
      [-9, 58],
      [-9, 40],
      [-46, 40],
      [-20, 6],
      [-36, 6],
      [-12, -26],
      [-24, -26],
    ],
    mirror: true,
  },
  {
    name: 'crown',
    pts: [
      [-50, 34],
      [-56, -30],
      [-28, 0],
      [0, -42],
      [28, 0],
      [56, -30],
      [50, 34],
    ],
    mirror: true,
  },
  {
    name: 'arrow',
    pts: [
      [-58, -14],
      [14, -14],
      [14, -38],
      [60, 0],
      [14, 38],
      [14, 14],
      [-58, 14],
    ],
    mirror: true,
  },
  {
    // Mainland Australia, traced from longitude and latitude (x scaled for latitude).
    name: 'australia',
    pts: (
      [
        [114.1, 21.8], [116.7, 20.6], [121.0, 19.5], [122.2, 17.9], [123.6, 16.2], [125.0, 14.6],
        [127.0, 13.9], [128.2, 14.9], [129.6, 14.9], [130.3, 12.6], [132.6, 11.5], [135.5, 12.0],
        [136.9, 12.3], [135.9, 13.4], [135.5, 14.9], [137.5, 16.1], [139.3, 17.4], [140.8, 17.4],
        [141.6, 15.0], [141.6, 12.6], [142.5, 10.7], [143.5, 13.0], [143.8, 14.4], [145.4, 15.0],
        [145.9, 17.0], [146.8, 19.2], [149.2, 21.1], [150.7, 22.5], [151.3, 23.8], [153.1, 25.9],
        [153.6, 28.6], [153.0, 31.5], [151.2, 33.9], [150.2, 35.8], [149.9, 37.5], [147.9, 37.9],
        [146.4, 39.1], [144.9, 38.1], [143.5, 38.8], [141.0, 38.3], [139.7, 37.2], [139.3, 35.6],
        [138.5, 35.6], [138.5, 34.9], [137.8, 32.6], [137.4, 35.2], [135.9, 34.8], [135.2, 33.0],
        [133.6, 32.1], [131.2, 31.5], [128.9, 31.7], [126.0, 32.3], [124.0, 33.0], [121.9, 33.9],
        [119.9, 34.0], [117.9, 35.1], [115.0, 34.3], [115.7, 33.3], [115.8, 32.0], [115.0, 30.0],
        [114.6, 28.8], [113.6, 26.6], [113.7, 24.0],
      ] as Pt[]
    ).map((p): Pt => [p[0] * 0.89, p[1]]),
    mirror: false,
  },
  {
    // Mainland Italy, the boot, traced the same way.
    name: 'italy',
    pts: (
      [
        [7.5, 43.8], [8.9, 44.4], [10.2, 43.9], [10.5, 42.9], [11.1, 42.4], [12.3, 41.7], [13.0, 41.2],
        [14.0, 40.8], [14.9, 40.3], [15.6, 40.0], [15.8, 39.2], [15.6, 38.2], [16.1, 37.9], [16.6, 38.4],
        [17.1, 39.0], [16.5, 39.7], [17.2, 40.5], [18.0, 40.0], [18.5, 40.1], [18.5, 40.6], [17.9, 40.7],
        [16.9, 41.1], [16.0, 41.9], [15.0, 42.0], [14.2, 42.5], [13.6, 43.5], [12.3, 44.6], [12.4, 45.4],
        [13.7, 45.6], [13.0, 46.5], [12.2, 47.0], [10.5, 46.8], [9.0, 46.5], [8.4, 46.4], [7.0, 45.9],
        [6.7, 45.0], [7.0, 44.2],
      ] as Pt[]
    ).map((p): Pt => [p[0] * 0.73, -p[1]]),
    mirror: false,
  },
];
