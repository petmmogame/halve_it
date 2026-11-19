import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type CutResponse, type InitResponse, type ResultsResponse, SHAPES_PER_DAY } from '../../shared/api';
import { type Cut, type Shape, halvingCut, roundedShape } from '../../shared/geometry';
import { shapesForDate } from '../../shared/shapes';

const DATE = '2026-11-20';

/** Just enough of Devvit's Redis, kept in memory, for the routes under test. */
const fake = vi.hoisted(() => {
  const hashes = new Map<string, Map<string, string>>();
  const sorted = new Map<string, Map<string, number>>();
  const strings = new Map<string, string>();
  const hash = (key: string) => hashes.get(key) ?? hashes.set(key, new Map()).get(key) ?? new Map<string, string>();
  const zset = (key: string) => sorted.get(key) ?? sorted.set(key, new Map()).get(key) ?? new Map<string, number>();
  const ranked = (key: string) => [...zset(key)].sort((a, b) => a[1] - b[1]);
  const redis = {
    hGet: async (key: string, field: string) => hash(key).get(field),
    hMGet: async (key: string, fields: string[]) => fields.map((f) => hash(key).get(f) ?? null),
    hSet: async (key: string, values: Record<string, string>) => {
      for (const [f, v] of Object.entries(values)) hash(key).set(f, v);
      return Object.keys(values).length;
    },
    hSetNX: async (key: string, field: string, value: string) => {
      if (hash(key).has(field)) return 0;
      hash(key).set(field, value);
      return 1;
    },
    hDel: async (key: string, fields: string[]) => fields.filter((f) => hash(key).delete(f)).length,
    expire: async () => {},
    zAdd: async (key: string, ...members: { member: string; score: number }[]) => {
      for (const m of members) zset(key).set(m.member, m.score);
      return members.length;
    },
    zCard: async (key: string) => zset(key).size,
    zRank: async (key: string, member: string) => {
      const at = ranked(key).findIndex(([name]) => name === member);
      return at < 0 ? undefined : at;
    },
    zRange: async (key: string, start: number, stop: number) =>
      ranked(key)
        .slice(start, stop + 1)
        .map(([member, score]) => ({ member, score })),
    get: async (key: string) => strings.get(key),
    set: async (key: string, value: string, options?: { nx?: boolean }) => {
      if (options?.nx && strings.has(key)) return '';
      strings.set(key, value);
      return 'OK';
    },
    incrBy: async (key: string, by: number) => {
      const next = Number(strings.get(key) ?? 0) + by;
      strings.set(key, String(next));
      return next;
    },
  };
  /** Post data merged onto posts, in order: [post id, data]. */
  const merged: [string, unknown][] = [];
  const clear = () => {
    merged.length = 0;
    hashes.clear();
    sorted.clear();
    strings.clear();
  };
  return { redis, clear, strings, merged };
});

vi.mock('@devvit/web/server', () => ({
  redis: fake.redis,
  context: { userId: 't2_player', postId: 't3_post', postData: { date: '2026-11-20' } },
  reddit: {
    getCurrentUsername: async () => 'player',
    getPostById: async (id: string) => ({
      mergePostData: async (postData: unknown) => {
        fake.merged.push([id, postData]);
      },
    }),
  },
}));

const { api } = await import('./api');
const { attachPreview } = await import('../core/post');

const post = (path: string, body: unknown) =>
  api.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const shapes = shapesForDate(DATE);
/** A valid cut on shape `index` leaving `target` percent on its left. */
const cutAt = (index: number, target: number): Cut => {
  const shape = shapes[index];
  if (!shape) throw new Error(`No shape ${index} on ${DATE}`);
  return halvingCut(shape, 0.3 + index, target);
};

const saveRound = async (target: number) => {
  for (let i = 0; i < SHAPES_PER_DAY; i++) {
    expect((await post('/cut', { index: i, cut: cutAt(i, target) })).status).toBe(200);
  }
};

