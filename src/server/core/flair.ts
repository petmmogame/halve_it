import { type CreateFlairTemplateOptions, reddit } from '@devvit/web/server';

export type Badge = 'player' | 'streak' | 'perfect' | 'gold' | 'silver' | 'bronze' | 'challenger' | 'creator' | 'developer';

type BadgeFlair = {
  /** The custom emoji's name in the subreddit, uploaded by moderators from assets/brand/emoji. */
  emoji: string;
  text: string;
  backgroundColor: string;
  textColor: 'light' | 'dark';
};

export const BADGES: Record<Badge, BadgeFlair> = {
  player: { emoji: 'halve-it', text: 'Halve It player', backgroundColor: '#283285', textColor: 'light' },
  // Worn with the player's own number in front, e.g. "7 Day Streak" (see streakFlairText).
  streak: { emoji: 'halve-streak', text: 'Day Streak', backgroundColor: '#7850ff', textColor: 'light' },
  perfect: { emoji: 'halve-perfect', text: 'Perfect cutter', backgroundColor: '#1d7424', textColor: 'light' },
  gold: { emoji: 'halve-gold', text: '1st place', backgroundColor: '#f2b31f', textColor: 'dark' },
  silver: { emoji: 'halve-silver', text: '2nd place', backgroundColor: '#c3cde2', textColor: 'dark' },
  bronze: { emoji: 'halve-bronze', text: '3rd place', backgroundColor: '#d98446', textColor: 'dark' },
  /** Challenged a friend. */
  challenger: { emoji: 'halve-challenge', text: 'New challenger', backgroundColor: '#d02bb0', textColor: 'light' },
  /** Drew and posted their own challenge. */
  creator: { emoji: 'halve-create', text: 'The creator', backgroundColor: '#0f9e8e', textColor: 'light' },
  /** The developer's own badge: the app never awards it; moderators assign it by hand. */
  developer: { emoji: 'halve-developer', text: 'Dev guy', backgroundColor: '#1a9be0', textColor: 'light' },
};

const emojiCode = (flair: BadgeFlair): string => `:${flair.emoji}:`;

const flairText = (flair: BadgeFlair): string => `${emojiCode(flair)} ${flair.text}`;

export const badgeFlairText = (badge: Badge): string => flairText(BADGES[badge]);

/** The streak badge as a player wears it, with their current streak. */
export const streakFlairText = (days: number): string => `${emojiCode(BADGES.streak)} ${days} Day Streak`;

/**
 * Creates each badge's flair template in the subreddit, or brings an existing
 * one up to date. Templates are mod-only, so players can't pick a badge they
 * haven't earned. A template is recognised by its emoji, so running this again
 * never makes duplicates, even after a badge's wording changes.
 */
export const setUpBadgeFlairs = async (subredditName: string): Promise<{ created: number; updated: number }> => {
  const existing = await reddit.getUserFlairTemplates(subredditName);
  let created = 0;
  let updated = 0;
  for (const flair of Object.values(BADGES)) {
    const options: CreateFlairTemplateOptions = {
      subredditName,
      text: flairText(flair),
      backgroundColor: flair.backgroundColor,
      textColor: flair.textColor,
      modOnly: true,
      allowUserEdits: false,
      allowableContent: 'all',
    };
    const found = existing.find((template) => template.text.startsWith(emojiCode(flair)));
    if (found) {
      await reddit.editFlairTemplate({ ...options, id: found.id });
      updated++;
    } else {
      await reddit.createUserFlairTemplate(options);
      created++;
    }
  }
  return { created, updated };
};
