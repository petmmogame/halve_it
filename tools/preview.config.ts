/**
 * Local preview of the game's pages with made-up data, for checking visuals
 * without a Reddit playtest. Run: npx vite --config tools/preview.config.ts
 * Pick a scenario with ?state=fresh | partway (two shapes cut) | podium (four
 * good cuts made, so a decent last cut reaches the top three) | played | huge
 * (a million-player day) | challenge (a player's challenge post) | duel (one
 * that someone has finished, so it shows a score to beat). Your cuts
 * are scored for real and ranked against a made-up field whose top three a
 * good round can beat. Posting a challenge from the drawing screen (create.html)
 * opens the challenge scenario.
 */
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import {
  type BadgesResponse,
  type ChallengeResponse,
  type CutRequest,
  type CutResponse,
  type DayResult,
  type InitResponse,
  type LeaderRow,
  type ReportResponse,
  type ResultsResponse,
  type SubmitRequest,
  type WearRequest,
  puzzleNumber,
  totalError,
} from '../src/shared/api';
import { drawingFromLoops } from '../src/shared/drawing';
import { type Cut, type Pt, type Shape, cutShare, halvingCut, roundedShape } from '../src/shared/geometry';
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

/** Five wobbly loops, as a player might draw them, made into shapes by the real drawing rule. */
const DRAWN: Shape[] = [3, 4, 5, 6, 7].map((bumps, k) => {
  const loop = Array.from({ length: 140 }, (_, i): Pt => {
    const t = (i / 140) * Math.PI * 2;
    const r = 26 + 7 * Math.sin(bumps * t + k) + 3 * Math.cos(2 * t);
    return [50 + Math.cos(t) * r * (1 + k * 0.06), 50 + Math.sin(t) * r];
  });
  const { shape, problem } = drawingFromLoops([loop]);
  if (!shape) throw new Error(`Preview drawing ${k + 1}: ${problem}`);
  return shape;
});

/** A player's game: `challenge` before anyone has finished it, `duel` after, with a score to beat. */
const isChallenge = (state: string): boolean => state === 'challenge' || state === 'duel';

const shapesFor = (state: string): Shape[] => (isChallenge(state) ? DRAWN : SHAPES);

/** Scores cuts the way the server does. */
const scoreCuts = (cuts: Cut[], shapes: Shape[] = SHAPES): DayResult => {
  const shares = shapes.map((shape, i) => {
    const cut = cuts[i];
    return (cut && cutShare(shape, cut)) ?? 50;
  });
  return { cuts, shares, total: totalError(shares), shared: false };
};

/** A good player's cuts, each landing a little off a perfect half. */
const SAMPLE_SHARES = [50.4, 49.5, 50.8, 50.3, 47.6];
const sampleCuts = (): Cut[] => SHAPES.map((shape, i) => halvingCut(shape, 0.4 + i * 0.7, SAMPLE_SHARES[i] ?? 50));

/** Made-up players: a top three that is easy to beat, then a crowd who did worse. */
const RIVALS: LeaderRow[] = [
  { name: 'SanctuaryZ', total: 25 },
  { name: 'quietgeometry', total: 29 },
  { name: 'knife_steady', total: 33 },
];
const CROWD = Array.from({ length: 125 }, (_, i) => 35 + i * 0.25);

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
  };
};

const readBody = (req: NodeJS.ReadableStream): Promise<string> =>
  new Promise((done) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => done(raw));
  });