describe('one try per shape', () => {
  beforeEach(() => fake.clear());

  it('keeps the first cut on a shape when a second one is sent', async () => {
    const first = cutAt(0, 40);
    await post('/cut', { index: 0, cut: first });

    const again = await post('/cut', { index: 0, cut: cutAt(0, 50) });
    const body: CutResponse = await again.json();

    expect(again.status).toBe(200);
    expect(body.cut).toEqual(first);
  });

  it('refuses a cut on a later shape before the earlier ones are cut', async () => {
    const res = await post('/cut', { index: 1, cut: cutAt(1, 50) });
    expect(res.status).toBe(409);
  });

  it('refuses a cut that misses the shape', async () => {
    const res = await post('/cut', { index: 0, cut: [-400, -400, -300, -400] });
    expect(res.status).toBe(400);
  });

  it('resumes a round with the cuts already made', async () => {
    await post('/cut', { index: 0, cut: cutAt(0, 45) });
    await post('/cut', { index: 1, cut: cutAt(1, 45) });

    const init: InitResponse = await (await api.request('/init')).json();

    expect(init.result).toBeNull();
    expect(init.progress).toEqual([cutAt(0, 45), cutAt(1, 45)]);
  });

  it('scores the saved cuts, ignoring better ones sent with the submission', async () => {
    await saveRound(40);
    const perfect = shapes.map((_, i) => cutAt(i, 50));

    const res = await post('/submit', { cuts: perfect });
    const results: ResultsResponse = await res.json();

    expect(res.status).toBe(200);
    expect(results.result.cuts).toEqual(shapes.map((_, i) => cutAt(i, 40)));
    expect(results.result.total).toBeCloseTo(50, 0);
  });

  it('refuses to score a round that is not finished', async () => {
    await post('/cut', { index: 0, cut: cutAt(0, 50) });
    const res = await post('/submit', { cuts: shapes.map((_, i) => cutAt(i, 50)) });
    expect(res.status).toBe(409);
  });

  it('refuses new cuts once the round has been scored', async () => {
    await saveRound(45);
    await post('/submit', {});

    const res = await post('/cut', { index: 0, cut: cutAt(0, 50) });
    expect(res.status).toBe(409);
  });
});

describe('the saved daily puzzle', () => {
  beforeEach(() => fake.clear());

  /** A plain square, nothing like any generated shape. */
  const square: Shape = {
    kind: 'test',
    rings: [{ hole: false, pts: [[20, 20], [80, 20], [80, 80], [20, 80]] }],
  };

  it('sends the day’s shapes with the first load and keeps them', async () => {
    const init: InitResponse = await (await api.request('/init')).json();

    expect(init.shapes).toEqual(shapesForDate(DATE));
    expect(init.labels).toHaveLength(SHAPES_PER_DAY);
    expect(fake.strings.get(`puzzle:${DATE}`)).toBe(JSON.stringify(shapesForDate(DATE)));
  });

  it('serves the saved shapes even if the generator would now make different ones', async () => {
    const saved = Array.from({ length: SHAPES_PER_DAY }, () => square);
    fake.strings.set(`puzzle:${DATE}`, JSON.stringify(saved));

    const init: InitResponse = await (await api.request('/init')).json();

    expect(init.shapes).toEqual(saved);
  });

  it('scores cuts against the saved shapes', async () => {
    fake.strings.set(`puzzle:${DATE}`, JSON.stringify(Array.from({ length: SHAPES_PER_DAY }, () => square)));
    // A vertical cut at x = 40 leaves a third of the square on its left.
    const third: Cut = [40, 0, 40, 100];
    for (let i = 0; i < SHAPES_PER_DAY; i++) await post('/cut', { index: i, cut: third });

    const results: ResultsResponse = await (await post('/submit', {})).json();

    expect(results.result.shares).toEqual(Array(SHAPES_PER_DAY).fill(33.3));
  });
});

describe('the post preview', () => {
  beforeEach(() => fake.clear());

  it('stores the date and the day’s first shape, rounded, on the post', async () => {
    await attachPreview('t3_post', DATE);

    const first = shapesForDate(DATE)[0];
    if (!first) throw new Error(`No shapes on ${DATE}`);
    expect(fake.merged).toEqual([['t3_post', { date: DATE, firstShape: JSON.stringify(roundedShape(first)) }]]);
  });
});
