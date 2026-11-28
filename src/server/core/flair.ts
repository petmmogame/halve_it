import { type CreateFlairTemplateOptions, reddit } from '@devvit/web/server';
import { BADGES, type Badge, type BadgesResponse, type EarnedBadge } from '../../shared/api';
import { type BadgeRecord, claimPodium, getBadgeRecord, getStreak, recordPlace, setWearing } from './store';

type BadgeFlair = {
  /** The custom emoji's name in the subreddit, uploaded by moderators from assets/brand/emoji. */
  emoji: string;
  /** The template's text; badges with a number show the player's own, e.g. "7 Day Streak". */
  text: string;
  backgroundColor: string;
  textColor: 'light' | 'dark';
};

const FLAIRS: Record<Badge | 'developer', BadgeFlair> = {
  player: { emoji: 'halve-it', text: 'Halve It player', backgroundColor: '#283285', textColor: 'light' },
  streak: { emoji: 'halve-streak', text: 'Day Streak', backgroundColor: '#7850ff', textColor: 'light' },
  perfect: { emoji: 'halve-perfect', text: 'Perfect cutter', backgroundColor: '#1d7424', textColor: 'light' },
  gold: { emoji: 'halve-gold', text: 'Winner', backgroundColor: '#f2b31f', textColor: 'dark' },
  silver: { emoji: 'halve-silver', text: '2nd place', backgroundColor: '#c3cde2', textColor: 'dark' },
  bronze: { emoji: 'halve-bronze', text: '3rd place', backgroundColor: '#d98446', textColor: 'dark' },
  challenger: { emoji: 'halve-challenge', text: 'New challenger', backgroundColor: '#d02bb0', textColor: 'light' },
  creator: { emoji: 'halve-create', text: 'The creator', backgroundColor: '#0f9e8e', textColor: 'light' },
  /** The developer's own badge: the app never awards it; moderators assign it by hand. */
  developer: { emoji: 'halve-developer', text: 'Dev guy', backgroundColor: '#1a9be0', textColor: 'light' },
};

/** The streak badge shows from this many days in a row. */
export const MIN_STREAK = 2;

const emojiCode = (flair: BadgeFlair): string => `:${flair.emoji}:`;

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
  for (const flair of Object.values(FLAIRS)) {
    const options: CreateFlairTemplateOptions = {
      subredditName,
      text: `${emojiCode(flair)} ${flair.text}`,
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

/** The words a badge shows for this player, or null if they haven't earned it. */
const badgeText = (badge: Badge, record: BadgeRecord, streak: number): string | null => {
  switch (badge) {
    case 'player':
      return record.played ? FLAIRS.player.text : null;
    case 'streak':
      return streak >= MIN_STREAK ? `${streak} Day Streak` : null;
    case 'perfect':
      return record.perfect ? FLAIRS.perfect.text : null;
    case 'gold':
      return record.wins > 0 ? `${record.wins} ${record.wins === 1 ? 'Time' : 'Times'} Winner` : null;
    case 'silver':
      return record.silver ? FLAIRS.silver.text : null;
    case 'bronze':
      return record.bronze ? FLAIRS.bronze.text : null;
    case 'challenger':
      return record.challenged ? FLAIRS.challenger.text : null;
    case 'creator':
      return record.created ? FLAIRS.creator.text : null;
  }
};

/** Every badge a player has earned, in display order. */
export const earnedBadges = (record: BadgeRecord, streak: number): EarnedBadge[] =>
  BADGES.flatMap((badge) => {
    const text = badgeText(badge, record, streak);
    return text ? [{ badge, text }] : [];
  });

type Player = { id: string; name: string };

/** Sets a player's flair to a badge, using the subreddit's template for it. */
const setBadgeFlair = async (subredditName: string, username: string, earned: EarnedBadge): Promise<void> => {
  const code = emojiCode(FLAIRS[earned.badge]);
  const templates = await reddit.getUserFlairTemplates(subredditName);
  const template = templates.find((t) => t.text.startsWith(code));
  if (!template) throw new Error(`No ${earned.badge} badge flair in r/${subredditName}; run "set up badge flairs"`);
  await reddit.setUserFlair({ subredditName, username, flairTemplateId: template.id, text: `${code} ${earned.text}` });
};

/**
 * The player's badges for the result card, and whether any is one they
 * haven't seen yet. A growing count on a badge they've seen isn't new.
 */
export const getBadgesForCard = async (
  player: Player,
  today: string
): Promise<{ flairs: BadgesResponse; newFlair: boolean }> => {
  const [record, streak] = await Promise.all([getBadgeRecord(player.id), getStreak(player.id, today)]);
  const earned = earnedBadges(record, streak);
  return {
    flairs: { earned, wearing: record.wearing },
    newFlair: earned.some((b) => !record.seen.includes(b.badge)),
  };
};

export const getBadges = async (player: Player, today: string): Promise<BadgesResponse> => {
  const [record, streak] = await Promise.all([getBadgeRecord(player.id), getStreak(player.id, today)]);
  return { earned: earnedBadges(record, streak), wearing: record.wearing };
};

/**
 * Wears an earned badge as the player's flair, only ever when they choose to.
 * Returns null if they haven't earned it.
 */
export const wearBadge = async (
  subredditName: string,
  player: Player,
  badge: Badge,
  today: string
): Promise<BadgesResponse | null> => {
  const { earned } = await getBadges(player, today);
  const chosen = earned.find((b) => b.badge === badge);
  if (!chosen) return null;
  await setBadgeFlair(subredditName, player.name, chosen);
  await setWearing(player.id, badge);
  return { earned, wearing: badge };
};

/**
 * Keeps the number on a worn streak or winner badge current. A streak that has
 * ended can't be shown, so its wearer goes back to the Halve It player badge.
 */
export const refreshWornBadge = async (subredditName: string, player: Player, today: string): Promise<void> => {
  const [record, streak] = await Promise.all([getBadgeRecord(player.id), getStreak(player.id, today)]);
  if (record.wearing !== 'streak' && record.wearing !== 'gold') return;
  const earned = earnedBadges(record, streak);
  const worn = earned.find((b) => b.badge === record.wearing) ?? earned.find((b) => b.badge === 'player');
  if (!worn) return;
  await setBadgeFlair(subredditName, player.name, worn);
  if (worn.badge !== record.wearing) await setWearing(player.id, worn.badge);
};

/**
 * Credits a finished day's final top three, once: a win for first, the medal
 * for second and third. Names that aren't real accounts (test players) are skipped.
 */
export const creditPodium = async (subredditName: string, date: string, today: string): Promise<void> => {
  const podium = await claimPodium(date);
  if (!podium) return;
  for (const { name, place } of podium) {
    try {
      const account = await reddit.getUserByUsername(name);
      if (!account) continue;
      await recordPlace(account.id, place);
      if (place === 1) await refreshWornBadge(subredditName, { id: account.id, name }, today);
    } catch (error) {
      console.error(`Could not credit ${name} with place ${place} on ${date}`, error);
    }
  }
};
