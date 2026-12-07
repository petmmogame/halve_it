import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type BadgesResponse,
  type ChallengeResponse,
  type CutResponse,
  type InitResponse,
  type ReportResponse,
  type ResultsResponse,
  SHAPES_PER_DAY,
  puzzleNumber,
} from '../../shared/api';
import { type Cut, type Pt, type Shape, halvingCut, roundedShape } from '../../shared/geometry';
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
    mGet: async (names: string[]) => names.map((name) => strings.get(name) ?? null),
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
    zRange: async (key: string, start: number, stop: number, options?: { reverse?: boolean }) =>
      (options?.reverse ? ranked(key).reverse() : ranked(key))
        .slice(start, stop + 1)
        .map(([member, score]) => ({ member, score })),
    zRem: async (key: string, members: string[]) => members.filter((m) => zset(key).delete(m)).length,
    zRemRangeByScore: async (key: string, min: number, max: number) =>
      ranked(key).filter(([member, score]) => score >= min && score <= max && zset(key).delete(member)).length,
    get: async (key: string) => strings.get(key),
    set: async (key: string, value: string, options?: { nx?: boolean }) => {
      if (options?.nx && strings.has(key)) return '';
      strings.set(key, value);
      return 'OK';
    },
    del: async (...names: string[]) => {
      for (const name of names) {
        hashes.delete(name);
        sorted.delete(name);
        strings.delete(name);
      }
    },
    hLen: async (key: string) => hash(key).size,
    hIncrBy: async (key: string, field: string, by: number) => {
      const next = Number(hash(key).get(field) ?? 0) + by;
      hash(key).set(field, String(next));
      return next;
    },
    incrBy: async (key: string, by: number) => {
      const next = Number(strings.get(key) ?? 0) + by;
      strings.set(key, String(next));
      return next;
    },
  };
  /** Post data merged onto posts, in order: [post id, data]. */
  const merged: [string, unknown][] = [];
  /** Options passed to submitCustomPost, posts removed, and posts reported to moderators, in order. */
  const submitted: Record<string, unknown>[] = [];
  const removed: string[] = [];
  const reported: [string, string][] = [];
  /** User flair set by the app, in order: [username, text]. */
  const flairs: [string, string][] = [];
  /** Post flair set by the app, in order: [post id, template id]. */
  const postFlairs: [string, string][] = [];
  /** The community highlights, in order: post id → label. */
  const highlights = new Map<string, string | undefined>();
  /** When each highlight ends, if it was given an end: post id → ISO time. */
  const highlightEnds = new Map<string, string>();
  /** Usernames whose avatar was asked of Reddit, in order. */
  const avatarLookups: string[] = [];
  /** The request context; tests switch player or post by changing it. */
  const context: {
    userId: string;
    username?: string | undefined;
    postId: string;
    postData: Record<string, unknown>;
    subredditName: string;
  } = {
    userId: 't2_player',
    postId: 't3_post',
    postData: { date: '2026-11-20' },
    subredditName: 'halve_it_dev',
  };
  const clear = () => {
    merged.length = 0;
    submitted.length = 0;
    removed.length = 0;
    reported.length = 0;
    flairs.length = 0;
    postFlairs.length = 0;
    highlights.clear();
    highlightEnds.clear();
    avatarLookups.length = 0;
    Object.assign(context, { userId: 't2_player', username: undefined, postId: 't3_post', postData: { date: '2026-11-20' } });
    hashes.clear();
    sorted.clear();
    strings.clear();
  };
  return { redis, clear, strings, hashes, sorted, merged, submitted, removed, reported, flairs, postFlairs, highlights, highlightEnds, avatarLookups, context };
});

