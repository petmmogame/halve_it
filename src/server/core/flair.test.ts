import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateFlairTemplateOptions } from '@devvit/web/server';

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

const { BADGES, setUpBadgeFlairs, streakFlairText } = await import('./flair');

describe('setUpBadgeFlairs', () => {
  beforeEach(() => {
    fake.templates.length = 0;
  });

  it('creates one mod-only template per badge, each led by its emoji', async () => {
    const result = await setUpBadgeFlairs('halve_it_dev');

    expect(result).toEqual({ created: Object.keys(BADGES).length, updated: 0 });
    expect(fake.templates.map((t) => t.text)).toEqual([
      ':halve-it: Halve It player',
      ':halve-streak: Day Streak',
      ':halve-perfect: Perfect cutter',
      ':halve-gold: 1st place',
      ':halve-silver: 2nd place',
      ':halve-bronze: 3rd place',
      ':halve-challenge: New challenger',
      ':halve-create: The creator',
      ':halve-developer: Dev guy',
    ]);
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

    expect(result).toEqual({ created: 0, updated: Object.keys(BADGES).length });
    expect(fake.templates.map((t) => t.id)).toEqual(ids);
  });

  it('recognises a badge by its emoji even after its wording was changed by hand', async () => {
    fake.templates.push({ id: 'old-gold', text: ':halve-gold: Champion', options: {} });

    await setUpBadgeFlairs('halve_it_dev');

    expect(fake.templates.filter((t) => t.text.startsWith(':halve-gold:'))).toEqual([
      expect.objectContaining({ id: 'old-gold', text: ':halve-gold: 1st place' }),
    ]);
  });
});

describe('streakFlairText', () => {
  it("puts the player's streak in front of the badge", () => {
    expect(streakFlairText(7)).toBe(':halve-streak: 7 Day Streak');
  });
});
