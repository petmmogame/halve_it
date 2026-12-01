import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Just enough of Devvit's Redis for the daily job, recording which keys get an expiry. */
const fake = vi.hoisted(() => {
  const strings = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const expired: string[] = [];
  const redis = {
    get: async (key: string) => strings.get(key),
    set: async (key: string, value: string, options?: { nx?: boolean }) => {
      if (options?.nx && strings.has(key)) return '';
      strings.set(key, value);
      return 'OK';
    },
    expire: async (key: string) => {
      expired.push(key);
    },
    hKeys: async (key: string) => [...(hashes.get(key)?.keys() ?? [])],
    zRange: async () => [],
  };
  return { redis, strings, hashes, expired };
});

vi.mock('@devvit/web/server', () => ({ redis: fake.redis, context: { subredditName: 'halve_it_dev' }, reddit: {} }));
// Posting is not what's under test; the daily post always exists already here.
vi.mock('../core/post', () => ({
  today: () => '2026-11-28',
  ensureDailyPost: async () => ({ id: 't3_today', created: false }),
  attachPreview: async () => {},
  forgetPost: async () => {},
}));

const { cron } = await import('./triggers');

describe('the daily job', () => {
  beforeEach(() => {
    fake.strings.clear();
    fake.hashes.clear();
    fake.expired.length = 0;
  });

  it("never extends the 30 days a player's data is kept", async () => {
    // Someone played eight days ago and hasn't been back since.
    fake.hashes.set('day:2026-11-20:results', new Map([['t2_old', '{}']]));

    const res = await cron.request('/daily-post', { method: 'POST' });

    expect(res.status).toBe(200);
    expect(fake.expired).not.toContain('user:t2_old');
    expect(fake.expired.filter((key) => key.startsWith('day:2026-11-20'))).toEqual([]);
  });
});