vi.mock('@devvit/web/server', () => ({
  redis: fake.redis,
  context: fake.context,
  reddit: {
    getCurrentUsername: async () => 'player',
    submitCustomPost: async (options: Record<string, unknown>) => {
      fake.submitted.push(options);
      return {
        id: 't3_challenge',
        url: 'https://www.reddit.com/r/halve_it_dev/comments/challenge/',
        highlight: async (options?: { highlightLabelType?: string; highlightUntil?: Date }) => {
          fake.highlights.set('t3_challenge', options?.highlightLabelType);
          if (options?.highlightUntil) fake.highlightEnds.set('t3_challenge', options.highlightUntil.toISOString());
        },
      };
    },
    getCurrentSubreddit: async () => ({
      getHighlightedPosts: async () => [...fake.highlights.keys()].map((postId) => ({ postId })),
    }),
    // The badge templates "set up badge flairs" makes, one per emoji.
    getUserFlairTemplates: async () =>
      ['it', 'streak', 'perfect', 'gold', 'silver', 'bronze', 'challenge', 'create'].map((emoji) => ({
        id: `template-${emoji}`,
        text: `:halve-${emoji}: badge`,
      })),
    setUserFlair: async (options: { username: string; text: string }) => {
      fake.flairs.push([options.username, options.text]);
    },
    // The post flairs moderators made by hand, spaced and cased as typed.
    getPostFlairTemplates: async () => [
      { id: 'flair-official', text: 'Official Game ' },
      { id: 'flair-creation', text: 'User Creation' },
    ],
    setPostFlair: async (options: { postId: string; flairTemplateId: string }) => {
      fake.postFlairs.push([options.postId, options.flairTemplateId]);
    },
    submitComment: async () => ({ id: 't1_thread', distinguish: async () => {} }),
    // Real accounts are named p<number>; anything else (test players) doesn't exist.
    getUserByUsername: async (name: string) =>
      /^p\d+$/.test(name)
        ? {
            id: `t2_${name}`,
            getSnoovatarUrl: async () => {
              fake.avatarLookups.push(name);
              // p9 is a player who never set up a Reddit avatar.
              return name === 'p9' ? undefined : `https://i.redd.it/avatar-${name}.png`;
            },
          }
        : undefined,
    report: async (post: { id: string }, options: { reason: string }) => {
      fake.reported.push([post.id, options.reason]);
    },
    getPostById: async (id: string) => ({
      id,
      mergePostData: async (postData: unknown) => {
        fake.merged.push([id, postData]);
      },
      remove: async () => {
        fake.removed.push(id);
      },
      unhighlight: async () => {
        fake.highlights.delete(id);
      },
    }),
  },
}));

const { api } = await import('./api');
const { attachPreview, ensureDailyPost } = await import('../core/post');
const { creditPodium } = await import('../core/flair');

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

describe('post flair', () => {
  beforeEach(() => fake.clear());

  it('flairs a new daily post as the official game', async () => {
    await ensureDailyPost(DATE);

    expect(fake.postFlairs).toEqual([['t3_challenge', 'flair-official']]);
  });
});

describe('community highlights', () => {
  beforeEach(() => fake.clear());

  it("swaps yesterday's daily post for the new one, leaving moderators' own highlights", async () => {
    fake.highlights.set('t3_rules', 'ANNOUNCEMENT');
    fake.highlights.set('t3_yesterday', 'EVENT');
    fake.strings.set('post-date:t3_yesterday', '2026-11-19');

    await ensureDailyPost(DATE);

    expect([...fake.highlights]).toEqual([
      ['t3_rules', 'ANNOUNCEMENT'],
      ['t3_challenge', 'EVENT'],
    ]);
  });

  it("ends the highlight when the next day's puzzle is posted", async () => {
    await ensureDailyPost(DATE);

    expect(fake.highlightEnds.get('t3_challenge')).toBe('2026-11-21T00:05:00.000Z');
  });
});

