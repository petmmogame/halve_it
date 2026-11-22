import { useEffect, useRef, useState } from 'react';
import { sound } from '../lib/sound';

/** The house colours plus the grade colours, so the burst feels like the game's own. */
const COLORS = ['#EFD9B4', '#B2C4FF', '#FF5A44', '#F2D75C', '#86DD97', '#F4EAD8'];
/**
 * Three bursts, each with its own pop: the left corner, then the right a beat
 * later, then straight up from the bottom middle.
 */
const BURSTS = [
  { from: 'left', atMs: 0, pieces: 95 },
  { from: 'right', atMs: 230, pieces: 95 },
  { from: 'bottom', atMs: 480, pieces: 80 },
] as const;
type Burst = (typeof BURSTS)[number];
/** From the first burst until the last piece has faded. */
const LASTS_MS = 4300;
/** Motion is tuned per 60 fps frame and scaled to the real frame time. */
const FRAME_MS = 1000 / 60;
const GRAVITY = 0.28;
const DRAG = 0.988;

type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  turn: number;
  spin: number;
  flutter: number;
  /** When this piece's burst goes off, in ms after the first. */
  delay: number;
};

/**
 * One burst's pieces. Corner bursts angle up and in; the bottom one shoots
 * straight up and fans out. Speeds scale with the view, so on any screen the
 * pieces reach the top and cross the middle.
 */
const launch = (burst: Burst, width: number, height: number): Piece[] => {
  // Enough upward speed to reach the top of the view, against gravity and drag.
  const lift = Math.sqrt(2 * GRAVITY * height);
  return Array.from({ length: burst.pieces }, (_, i) => {
    const corner = burst.from === 'left' ? 1 : -1;
    const start =
      burst.from === 'bottom'
        ? { x: width / 2 + (Math.random() - 0.5) * 24, y: height + 8 }
        : { x: corner === 1 ? -8 : width + 8, y: height * 0.95 };
    return {
      ...start,
      vx:
        burst.from === 'bottom'
          ? (Math.random() - 0.5) * width * 0.03
          : corner * width * (0.004 + Math.random() * 0.018),
      vy: -lift * (0.95 + Math.random() * 0.55),
      size: 7 + Math.random() * 7,
      color: COLORS[i % COLORS.length] ?? '#EFD9B4',
      turn: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.3,
      flutter: Math.random() * Math.PI * 2,
      delay: burst.atMs,
    };
  });
};

/** Confetti bursts over the whole view, drawn on a canvas, then gone. */
export const Confetti = () => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    const width = el.clientWidth;
    const height = el.clientHeight;
    el.width = width * ratio;
    el.height = height * ratio;
    ctx.scale(ratio, ratio);
    const pieces = BURSTS.flatMap((burst) => launch(burst, width, height));
    // Each burst pops as it goes off. Timers, not a call here, so React's
    // second run of the effect in development doesn't pop twice.
    const pops = BURSTS.map((burst, i) => setTimeout(() => sound.pop(i), burst.atMs));
    // Paper flutters down slowly: falling takes about two and a half seconds whatever the screen.
    const maxFall = height / 150;
    const began = performance.now();
    let last = began;
    let frame = requestAnimationFrame(function draw(now) {
      const step = (now - last) / FRAME_MS;
      last = now;
      ctx.clearRect(0, 0, width, height);
      // Fade out over the last half second.
      ctx.globalAlpha = Math.min(1, (LASTS_MS - (now - began)) / 500);
      for (const p of pieces) {
        if (now - began < p.delay) continue;
        p.vy += GRAVITY * step;
        p.vx *= DRAG ** step;
        p.vy *= DRAG ** step;
        if (p.vy > maxFall) p.vy = maxFall;
        p.x += (p.vx + Math.sin(p.flutter) * 0.8) * step;
        p.y += p.vy * step;
        p.turn += p.spin * step;
        p.flutter += 0.18 * step;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.turn);
        // Squashing one side as it spins makes paper look like it tumbles.
        ctx.scale(Math.cos(p.flutter), 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, (p.size * 2) / 3);
        ctx.restore();
      }
      if (now - began < LASTS_MS) frame = requestAnimationFrame(draw);
      else setDone(true);
    });
    return () => {
      cancelAnimationFrame(frame);
      pops.forEach(clearTimeout);
    };
  }, []);

  if (done) return null;
  return <canvas ref={canvas} className="confetti" aria-hidden="true" />;
};
