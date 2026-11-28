import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateFlairTemplateOptions } from '@devvit/web/server';
import type { BadgeRecord } from './store';

/** Just enough of Devvit's Reddit client: a subreddit's user flair templates, kept in memory. */
const fake = vi.hoisted(() => {
  type Template = { id: string; text: string; options: Record<string, unknown> };
  const templates: Template[] = [];
  const reddit = {
    getUserFlairTemplates: async () => templates.map((t) => ({ id: t.id, text: t.text })),
    createUserFlairTemplate: async (options: { text: string }) => {
      templates.push({ id: `template-${templates.length + 1}`, text: options.text, options });
    },
    editFlairTemplate: async (options: { id: string; text: string }) => {
      const template = templates.find((t) => t.id === options.id);
      if (!template) throw new Error(`No template ${options.id}`);
      template.text = options.text;
      template.options = options;
    },
  };
  return { templates, reddit };
});

vi.mock('@devvit/web/server', () => ({ reddit: fake.reddit }));

const { earnedBadges, setUpBadgeFlairs } = await import('./flair');

const TEMPLATES = [
  ':halve-it: Halve It player',
  ':halve-streak: Day Streak',
  ':halve-perfect: Perfect cutter',
  ':halve-gold: Winner',
  ':halve-silver: 2nd place',
  ':halve-bronze: 3rd place',
  ':halve-challenge: New challenger',
  ':halve-create: The creator',
  ':halve-developer: Dev guy',
];

describe('setUpBadgeFlairs', () => {
  beforeEach(() => {
    fake.templates.length = 0;
  });

  it('creates one mod-only template per badge, each led by its emoji', async () => {
    const result = await setUpBadgeFlairs('halve_it_dev');

    expect(result).toEqual({ created: TEMPLATES.length, updated: 0 });
    expect(fake.templates.map((t) => t.text)).toEqual(TEMPLATES);
    for (const { options } of fake.templates) {
      expect(options).toMatchObject<Partial<CreateFlairTemplateOptions>>({
        subredditName: 'halve_it_dev',
        modOnly: true,
        allowUserEdits: false,
        allowableContent: 'all',
      });
    }
  });

  it('updates the existing templates when run again instead of adding duplicates', async () => {
    await setUpBadgeFlairs('halve_it_dev');
    const ids = fake.templates.map((t) => t.id);

    const result = await setUpBadgeFlairs('halve_it_dev');

    expect(result).toEqual({ created: 0, updated: TEMPLATES.length });
    expect(fake.templates.map((t) => t.id)).toEqual(ids);
  });

  it('recognises a badge by its emoji even after its wording was changed by hand', async () => {
    fake.templates.push({ id: 'old-gold', text: ':halve-gold: Champion', options: {} });

    await setUpBadgeFlairs('halve_it_dev');

    expect(fake.templates.filter((t) => t.text.startsWith(':halve-gold:'))).toEqual([
      expect.objectContaining({ id: 'old-gold', text: ':halve-gold: Winner' }),
    ]);
  });
});

describe('earnedBadges', () => {
  const nothing: BadgeRecord = {
    played: false,
    perfect: false,
    challenged: false,
    created: false,
    wins: 0,
    silver: false,
    bronze: false,
    wearing: null,
    seen: [],
  };

  it('earns nothing before playing', () => {
    expect(earnedBadges(nothing, 0)).toEqual([]);
  });

  it('shows the streak from two days, with the number', () => {
    expect(earnedBadges(nothing, 1)).toEqual([]);
    expect(earnedBadges(nothing, 2)).toEqual([{ badge: 'streak', text: '2 Day Streak' }]);
    expect(earnedBadges(nothing, 7)).toEqual([{ badge: 'streak', text: '7 Day Streak' }]);
  });

  it('counts wins, saying "Time" for one and "Times" for more', () => {
    expect(earnedBadges({ ...nothing, wins: 1 }, 0)).toEqual([{ badge: 'gold', text: '1 Time Winner' }]);
    expect(earnedBadges({ ...nothing, wins: 3 }, 0)).toEqual([{ badge: 'gold', text: '3 Times Winner' }]);
  });

  it('lists every earned badge in display order, silver and bronze without a count', () => {
    const everything: BadgeRecord = {
      played: true,
      perfect: true,
      challenged: true,
      created: true,
      wins: 2,
      silver: true,
      bronze: true,
      wearing: 'gold',
      seen: [],
    };
    expect(earnedBadges(everything, 4)).toEqual([
      { badge: 'player', text: 'Halve It player' },
      { badge: 'streak', text: '4 Day Streak' },
      { badge: 'perfect', text: 'Perfect cutter' },
      { badge: 'gold', text: '2 Times Winner' },
      { badge: 'silver', text: '2nd place' },
      { badge: 'bronze', text: '3rd place' },
      { badge: 'challenger', text: 'New challenger' },
      { badge: 'creator', text: 'The creator' },
    ]);
  });
});