describe('the next game on the result card', () => {
  const TODAY = '2026-11-20';
  beforeEach(() => {
    fake.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    // Daily posts for the 18th to today; the 17th, the first day, was never posted here.
    for (const date of ['2026-11-18', '2026-11-19', TODAY]) fake.strings.set(`post:${date}`, `t3_d${date.slice(-2)}`);
  });
  afterEach(() => vi.useRealTimers());

  /** Finishes the official game of `date`, returning the game the result card offers next. */
  const finish = async (date: string, cuts?: Cut[]): Promise<ResultsResponse['next']> => {
    Object.assign(fake.context, { postData: { date } });
    const init: InitResponse = await (await api.request('/init')).json();
    const made = cuts ?? init.shapes.map((shape, i) => halvingCut(shape, 0.4 + i, 47));
    if (!cuts) {
      for (const [i, cut] of made.entries()) expect((await post('/cut', { index: i, cut })).status).toBe(200);
    }
    const results: ResultsResponse = await (await post('/submit', { cuts: made })).json();
    return results.next;
  };
  const game = (date: string) => ({
    kind: 'daily',
    number: puzzleNumber(date),
    url: `https://www.reddit.com/r/halve_it_dev/comments/d${date.slice(-2)}/`,
  });

  it("offers yesterday's game after today's, then each earlier one, until none are left", async () => {
    expect(await finish(TODAY)).toEqual(game('2026-11-19'));
    expect(await finish('2026-11-19')).toEqual(game('2026-11-18'));
    expect(await finish('2026-11-18')).toBeNull();
  });

  /** A challenge posted by `creator`, `at` ms into the epoch, so later ones are newer. */
  const challenge = (postId: string, creator: string, at: number) => {
    fake.strings.set(`challenge:${postId}`, JSON.stringify({ creator, createdDate: TODAY, shapes: shapesForDate(TODAY) }));
    (fake.sorted.get('challenges') ?? fake.sorted.set('challenges', new Map()).get('challenges'))?.set(postId, at);
  };

  it("then offers the newest player challenge they didn't make and haven't played", async () => {
    challenge('t3_older', 'someone', 1);
    challenge('t3_played', 'other', 2);
    fake.hashes.set('challenge:t3_played:results', new Map([['t2_player', '{}']]));
    challenge('t3_mine', 'player', 3);
    await finish(TODAY);
    await finish('2026-11-19');

    expect(await finish('2026-11-18')).toEqual({
      kind: 'challenge',
      url: 'https://www.reddit.com/r/halve_it_dev/comments/older/',
    });
  });

  it("offers today's game first to someone catching up who hasn't played it", async () => {
    expect(await finish('2026-11-19')).toEqual(game(TODAY));
  });

  it("offers a logged-out player the day before the one they played", async () => {
    Object.assign(fake.context, { userId: '' });
    const cuts = shapesForDate('2026-11-19').map((shape, i) => halvingCut(shape, 0.4 + i, 47));

    expect(await finish('2026-11-19', cuts)).toEqual(game('2026-11-18'));
  });
});

