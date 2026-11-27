/**
 * The featuring video for Reddit's game catalog, drawn frame by frame on a
 * canvas: the cut title, three cuts that get closer (Butchered, Clean cut,
 * Perfect halves!), then the title again, closing seamlessly into the loop.
 * `drawFrame(ctx, seconds)` draws any moment, so the recorder can encode every
 * frame at an exact time. The shapes and cuts use the game's own geometry.
 */
import { type Cut, type Pt, type Ring, type Shape, halvingCut, leftShare } from '../../src/shared/geometry';
import { formatPct } from '../../src/shared/api';
import { placeOutline } from './place';

export const WIDTH = 1500;
export const HEIGHT = 1000;
export const DURATION = 11;

const SAND = '#EFD9B4';
const PERI = '#B2C4FF';
const BLADE = '#FF5A44';
const FONT = 'Outfit';
const WHIP = 0.22;

type Ctx = CanvasRenderingContext2D;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3;
const easeInOut = (x: number): number => {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c ** 3 : 1 - (-2 * c + 2) ** 3 / 2;
};
const easeOutBack = (x: number): number => {
  const c = clamp01(x) - 1;
  return 1 + 2.70158 * c ** 3 + 1.70158 * c ** 2;
};
// The board's own part-and-settle curve (src/client/components/Board.tsx).
const springOut = (x: number): number => {
  const c = clamp01(x) - 1;
  return 1 + 2.4 * c ** 3 + 1.4 * c ** 2;
};
/** 0 → 1 over [from, to] of local time. */
const span = (t: number, from: number, to: number): number => clamp01((t - from) / (to - from));

// ---------------------------------------------------------------- the plays

type Play = {
  shape: Shape;
  cut: Cut;
  /** Which side of the cut's normal the sand half lies on. */
  sandSide: 1 | -1;
  sandShare: number;
  verdict: string;
  verdictFill: string;
  perfect: boolean;
};

const normalOf = (cut: Cut): { ux: number; uy: number; nx: number; ny: number } => {
  const len = Math.hypot(cut[2] - cut[0], cut[3] - cut[1]) || 1;
  const ux = (cut[2] - cut[0]) / len;
  const uy = (cut[3] - cut[1]) / len;
  return { ux, uy, nx: -uy, ny: ux };
};

const makePlay = (id: string, tilt: number, angle: number, sandShare: number, verdict: string, verdictFill: string): Play => {
  const shape: Shape = { kind: 'outline', rings: placeOutline(id, 50, 50, 68, tilt) };
  // Find which side of a cut at this angle leftShare counts, so the sand half gets `sandShare`.
  const probe = halvingCut(shape, angle);
  const { nx, ny } = normalOf(probe);
  const mx = (probe[0] + probe[2]) / 2 + nx * 5;
  const my = (probe[1] + probe[3]) / 2 + ny * 5;
  const dot: Shape = { kind: 'dot', rings: [{ hole: false, pts: [[mx - 0.1, my - 0.1], [mx + 0.1, my - 0.1], [mx, my + 0.1]] }] };
  const positiveIsLeft = leftShare(dot, probe) > 50;
  const sandSide = positiveIsLeft ? 1 : -1;
  const cut = halvingCut(shape, angle, sandShare);
  const sandLeft = leftShare(shape, cut);
  return { shape, cut, sandSide, sandShare: sandLeft, verdict, verdictFill, perfect: Math.abs(sandLeft - 50) < 0.05 };
};

// The verdicts are the game's own words for each grade (src/client/game.tsx).
const BUTCHERED = makePlay('object-whale', -0.1, 0.35, 58.4, 'Butchered', '#ff7a62');
const CLEAN = makePlay('country-united-states-of-america', 0, -1.25, 51.8, 'Clean cut', '#5fe3ff');
const PERFECT = makePlay('object-guitar', 0.5, -0.45, 50, 'Perfect halves!', 'gold');

// ---------------------------------------------------------------- backdrop

