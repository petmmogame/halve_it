/**
 * Local preview of the game's pages with made-up data, for checking visuals
 * without a Reddit playtest. Run: npx vite --config tools/preview.config.ts
 * Pick a scenario with ?state=fresh | partway (two shapes cut) | podium (four
 * good cuts made, so a decent last cut reaches the top three) | played | huge
 * (a million-player day). Your cuts are scored for real and ranked against a
 * made-up field whose top three a good round can beat.
 */
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import {
  type CutRequest,
  type CutResponse,
  type DayResult,
  type InitResponse,
  type LeaderRow,
  type ResultsResponse,
  type SubmitRequest,
  puzzleNumber,
  totalError,
} from '../src/shared/api';
import { type Cut, cutShare, halvingCut, roundedShape } from '../src/shared/geometry';
import { shapesForDate } from '../src/shared/shapes';
import { shapeLabel } from '../src/shared/outlines';

const DATE = '2026-11-23';

const scenario = (referer: string | undefined): string => {
  try {
    return new URL(referer ?? '').searchParams.get('state') ?? 'fresh';
  } catch {
    return 'fresh';
  }
};

const SHAPES = shapesForDate(DATE);

/** Scores cuts the way the server does. */
const scoreCuts = (cuts: Cut[]): DayResult => {
  const shares = SHAPES.map((shape, i) => {
    const cut = cuts[i];
    return (cut && cutShare(shape, cut)) ?? 50;
  });
  return { cuts, shares, total: totalError(shares), shared: false };
};

/** A good player's cuts, each landing a little off a perfect half. */
const SAMPLE_SHARES = [50.4, 49.5, 50.8, 50.3, 47.6];
const sampleCuts = (): Cut[] => SHAPES.map((shape, i) => halvingCut(shape, 0.4 + i * 0.7, SAMPLE_SHARES[i] ?? 50));

/** Made-up players: a top three a decent round (2–3 off per shape) can beat, then a crowd who did worse. */
const RIVALS: LeaderRow[] = [
  { name: 'SanctuaryZ', total: 9.8 },
  { name: 'quietgeometry', total: 13.5 },
  { name: 'knife_steady', total: 17.2 },
];
const CROWD = Array.from({ length: 125 }, (_, i) => 18 + i * 0.25);

/** Ranks a result among the made-up players, as the server would. */
const rankAmongRivals = (r: DayResult) => {
  const others = [...RIVALS.map((row) => row.total), ...CROWD];
  const better = others.filter((total) => total < r.total).length;
  const players = others.length + 1;
  return {
    rank: better + 1,
    players,
    average: Math.round(((others.reduce((sum, t) => sum + t, 0) + r.total) / players) * 10) / 10,
    top: [...RIVALS, { name: 'PetMMO', total: r.total }].sort((a, b) => a.total - b.total).slice(0, 3),
    sharperThan: Math.round(((others.length - better) / others.length) * 100),
  };
};

const readBody = (req: NodeJS.ReadableStream): Promise<string> =>
  new Promise((done) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => done(raw));
  });

const mockApi = (): Plugin => ({
  name: 'halve-it-mock-api',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/api/')) return next();
      const state = scenario(req.headers.referer);
      const played = state === 'played' || state === 'huge';
      const result = played ? scoreCuts(sampleCuts()) : null;
      // A short delay like a real network, so what draws before data arrives is visible.
      const send = (body: unknown) => {
        setTimeout(() => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        }, 400);
      };
      const resultsFor = (r: DayResult): ResultsResponse => ({
        result: r,
        streak: 4,
        joined: false,
        // The huge day keeps fixed numbers, to check how very large ones fit.
        ...(state === 'huge'
          ? { rank: 938_300, players: 1_000_002, average: 11.4, top: RIVALS, sharperThan: 6 }
          : rankAmongRivals(r)),
      });
      if (req.url.startsWith('/api/init')) {
        const init: InitResponse = {
          date: DATE,
          number: puzzleNumber(DATE),
          shapes: shapesForDate(DATE),
          labels: shapesForDate(DATE).map(shapeLabel),
          live: true,
          username: 'PetMMO',
          result,
          progress: sampleCuts().slice(0, state === 'partway' ? 2 : state === 'podium' ? 4 : 0),
          streak: played ? 4 : 3,
          players: 128,
          results: result ? resultsFor(result) : null,
        };
        return send(init);
      }
      if (req.url.startsWith('/api/cut')) {
        // Echo the cut back, as the server does for a shape's first cut.
        void readBody(req).then((raw) => {
          const body: CutRequest = JSON.parse(raw);
          const reply: CutResponse = { cut: body.cut };
          send(reply);
        });
        return;
      }
      if (req.url.startsWith('/api/submit')) {
        // Score the cuts the player actually made.
        void readBody(req).then((raw) => {
          const body: SubmitRequest = JSON.parse(raw);
          send(resultsFor(scoreCuts(body.cuts)));
        });
        return;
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