describe('player challenges', () => {
  beforeEach(() => fake.clear());

  /** A loop as a finger would trace it round an ellipse. */
  const loop = (rx: number, ry: number): Pt[] =>
    Array.from({ length: 90 }, (_, i): Pt => {
      const t = (i / 90) * Math.PI * 2;
      return [50 + Math.cos(t) * rx, 50 + Math.sin(t) * ry];
    });
  // Each shape is a list of loops; most here are one loop, one is two overlapping.
  const drawings = [[loop(30, 20)], [loop(25, 25), loop(18, 30)], [loop(32, 16)], [loop(20, 28)], [loop(28, 22)]];

  const TITLE = 'Spiky Things';

  const onChallenge = () => {
    Object.assign(fake.context, { postId: 't3_challenge', postData: { date: '2026-11-24', kind: 'challenge' } });
  };
  const asPlayer = (n: number) => Object.assign(fake.context, { userId: `t2_p${n}`, username: `p${n}` });

  it('posts five fair drawings as a challenge from the player', async () => {
    const res = await post('/challenge', { shapes: drawings, title: TITLE });
    const body: ChallengeResponse = await res.json();

    expect(res.status).toBe(200);
    expect(body.url).toContain('/comments/challenge');
    const sent = fake.submitted[0];
    expect(sent?.runAs).toBe('USER');
    expect(sent?.title).toBe('Spiky Things · Halve It challenge by u/player');
    // The player's title goes to Reddit's safety checks along with the post.
    expect(sent?.userGeneratedContent).toEqual({ text: 'Spiky Things · Halve It challenge by u/player' });
    expect(sent?.postData).toMatchObject({ creator: 'player', title: 'Spiky Things' });
    const saved = JSON.parse(fake.strings.get('challenge:t3_challenge') ?? '{}');
    expect(saved.creator).toBe('player');
    expect(saved.title).toBe('Spiky Things');
    expect(saved.shapes).toHaveLength(5);
    expect(fake.postFlairs).toEqual([['t3_challenge', 'flair-creation']]);
    expect(fake.highlights.size).toBe(0);
  });

  it("tells the result card once the player has posted today's game, so Create can say so up front", async () => {
    await saveRound(45);
    const played: ResultsResponse = await (await post('/submit', {})).json();
    expect(played.canCreate).toBe(true);

    expect((await post('/challenge', { shapes: drawings, title: TITLE })).status).toBe(200);
    const init: InitResponse = await (await api.request('/init')).json();

    expect(init.results?.canCreate).toBe(false);
  });

  it("is offered to other players once they've run out of official games", async () => {
    expect((await post('/challenge', { shapes: drawings, title: TITLE })).status).toBe(200);
    asPlayer(2);
    await saveRound(45);
    const results: ResultsResponse = await (await post('/submit', {})).json();

    expect(results.next).toEqual({ kind: 'challenge', url: 'https://www.reddit.com/r/halve_it_dev/comments/challenge/' });
  });

  it('refuses a drawing too thin to cut fairly, naming the shape', async () => {
    const sliver: Pt[] = Array.from({ length: 90 }, (_, i): Pt => {
      const t = (i / 90) * Math.PI * 2;
      return [50 + Math.cos(t) * 40, 50 + Math.sin(t) * 2];
    });
    const res = await post('/challenge', { title: TITLE, shapes: [drawings[0], [sliver], ...drawings.slice(2)] });

    expect(res.status).toBe(400);
    expect((await res.json()).message).toBe('Shape 2 is too thin in places to cut fairly. Redraw it.');
    expect(fake.submitted).toHaveLength(0);
  });

  it('says when a drawing could not be read, rather than calling it too small', async () => {
    const line: Pt[] = [[10, 10], [90, 90]];
    const res = await post('/challenge', { title: TITLE, shapes: [drawings[0], drawings[1], [loop(32, 16), line], ...drawings.slice(3)] });

    expect(res.status).toBe(400);
    expect((await res.json()).message).toBe('Shape 3 couldn’t be read. Redraw it.');
    expect(fake.submitted).toHaveLength(0);
  });

  it('earns the creator badge by posting a challenge', async () => {
    expect((await post('/challenge', { shapes: drawings, title: TITLE })).status).toBe(200);
    const badges: BadgesResponse = await (await api.request('/badges')).json();
    expect(badges.earned).toEqual([{ badge: 'creator', text: 'The creator' }]);
  });

  it('lets each player post one challenge a day', async () => {
    expect((await post('/challenge', { shapes: drawings, title: TITLE })).status).toBe(200);
    const again = await post('/challenge', { shapes: drawings, title: TITLE });

    expect(again.status).toBe(429);
    expect(fake.submitted).toHaveLength(1);
  });

  it('plays a challenge on its own leaderboard, without touching the streak', async () => {
    await post('/challenge', { shapes: drawings, title: TITLE });
    onChallenge();
    const init: InitResponse = await (await api.request('/init')).json();
    expect(init.challenge).toMatchObject({ creator: 'player', title: 'Spiky Things', avatar: null, leader: null });

    for (const [i, shape] of init.shapes.entries()) {
      expect((await post('/cut', { index: i, cut: halvingCut(shape, 0.5 + i, 48) })).status).toBe(200);
    }
    const results: ResultsResponse = await (await post('/submit', {})).json();

    expect(results.rank).toBe(1);
    expect(results.result.total).toBeCloseTo(10, 0);
    expect(await fake.redis.zCard('day:2026-11-20:board')).toBe(0);
    expect(await fake.redis.hGet('user:t2_player', 'streak')).toBeUndefined();
  });

  it("shows the creator's Reddit avatar, saved on the post and with the challenge", async () => {
    asPlayer(1);
    expect((await post('/challenge', { shapes: drawings, title: TITLE })).status).toBe(200);
    onChallenge();
    const init: InitResponse = await (await api.request('/init')).json();

    expect(fake.submitted[0]?.postData).toMatchObject({ avatar: 'https://i.redd.it/avatar-p1.png' });
    expect(init.challenge).toMatchObject({ creator: 'p1', title: 'Spiky Things', avatar: 'https://i.redd.it/avatar-p1.png' });
  });

  it("asks Reddit for a creator's avatar once, then reuses it, even when they have none", async () => {
    asPlayer(9);
    expect((await post('/challenge', { shapes: drawings, title: TITLE })).status).toBe(200);
    onChallenge();
    const first: InitResponse = await (await api.request('/init')).json();
    const again: InitResponse = await (await api.request('/init')).json();

    expect(first.challenge?.avatar).toBeNull();
    expect(again.challenge?.avatar).toBeNull();
    expect(fake.avatarLookups).toEqual(['p9']);
  });

  it('tidies the title: spaces trimmed, line breaks and runs of spaces made single', async () => {
    expect((await post('/challenge', { shapes: drawings, title: '  Spiky\n\t  Things ' })).status).toBe(200);

    expect(fake.submitted[0]?.title).toBe('Spiky Things · Halve It challenge by u/player');
  });

  it('refuses a game with no title, or one too long for the card, before using up the day', async () => {
    for (const title of [undefined, '   ', 'x'.repeat(31)]) {
      const res = await post('/challenge', { shapes: drawings, title });
      expect(res.status).toBe(400);
      expect((await res.json()).message).toBe('Give your game a title of up to 30 characters.');
    }
    expect(fake.submitted).toHaveLength(0);
    expect((await post('/challenge', { shapes: drawings, title: 'x'.repeat(30) })).status).toBe(200);
  });

  it('turns into a face-off once someone has finished: the viewer against the best score', async () => {
    expect((await post('/challenge', { shapes: drawings, title: TITLE })).status).toBe(200);
    onChallenge();
    asPlayer(2);
    const fresh: InitResponse = await (await api.request('/init')).json();
    expect(fresh.challenge?.leader).toBeNull();

    for (const [i, shape] of fresh.shapes.entries()) {
      expect((await post('/cut', { index: i, cut: halvingCut(shape, 0.5 + i, 46) })).status).toBe(200);
    }
    const played: ResultsResponse = await (await post('/submit', {})).json();
    asPlayer(3);
    const init: InitResponse = await (await api.request('/init')).json();

    expect(init.challenge?.leader).toEqual({
      name: 'p2',
      total: Math.round(played.result.total * 10) / 10,
      avatar: 'https://i.redd.it/avatar-p2.png',
    });
    expect(init.challenge?.viewer).toEqual({ name: 'p3', avatar: 'https://i.redd.it/avatar-p3.png' });
  });

  it('says a challenge has ended once its shapes have expired', async () => {
    onChallenge();
    const res = await api.request('/init');
    expect(res.status).toBe(410);
    expect((await res.json()).message).toContain('ended');
  });

  it('sends a challenge to the mod queue from its fourth report, counting each player once', async () => {
    onChallenge();
    const report = async (n: number): Promise<boolean> => {
      asPlayer(n);
      const reply: ReportResponse = await (await post('/report', {})).json();
      return reply.sentToMods;
    };
    for (const n of [1, 2, 3, 3]) expect(await report(n)).toBe(false);

    expect(await report(4)).toBe(true);
    expect(await report(4)).toBe(false);
    expect(await report(5)).toBe(true);

    expect(fake.reported).toEqual([
      ['t3_challenge', 'Reported as inappropriate by 4 Halve It players'],
      ['t3_challenge', 'Reported as inappropriate by 5 Halve It players'],
    ]);
    expect(fake.removed).toEqual([]);
  });

  it('only takes reports on player challenges', async () => {
    expect((await post('/report', {})).status).toBe(400);
  });
});