const GLOWS = [
  { x: 0.5, y: -0.05, r: 0.62, colour: '74 59 181', alpha: 0.9, phase: 0 },
  { x: 0.16, y: 0.25, r: 0.4, colour: '255 60 220', alpha: 0.5, phase: 1.3 },
  { x: 0.82, y: 0.78, r: 0.45, colour: '120 80 255', alpha: 0.6, phase: 2.6 },
  { x: 0.84, y: 0.16, r: 0.34, colour: '30 190 255', alpha: 0.45, phase: 4 },
  { x: 0.18, y: 0.92, r: 0.3, colour: '255 120 90', alpha: 0.32, phase: 5.1 },
];

const drawBackdrop = (ctx: Ctx, t: number): void => {
  const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  bg.addColorStop(0, '#2a2884');
  bg.addColorStop(0.55, '#1a1c5c');
  bg.addColorStop(1, '#14154a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // The glows drift on circles that close exactly once per loop.
  const turn = (t / DURATION) * Math.PI * 2;
  for (const g of GLOWS) {
    const x = g.x * WIDTH + Math.cos(turn + g.phase) * 60;
    const y = g.y * HEIGHT + Math.sin(turn + g.phase) * 40;
    const r = g.r * WIDTH;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgb(${g.colour} / ${g.alpha})`);
    glow.addColorStop(1, `rgb(${g.colour} / 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  ctx.beginPath();
  for (let x = 50; x < WIDTH; x += 50) ctx.rect(x, 0, 1, HEIGHT);
  for (let y = 50; y < HEIGHT; y += 50) ctx.rect(0, y, WIDTH, 1);
  ctx.fillStyle = 'rgb(130 200 255 / 0.06)';
  ctx.fill();
};

// ---------------------------------------------------------------- text

const setFont = (ctx: Ctx, size: number, weight = 800): void => {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.letterSpacing = `${-size * 0.02}px`;
};

/** Draws `parts` as one centred line, each part in its own fill. */
const centredLine = (ctx: Ctx, parts: [string, string][], x: number, y: number): void => {
  const widths = parts.map(([text]) => ctx.measureText(text).width);
  let left = x - widths.reduce((a, b) => a + b, 0) / 2;
  ctx.textAlign = 'left';
  parts.forEach(([text, fill], i) => {
    ctx.fillStyle = fill;
    ctx.fillText(text, left, y);
    left += widths[i] ?? 0;
  });
};

const withShadow = (ctx: Ctx, blur: number, dy: number, draw: () => void): void => {
  ctx.save();
  ctx.shadowColor = 'rgb(4 6 30 / 0.6)';
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = dy;
  draw();
  ctx.restore();
};

/** A gold fill with a bright band sweeping across it as `shine` goes 0 → 1. */
const goldFill = (ctx: Ctx, x0: number, x1: number, shine: number): CanvasGradient => {
  const gold = ctx.createLinearGradient(x0, 0, x1, 0);
  const at = -0.3 + shine * 1.6;
  gold.addColorStop(0, '#f2b31f');
  for (const [offset, colour] of [
    [at - 0.15, '#ffd25a'],
    [at, '#fffaf0'],
    [at + 0.15, '#ffd25a'],
  ] as const) {
    if (offset > 0 && offset < 1) gold.addColorStop(offset, colour);
  }
  gold.addColorStop(1, '#f2b31f');
  return gold;
};

// ---------------------------------------------------------------- cutting

/** Clip to one side (`side` = ±1 along the normal) of the line through (x, y) with direction (ux, uy). */
const clipSide = (ctx: Ctx, x: number, y: number, ux: number, uy: number, side: number, far: number): void => {
  const nx = -uy * side;
  const ny = ux * side;
  ctx.beginPath();
  ctx.moveTo(x - ux * far, y - uy * far);
  ctx.lineTo(x + ux * far, y + uy * far);
  ctx.lineTo(x + ux * far + nx * far, y + uy * far + ny * far);
  ctx.lineTo(x - ux * far + nx * far, y - uy * far + ny * far);
  ctx.closePath();
  ctx.clip();
};

/** A glowing red blade with a pale core. */
const drawBlade = (ctx: Ctx, a: Pt, b: Pt, width: number, alpha = 1): void => {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.strokeStyle = BLADE;
  ctx.shadowColor = BLADE;
  ctx.shadowBlur = width * 3;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#FFE8E2';
  ctx.lineWidth = width * 0.4;
  ctx.stroke();
  ctx.restore();
};

// ---------------------------------------------------------------- title card

const TITLE_SIZE = 300;
const TITLE_X = WIDTH / 2;
const TITLE_BASELINE = 545;
const TITLE_MIDDLE = TITLE_BASELINE - TITLE_SIZE * 0.36;
const TITLE_ANGLE = -0.065;
const TITLE_GAP = 26;

type TitleState = { gap: number; scale: number; blade: number; bladeAlpha: number; ask: number };

const drawTitleCard = (ctx: Ctx, s: TitleState): void => {
  const ux = Math.cos(TITLE_ANGLE);
  const uy = Math.sin(TITLE_ANGLE);

  setFont(ctx, 44, 700);
  ctx.letterSpacing = '10px';
  ctx.fillStyle = '#7fe0ff';
  ctx.textAlign = 'center';
  ctx.fillText('A DAILY PUZZLE', TITLE_X, 205);

  ctx.save();
  ctx.translate(TITLE_X, TITLE_MIDDLE);
  ctx.scale(s.scale, s.scale);
  ctx.translate(-TITLE_X, -TITLE_MIDDLE);
  setFont(ctx, TITLE_SIZE);
  ctx.letterSpacing = `${-TITLE_SIZE * 0.03}px`;
  ctx.textAlign = 'center';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(-uy * side * s.gap, ux * side * s.gap);
    clipSide(ctx, TITLE_X, TITLE_MIDDLE, ux, uy, side, 3000);
    withShadow(ctx, 24, 12, () => {
      ctx.fillStyle = side < 0 ? SAND : PERI;
      ctx.fillText('Halve It', TITLE_X, TITLE_BASELINE);
    });
    const sheen = ctx.createLinearGradient(0, TITLE_BASELINE - TITLE_SIZE * 0.75, 0, TITLE_BASELINE);
    sheen.addColorStop(0, 'rgb(255 255 255 / 0.35)');
    sheen.addColorStop(0.45, 'rgb(255 255 255 / 0)');
    sheen.addColorStop(1, 'rgb(0 0 0 / 0.08)');
    ctx.fillStyle = sheen;
    ctx.fillText('Halve It', TITLE_X, TITLE_BASELINE);
    ctx.restore();
  }
  // The blade runs along the cut, from beyond the left edge to `blade` of the way across.
  const reach = 640;
  const from: Pt = [TITLE_X - ux * reach, TITLE_MIDDLE - uy * reach];
  const to: Pt = [from[0] + ux * reach * 2 * s.blade, from[1] + uy * reach * 2 * s.blade];
  if (s.blade > 0) drawBlade(ctx, from, to, 9, s.bladeAlpha);
  ctx.restore();

  // Two taglines cross-fade: the question opens the loop, the daily promise closes it.
  setFont(ctx, 66);
  ctx.save();
  ctx.globalAlpha = s.ask;
  centredLine(ctx, [['Can you cut it ', '#fff'], ['perfectly in half?', SAND]], TITLE_X, 735);
  ctx.globalAlpha = 1 - s.ask;
  centredLine(ctx, [['Five new shapes ', '#fff'], ['every day', SAND]], TITLE_X, 735);
  ctx.restore();
};

/** Opening: the whole title is cut, pops out, and its halves part. */
const openingTitle = (lt: number): TitleState => ({
  blade: easeOut(span(lt, 0.3, 0.62)),
  bladeAlpha: 1 - span(lt, 0.85, 1.25),
  scale: 1 + 0.08 * easeOut(span(lt, 0.25, 0.55)) - 0.08 * easeInOut(span(lt, 0.95, 1.4)),
  gap: TITLE_GAP * springOut(span(lt, 0.52, 1.0)),
  ask: 1,
});

/** Closing: the parted title pops and closes up as the question returns, matching frame 0. */
const closingTitle = (lt: number): TitleState => ({
  blade: 0,
  bladeAlpha: 0,
  scale: 1 + 0.08 * easeOut(span(lt, 0.95, 1.2)) - 0.08 * easeInOut(span(lt, 1.3, 1.75)),
  gap: TITLE_GAP * (1 - easeInOut(span(lt, 1.05, 1.45))),
  ask: easeInOut(span(lt, 1.05, 1.55)),
});

// ---------------------------------------------------------------- a play

const MAT = { x: 90, y: 120, size: 760, radius: 40 };
const UNIT = MAT.size / 100;
const SCORE_X = 1160;

const roundedRect = (ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

const drawMat = (ctx: Ctx): void => {
  withShadow(ctx, 50, 24, () => {
    roundedRect(ctx, MAT.x, MAT.y, MAT.size, MAT.size, MAT.radius);
    const cx = MAT.x + MAT.size / 2;
    const cy = MAT.y + MAT.size / 2;
    const fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, MAT.size * 0.72);
    fill.addColorStop(0, '#283285');
    fill.addColorStop(1, '#191f5c');
    ctx.fillStyle = fill;
    ctx.fill();
  });
  ctx.save();
  roundedRect(ctx, MAT.x, MAT.y, MAT.size, MAT.size, MAT.radius);
  ctx.clip();
  for (let i = 5; i < 100; i += 5) {
    ctx.fillStyle = i % 25 === 0 ? 'rgb(130 200 255 / 0.16)' : 'rgb(130 200 255 / 0.07)';
    ctx.fillRect(MAT.x + i * UNIT, MAT.y, 1.5, MAT.size);
    ctx.fillRect(MAT.x, MAT.y + i * UNIT, MAT.size, 1.5);
  }
  ctx.strokeStyle = 'rgb(130 200 255 / 0.1)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(MAT.x, MAT.y);
  ctx.lineTo(MAT.x + MAT.size, MAT.y + MAT.size);
  ctx.moveTo(MAT.x + MAT.size, MAT.y);
  ctx.lineTo(MAT.x, MAT.y + MAT.size);
  ctx.stroke();
  ctx.restore();
  // The lit top edge of the game's panels.
  roundedRect(ctx, MAT.x + 1, MAT.y + 1, MAT.size - 2, MAT.size - 2, MAT.radius);
  const edge = ctx.createLinearGradient(0, MAT.y, 0, MAT.y + 60);
  edge.addColorStop(0, 'rgb(150 220 255 / 0.55)');
  edge.addColorStop(1, 'rgb(150 220 255 / 0)');
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.stroke();
};

const shapePath2D = (rings: readonly Ring[]): Path2D =>
  new Path2D(rings.map((r) => `M${r.pts.map((p) => `${p[0]} ${p[1]}`).join('L')}Z`).join(''));

/** One piece of paper: the fill, the shared sheen, and a faint edge, in board units. */
const drawPaper = (ctx: Ctx, path: Path2D, fill: string): void => {
  withShadow(ctx, 18, 10, () => {
    ctx.fillStyle = fill;
    ctx.fill(path, 'evenodd');
  });
  const sheen = ctx.createLinearGradient(16, 16, 50, 84);
  sheen.addColorStop(0, 'rgb(255 255 255 / 0.38)');
  sheen.addColorStop(0.45, 'rgb(255 255 255 / 0)');
  sheen.addColorStop(1, 'rgb(0 0 0 / 0.08)');
  ctx.fillStyle = sheen;
  ctx.fill(path, 'evenodd');
  ctx.strokeStyle = 'rgb(16 20 58 / 0.22)';
  ctx.lineWidth = 0.25;
  ctx.lineJoin = 'round';
  ctx.stroke(path);
};

const line = (ctx: Ctx, a: Pt, b: Pt): void => {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
};

/** The player's drag, as the board shows it: a faint dashed aim line, the red cut, and its end points. */
const drawAim = (ctx: Ctx, start: Pt, end: Pt, ux: number, uy: number): void => {
  ctx.save();
  ctx.strokeStyle = 'rgb(242 244 255 / 0.5)';
  ctx.lineWidth = 0.35;
  ctx.setLineDash([1.2, 1.6]);
  line(ctx, [start[0] - ux * 150, start[1] - uy * 150], [end[0] + ux * 150, end[1] + uy * 150]);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = BLADE;
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgb(255 90 68 / 0.9)';
  ctx.shadowBlur = 8;
  line(ctx, start, end);
  ctx.restore();
  for (const p of [start, end]) {
    ctx.beginPath();
    ctx.arc(p[0], p[1], 1.4, 0, Math.PI * 2);
    ctx.fillStyle = BLADE;
    ctx.fill();
    ctx.strokeStyle = SAND;
    ctx.lineWidth = 0.4;
    ctx.stroke();
  }
  // The fingertip, a soft ring around the moving end.
  ctx.beginPath();
  ctx.arc(end[0], end[1], 3.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(255 255 255 / 0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.7)';
  ctx.lineWidth = 0.35;
  ctx.stroke();
};

/** The sweep after release: a white-hot trail with a bright tip, as on the board. */
const drawSweep = (ctx: Ctx, start: Pt, end: Pt, progress: number, alpha: number): void => {
  if (alpha <= 0) return;
  const tip: Pt = [start[0] + (end[0] - start[0]) * progress, start[1] + (end[1] - start[1]) * progress];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = BLADE;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = '#fff6e8';
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  line(ctx, start, tip);
  ctx.beginPath();
  ctx.arc(tip[0], tip[1], 1.6, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.restore();
};

// Timings within a play, in seconds.
const AIM_FROM = 0.42;
const AIM_TO = 0.9;
const SWEEP = 0.17;
const PART_AT = AIM_TO + 0.12;
const PART = 0.46;
const COUNT_FROM = 1.0;
const COUNT_TO = 1.38;
const VERDICT_AT = 1.42;

const drawBoard = (ctx: Ctx, play: Play, lt: number): void => {
  const { ux, uy, nx, ny } = normalOf(play.cut);
  const mid: Pt = [(play.cut[0] + play.cut[2]) / 2, (play.cut[1] + play.cut[3]) / 2];
  const reach = 46;
  const start: Pt = [mid[0] - ux * reach, mid[1] - uy * reach];
  const finish: Pt = [mid[0] + ux * reach, mid[1] + uy * reach];
  const path = shapePath2D(play.shape.rings);

  ctx.save();
  roundedRect(ctx, MAT.x, MAT.y, MAT.size, MAT.size, MAT.radius);
  ctx.clip();
  ctx.translate(MAT.x, MAT.y);
  ctx.scale(UNIT, UNIT);
  // The shape lands on the mat with a small pop.
  const pop = 0.82 + 0.18 * easeOutBack(span(lt, 0.05, 0.4));
  ctx.translate(50, 50);
  ctx.scale(pop, pop);
  ctx.translate(-50, -50);

  if (lt < AIM_TO) {
    drawPaper(ctx, path, SAND);
    if (lt > AIM_FROM) {
      const p = easeInOut(span(lt, AIM_FROM, AIM_TO));
      drawAim(ctx, start, [start[0] + (finish[0] - start[0]) * p, start[1] + (finish[1] - start[1]) * p], ux, uy);
    }
  } else {
    const gap = 3 * springOut(span(lt, PART_AT, PART_AT + PART));
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(nx * side * gap, ny * side * gap);
      clipSide(ctx, mid[0], mid[1], ux, uy, side, 400);
      drawPaper(ctx, path, side === play.sandSide ? SAND : PERI);
      ctx.restore();
    }
    drawSweep(ctx, start, finish, easeOut(span(lt, AIM_TO, AIM_TO + SWEEP)), 1 - span(lt, AIM_TO + SWEEP, AIM_TO + SWEEP + 0.26));
  }
  ctx.restore();
};

const drawScore = (ctx: Ctx, play: Play, lt: number): void => {
  if (lt < COUNT_FROM) return;
  // The numbers race up to the result, then land with a small bump.
  const sand = play.sandShare * easeOut(span(lt, COUNT_FROM, COUNT_TO));
  const bump = 1 + 0.12 * Math.sin(Math.PI * span(lt, COUNT_TO, COUNT_TO + 0.18));
  ctx.save();
  ctx.translate(SCORE_X, 420);
  ctx.scale(bump, bump);
  setFont(ctx, 164);
  ctx.textAlign = 'center';
  withShadow(ctx, 20, 10, () => {
    ctx.fillStyle = SAND;
    ctx.fillText(`${formatPct(sand)}%`, 0, -60);
    ctx.fillStyle = PERI;
    ctx.fillText(`${formatPct(100 - sand)}%`, 0, 130);
  });
  ctx.restore();

  if (lt < VERDICT_AT) return;
  // The verdict stamps down from large.
  const stamp = span(lt, VERDICT_AT, VERDICT_AT + 0.2);
  const scale = 1.7 - 0.7 * easeOut(stamp);
  setFont(ctx, 104);
  const width = ctx.measureText(play.verdict).width;
  const fit = Math.min(1, 560 / width);
  ctx.save();
  ctx.globalAlpha = clamp01(stamp * 3);
  ctx.translate(SCORE_X, 790);
  ctx.rotate(-0.06);
  ctx.scale(scale * fit, scale * fit);
  ctx.textAlign = 'center';
  withShadow(ctx, 24, 10, () => {
    ctx.fillStyle =
      play.verdictFill === 'gold' ? goldFill(ctx, -width / 2, width / 2, span(lt, VERDICT_AT + 0.25, VERDICT_AT + 1.05)) : play.verdictFill;
    ctx.fillText(play.verdict, 0, 0);
  });
  ctx.restore();
};

// ---------------------------------------------------------------- confetti

const CONFETTI_COLOURS = [SAND, PERI, '#ff3cdc', '#1ebeff', '#ffd34d', '#ffffff'];

type Bit = { x: number; y: number; vx: number; vy: number; spin: number; flip: number; colour: string; w: number; h: number };

const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
};

const CONFETTI: Bit[] = (() => {
  const rand = seeded(7);
  return Array.from({ length: 170 }, (_, i): Bit => {
    // Two bursts: one out of the cut shape, one out of the verdict.
    const fromShape = i % 2 === 0;
    const angle = -Math.PI / 2 + (rand() - 0.5) * (fromShape ? Math.PI * 1.6 : Math.PI * 1.2);
    const speed = 700 + rand() * 1100;
    const spread = rand() * 160;
    return {
      x: (fromShape ? MAT.x + MAT.size / 2 : SCORE_X) + Math.cos(angle) * spread,
      y: (fromShape ? MAT.y + MAT.size / 2 : 760) + Math.sin(angle) * spread,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      spin: (rand() - 0.5) * 18,
      flip: 4 + rand() * 10,
      colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length] ?? SAND,
      w: 16 + rand() * 12,
      h: 9 + rand() * 6,
    };
  });
})();

const drawConfetti = (ctx: Ctx, age: number): void => {
  if (age <= 0) return;
  const drag = 2.2;
  const fall = 1500;
  const slowed = (1 - Math.exp(-drag * age)) / drag;
  for (const bit of CONFETTI) {
    const x = bit.x + bit.vx * slowed;
    const y = bit.y + bit.vy * slowed + (fall / drag) * (age - slowed);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(bit.spin * age);
    ctx.scale(1, Math.cos(bit.flip * age));
    ctx.fillStyle = bit.colour;
    ctx.fillRect(-bit.w / 2, -bit.h / 2, bit.w, bit.h);
    ctx.restore();
  }
};

/** A soft gold flash behind the board when the cut is perfect. */
const drawFlash = (ctx: Ctx, age: number): void => {
  if (age <= 0 || age > 0.8) return;
  const cx = MAT.x + MAT.size / 2;
  const cy = MAT.y + MAT.size / 2;
  const r = 200 + 700 * easeOut(age / 0.8);
  const glow = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r);
  glow.addColorStop(0, 'rgb(255 214 90 / 0)');
  glow.addColorStop(0.8, `rgb(255 214 90 / ${0.5 * (1 - age / 0.8)})`);
  glow.addColorStop(1, 'rgb(255 214 90 / 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
};

const drawLabel = (ctx: Ctx, label: string): void => {
  setFont(ctx, 40, 700);
  ctx.letterSpacing = '8px';
  ctx.fillStyle = '#7fe0ff';
  ctx.textAlign = 'center';
  ctx.fillText(label, SCORE_X, 190);
};

// The confetti flies behind the score, so the numbers and the verdict stay readable.
const drawPlay = (play: Play, label: string) => (ctx: Ctx, lt: number): void => {
  const burst = lt - VERDICT_AT;
  if (play.perfect) drawFlash(ctx, burst);
  drawMat(ctx);
  drawBoard(ctx, play, lt);
  drawLabel(ctx, label);
  if (play.perfect) drawConfetti(ctx, burst);
  drawScore(ctx, play, lt);
};

// ---------------------------------------------------------------- timeline

type Scene = { start: number; length: number; enters: boolean; leaves: boolean; draw: (ctx: Ctx, lt: number) => void };

const sequence = (): Scene[] => {
  const scenes: Scene[] = [];
  let start = 0;
  const add = (length: number, draw: Scene['draw'], enters = true, leaves = true): void => {
    scenes.push({ start, length, enters, leaves, draw });
    start += length - WHIP;
  };
  add(2.5, (ctx, lt) => drawTitleCard(ctx, openingTitle(lt)), false);
  add(2.3, drawPlay(BUTCHERED, 'SHAPE 1 OF 5'));
  add(2.3, drawPlay(CLEAN, 'SHAPE 2 OF 5'));
  add(2.9, drawPlay(PERFECT, 'SHAPE 3 OF 5'));
  // The closing title runs to the end of the loop, where the opening one takes over.
  scenes.push({ start, length: DURATION - start, enters: true, leaves: false, draw: (ctx, lt) => drawTitleCard(ctx, closingTitle(lt)) });
  return scenes;
};

const SCENES = sequence();

/**
 * Scenes whip in from the right and out to the left. The overlap is `WHIP`
 * long and both scenes share one curve, so they move edge to edge.
 */
const sceneShift = (scene: Scene, lt: number): number => {
  if (scene.enters && lt < WHIP) return WIDTH * (1 - easeInOut(lt / WHIP));
  if (scene.leaves && lt > scene.length - WHIP) return -WIDTH * easeInOut((lt - (scene.length - WHIP)) / WHIP);
  return 0;
};

/**
 * Draws the frame at `seconds` into the loop. The GIF passes `drift = false`
 * to hold the glows still: GIF stores only the pixels that change, and the
 * drifting glows would change every one of them in every frame.
 */
export const drawFrame = (ctx: Ctx, seconds: number, drift = true): void => {
  const t = ((seconds % DURATION) + DURATION) % DURATION;
  drawBackdrop(ctx, drift ? t : 0);
  for (const scene of SCENES) {
    const lt = t - scene.start;
    if (lt < 0 || lt > scene.length) continue;
    ctx.save();
    ctx.translate(sceneShift(scene, lt), 0);
    scene.draw(ctx, lt);
    ctx.restore();
  }
};
