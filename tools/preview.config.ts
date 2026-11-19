/**
 * Local preview of the game's pages with made-up data, for checking visuals
 * without a Reddit playtest. Run: npx vite --config tools/preview.config.ts
 * Pick a scenario with ?state=fresh | partway (two shapes cut) | played | huge
 * (a million-player day).
 */
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import type { CutRequest, CutResponse, DayResult, InitResponse, ResultsResponse } from '../src/shared/api';
import { leftShare, roundedShape } from '../src/shared/geometry';
import { shapesForDate } from '../src/shared/shapes';
import { SILHOUETTE_LABELS } from '../src/shared/silhouettes';

const DATE = '2026-11-20';

const scenario = (referer: string | undefined): string => {
  try {
    return new URL(referer ?? '').searchParams.get('state') ?? 'fresh';
  } catch {
    return 'fresh';
  }
};

const playedResult = () => {
  const shapes = shapesForDate(DATE);
  const offsets = [0.6, 1.8, -2.2, 3.4, -5.1];
  const cuts = shapes.map((_, i): [number, number, number, number] => [
    12,
    50 + (offsets[i] ?? 0) * 2 + i * 3,
    88,
    50 - i * 4,
  ]);
  const shares = shapes.map((shape, i) => {
    const cut = cuts[i];
    return cut ? Math.round(leftShare(shape, cut) * 10) / 10 : 50;
  });
  const total = Math.round(shares.reduce((s, x) => s + Math.abs(50 - x), 0) * 10) / 10;
  return { cuts, shares, total, shared: false };
};

const mockApi = (): Plugin => ({
  name: 'halve-it-mock-api',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/api/')) return next();
      const state = scenario(req.headers.referer);
      const played = state === 'played' || state === 'huge';
      const result = played ? playedResult() : null;
      // A short delay like a real network, so what draws before data arrives is visible.
      const send = (body: unknown) => {
        setTimeout(() => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        }, 400);
      };
      const resultsFor = (r: DayResult): ResultsResponse => ({
        result: r,
        rank: state === 'huge' ? 938_300 : 23,
        players: state === 'huge' ? 1_000_002 : 128,
        average: 11.4,
        streak: 4,
        top: [
          { name: 'SanctuaryZ', total: 2.1 },
          { name: 'quietgeometry', total: 3.4 },
          { name: 'knife_steady', total: 3.9 },
        ],
        sharperThan: 82,
        joined: false,
      });
      if (req.url.startsWith('/api/init')) {
        const init: InitResponse = {
          date: DATE,
          number: 4,
          shapes: shapesForDate(DATE),
          labels: shapesForDate(DATE).map((s) => (s.name ? (SILHOUETTE_LABELS[s.name] ?? s.name) : null)),
          live: true,
          username: 'PetMMO',
          result,
          progress: state === 'partway' ? playedResult().cuts.slice(0, 2) : [],
          streak: played ? 4 : 3,
          players: 128,
          results: result ? resultsFor(result) : null,
        };
        return send(init);
      }
      if (req.url.startsWith('/api/cut')) {
        // Echo the cut back, as the server does for a shape's first cut.
        let raw = '';
        req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
        req.on('end', () => {
          const body: CutRequest = JSON.parse(raw);
          const reply: CutResponse = { cut: body.cut };
          send(reply);
        });
        return;
      }
      if (req.url.startsWith('/api/submit')) {
        return send(resultsFor(result ?? playedResult()));
      }
      return send({ status: 'ok' });
    });
  },
  transformIndexHtml() {
    // Stand-in for the context Reddit injects into the web view.
    return [
      {
        tag: 'script',
        children: `globalThis.devvit = ${JSON.stringify({
          context: {
            subredditName: 'halve_it',
            postId: 't3_demo',
            username: 'PetMMO',
            postData: { date: DATE, firstShape: JSON.stringify(roundedShape(shapesForDate(DATE)[0]!)) },
          },
          webViewMode: 'inline',
        })};`,
        injectTo: 'head-prepend',
      },
    ];
  },
});

export default defineConfig({
  root: resolve(import.meta.dirname, '../src/client'),
  plugins: [react(), mockApi()],
  server: { port: 5199, strictPort: true },
});