describe('badges', () => {
  beforeEach(() => {
    fake.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => vi.useRealTimers());

  const asPlayer = (n: number) => Object.assign(fake.context, { userId: `t2_p${n}`, username: `p${n}` });
  const badges = async (): Promise<BadgesResponse> => (await api.request('/badges')).json();

  /** Plays the daily puzzle of `date` on that day, cutting every shape to leave `target` percent. */
  const playDay = async (date: string, target: number) => {
    vi.setSystemTime(new Date(`${date}T12:00:00Z`));
    Object.assign(fake.context, { postData: { date } });
    const init: InitResponse = await (await api.request('/init')).json();
    for (const [i, shape] of init.shapes.entries()) {
      expect((await post('/cut', { index: i, cut: halvingCut(shape, 0.4 + i, target) })).status).toBe(200);
    }
    expect((await post('/submit', {})).status).toBe(200);
  };

  it('earns the player badge by finishing a puzzle, and perfect cutter for a 0.0 cut', async () => {
    asPlayer(1);
    expect((await badges()).earned).toEqual([]);

    await playDay('2026-11-20', 50);

    expect((await badges()).earned).toEqual([
      { badge: 'player', text: 'Halve It player' },
      { badge: 'perfect', text: 'Perfect cutter' },
    ]);
  });

  it('wears an earned badge as flair, led by its emoji, and refuses badges not earned', async () => {
    asPlayer(1);
    await playDay('2026-11-20', 45);

    const worn = await post('/flair', { badge: 'player' });
    expect(worn.status).toBe(200);
    expect(fake.flairs).toEqual([['p1', ':halve-it: Halve It player']]);
    expect((await badges()).wearing).toBe('player');

    expect((await post('/flair', { badge: 'gold' })).status).toBe(403);
    expect((await post('/flair', { badge: 'developer' })).status).toBe(400);
    expect(fake.flairs).toHaveLength(1);
  });

  it('flags a new flair on the result card until the player opens their flairs', async () => {
    asPlayer(1);
    await playDay('2026-11-20', 45);
    const card = async (): Promise<boolean> => {
      const init: InitResponse = await (await api.request('/init')).json();
      return init.results?.newFlair ?? false;
    };
    expect(await card()).toBe(true);
    // The card carries the flairs themselves, so the sheet opens without waiting for them.
    const init: InitResponse = await (await api.request('/init')).json();
    expect(init.results?.flairs).toEqual({ earned: [{ badge: 'player', text: 'Halve It player' }], wearing: null });

    await api.request('/badges');
    expect(await card()).toBe(false);

    // Playing the next day earns the streak badge, which they haven't seen yet.
    await playDay('2026-11-21', 45);
    expect(await card()).toBe(true);
  });

  it('keeps a worn streak counting each day, and falls back to the player badge when it breaks', async () => {
    asPlayer(1);
    await playDay('2026-11-20', 45);
    await playDay('2026-11-21', 45);
    expect((await post('/flair', { badge: 'streak' })).status).toBe(200);
    expect(fake.flairs.at(-1)).toEqual(['p1', ':halve-streak: 2 Day Streak']);

    await playDay('2026-11-22', 45);
    expect(fake.flairs.at(-1)).toEqual(['p1', ':halve-streak: 3 Day Streak']);

    await playDay('2026-11-24', 45);
    expect(fake.flairs.at(-1)).toEqual(['p1', ':halve-it: Halve It player']);
    expect((await badges()).wearing).toBe('player');
  });

  it("credits yesterday's final top three once, ties sharing a place and test players skipped", async () => {
    const board = 'day:2026-11-19:board';
    await fake.redis.zAdd(
      board,
      { member: 'p1', score: 20 },
      { member: 'p2', score: 20 },
      { member: 'p3', score: 30 },
      { member: 'test-player-1', score: 35 },
      { member: 'p4', score: 40 }
    );
    // p1 already has a win and wears the winner badge, so its count goes up on their flair.
    await fake.redis.hSet('user:t2_p1', { wins: '1', wearing: 'gold', played: '1' });

    await creditPodium('halve_it_dev', '2026-11-19', '2026-11-20');
    await creditPodium('halve_it_dev', '2026-11-19', '2026-11-20');

    expect(await fake.redis.hGet('user:t2_p1', 'wins')).toBe('2');
    expect(await fake.redis.hGet('user:t2_p2', 'wins')).toBe('1');
    expect(await fake.redis.hGet('user:t2_p3', 'bronze')).toBe('1');
    expect(await fake.redis.hGet('user:t2_p3', 'silver')).toBeUndefined();
    expect(await fake.redis.hGet('user:t2_p4', 'bronze')).toBeUndefined();
    expect(fake.flairs).toEqual([['p1', ':halve-gold: 2 Times Winner']]);
  });
});