/** A stand-in for a Reddit avatar: a full-body portrait on a transparent background, as Reddit's are. */
const PREVIEW_AVATAR = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 480">' +
    '<ellipse cx="150" cy="350" rx="95" ry="120" fill="#ff8a5c"/>' +
    '<circle cx="150" cy="120" r="80" fill="#ffd9b8"/>' +
    '<circle cx="122" cy="115" r="10" fill="#222"/><circle cx="178" cy="115" r="10" fill="#222"/>' +
    '<path d="M120 150 q30 22 60 0" stroke="#222" stroke-width="7" fill="none" stroke-linecap="round"/>' +
    '<path d="M70 95 q80 -90 160 0 q-80 -40 -160 0z" fill="#3b2a66"/>' +
    '</svg>'
)}`;

/** A player partway through collecting badges, wearing their streak. */
const PREVIEW_BADGES: BadgesResponse = {
  earned: [
    { badge: 'player', text: 'Halve It player' },
    { badge: 'streak', text: '4 Day Streak' },
    { badge: 'perfect', text: 'Perfect cutter' },
    { badge: 'gold', text: '2 Times Winner' },
  ],
  wearing: 'streak',
};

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
        flairs: PREVIEW_BADGES,
        newFlair: true,
        // The huge day's player has already posted today's game, to show the one-a-day pop-up.
        canCreate: state !== 'huge',
        // The huge day has nothing left to play, and the challenge leads to another one.
        next:
          state === 'huge'
            ? null
            : isChallenge(state)
              ? { kind: 'challenge', url: 'http://localhost:5199/game.html?state=challenge' }
              : { kind: 'daily', number: puzzleNumber(DATE) - 1, url: 'http://localhost:5199/game.html?state=fresh' },
        // The huge day keeps fixed numbers, to check how very large ones fit.
        ...(state === 'huge'
          ? { rank: 938_300, players: 1_000_002, average: 11.4, top: RIVALS }
          : rankAmongRivals(r)),
      });
      if (req.url.startsWith('/api/init')) {
        const shapes = shapesFor(state);
        const init: InitResponse = {
          date: DATE,
          number: puzzleNumber(DATE),
          shapes,
          labels: shapes.map(shapeLabel),
          live: !isChallenge(state),
          username: 'PetMMO',
          result,
          progress: sampleCuts().slice(0, state === 'partway' ? 2 : state === 'podium' ? 4 : 0),
          streak: played ? 4 : 3,
          players: 128,
          results: result ? resultsFor(result) : null,
          challenge: isChallenge(state)
            ? {
                creator: 'shapewizard',
                title: 'Spiky Things',
                avatar: PREVIEW_AVATAR,
                leader: state === 'duel' ? { name: 'quietgeometry', total: 8.6, avatar: null } : null,
                viewer: { name: 'PetMMO', avatar: PREVIEW_AVATAR },
              }
            : null,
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
          send(resultsFor(scoreCuts(body.cuts, shapesFor(state))));
        });
        return;
      }
      if (req.url.startsWith('/api/badges')) return send(PREVIEW_BADGES);
      if (req.url.startsWith('/api/flair')) {
        void readBody(req).then((raw) => {
          const body: WearRequest = JSON.parse(raw);
          const reply: BadgesResponse = { ...PREVIEW_BADGES, wearing: body.badge };
          send(reply);
        });
        return;
      }
      if (req.url.startsWith('/api/challenge')) {
        // Pretend the post was made, and open it as the challenge scenario.
        const reply: ChallengeResponse = { url: 'http://localhost:5199/splash.html?state=challenge' };
        return send(reply);
      }
      if (req.url.startsWith('/api/report')) {
        const reply: ReportResponse = { sentToMods: false };
        return send(reply);
      }
      return send({ status: 'ok' });
    });
  },
  transformIndexHtml(_html, ctx) {
    const challenge = isChallenge(new URL(ctx.originalUrl ?? '/', 'http://x').searchParams.get('state') ?? '');
    const first = challenge ? DRAWN[0] : SHAPES[0];
    // Stand-in for the context Reddit injects into the web view.
    return [
      {
        tag: 'script',
        children: `globalThis.devvit = ${JSON.stringify({
          context: {
            subredditName: 'halve_it',
            postId: 't3_demo',
            username: 'PetMMO',
            postData: {
              date: DATE,
              firstShape: JSON.stringify(roundedShape(first!)),
              ...(challenge ? { kind: 'challenge', creator: 'shapewizard', title: 'Spiky Things', avatar: PREVIEW_AVATAR } : {}),
            },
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
