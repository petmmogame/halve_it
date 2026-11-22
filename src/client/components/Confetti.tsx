import { useEffect, useRef, useState } from 'react';

/** The house colours plus the grade colours, so the burst feels like the game's own. */
const COLORS = ['#EFD9B4', '#B2C4FF', '#FF5A44', '#F2D75C', '#86DD97', '#F4EAD8'];
const PIECES = 140;
const LASTS_MS = 2800;
/** Motion is tuned per 60 fps frame and scaled to the real frame time. */
const FRAME_MS = 1000 / 60;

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
};

/** Two bursts from the lower corners, angled up and in. */
const launch = (width: number, height: number): Piece[] =>
  Array.from({ length: PIECES }, (_, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    return {
      x: side === 1 ? -8 : width + 8,
      y: height * 0.75,
      vx: side * (3 + Math.random() * 7),
      vy: -(8 + Math.random() * 9),
      size: 5 + Math.random() * 5,
      color: COLORS[i % COLORS.length] ?? '#EFD9B4',
      turn: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.3,
      flutter: Math.random() * Math.PI * 2,
    };
  });

/** A short confetti burst over the whole view, drawn on a canvas, then gone. */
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
    const pieces = launch(width, height);
    const began = performance.now();
    let last = began;
    let frame = requestAnimationFrame(function draw(now) {
      const step = (now - last) / FRAME_MS;
      last = now;
      ctx.clearRect(0, 0, width, height);
      // Fade out over the last half second.
      ctx.globalAlpha = Math.min(1, (LASTS_MS - (now - began)) / 500);
      for (const p of pieces) {
        p.vy += 0.28 * step;
        p.vx *= 0.985 ** step;
        p.vy *= 0.985 ** step;
        p.x += p.vx * step;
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
    return () => cancelAnimationFrame(frame);
  }, []);

  if (done) return null;
  return <canvas ref={canvas} className="confetti" aria-hidden="true" />;
};
