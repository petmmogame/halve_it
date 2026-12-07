import type { Cut, Pt, Shape } from './geometry';

export const SHAPES_PER_DAY = 5;

/** The day Halve It #1 was posted. */
export const FIRST_DATE = '2026-11-17';

const DAY_MS = 86_400_000;

export const utcDate = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const addDays = (date: string, days: number): string =>
  utcDate(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);

export const puzzleNumber = (date: string): number =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${FIRST_DATE}T00:00:00Z`)) / DAY_MS) + 1;

export const isDateString = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export const prettyDate = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** How far a cut landed from a perfect 50/50, in percentage points. */
export const errorOf = (leftPct: number): number => Math.round(Math.abs(50 - leftPct) * 10) / 10;

export type Grade = 'great' | 'good' | 'okay' | 'rough';

export const gradeOf = (error: number): Grade =>
  error < 1 ? 'great' : error < 3 ? 'good' : error < 6 ? 'okay' : 'rough';

export const GRADE_EMOJI: Record<Grade, string> = {
  great: '🟩',
  good: '🟨',
  okay: '🟧',
  rough: '🟥',
};

export const totalError = (shares: readonly number[]): number =>
  Math.round(shares.reduce((sum, s) => sum + errorOf(s), 0) * 10) / 10;

export const formatPct = (n: number): string => n.toFixed(1);

export type DayResult = {
  cuts: Cut[];
  /** Share of each shape left of the cut, 0..100. */
  shares: number[];
  /** Sum of the per-shape errors. Lower is better. */
  total: number;
  shared: boolean;
};

export type InitResponse = {
  date: string;
  number: number;
  /** The day's shapes, made once on the server and kept, so the browser never runs the generator. */
  shapes: Shape[];
  /** What each shape is called when it's a recognisable silhouette ("Australia"), else null. */
  labels: (string | null)[];
  /** False when this post's puzzle is no longer the live one. */
  live: boolean;
  username: string | null;
  result: DayResult | null;
  /** Cuts already made on this puzzle, in order, while the round is unfinished. */
  progress: Cut[];
  streak: number;
  players: number;
  /** The full result card, included once the player has played, so one request is enough. */
  results: ResultsResponse | null;
  /** Set when this post is a challenge a player made, rather than the daily puzzle. */
  challenge: ChallengeInfo | null;
};

/** A player shown on a challenge card: their name and Reddit avatar (null when they have none). */
export type Duelist = { name: string; avatar: string | null };

export type ChallengeInfo = {
  creator: string;
  /** The title the creator gave their game; null for challenges posted before titles existed. */
  title: string | null;
  /** The creator's Reddit avatar; null when they have none. */
  avatar: string | null;
  /** Who holds the best score and what it is; null until someone has finished the challenge. */
  leader: (Duelist & { total: number }) | null;
  /** The player looking at the card, set against the leader; null when logged out. */
  viewer: Duelist | null;
};

/** How a puzzle is named: "Halve It #7", or the challenge's creator. */
export const puzzleTitle = (puzzle: {
  number: number;
  challenge: Pick<ChallengeInfo, 'creator' | 'title'> | null;
}): string => {
  if (!puzzle.challenge) return `Halve It #${puzzle.number}`;
  const { creator, title } = puzzle.challenge;
  return title ? `${title} · Halve It challenge by ${creator}` : `Halve It challenge by ${creator}`;
};

/** The score comment a player can post, posted from their account into the results thread. */
export const scoreComment = (title: string, result: DayResult): string => {
  const squares = result.shares.map((s) => GRADE_EMOJI[gradeOf(errorOf(s))]).join('');
  const splits = result.shares
    .map((s) => `${formatPct(Math.max(s, 100 - s))}/${formatPct(Math.min(s, 100 - s))}`)
    .join(' · ');
  return `${title}: off by ${formatPct(result.total)}% in total

${squares}

${splits}`;
};

export type LeaderRow = { name: string; total: number };

/** The game the result card offers next: an earlier official one, or another player's challenge. */
export type NextGame = { kind: 'daily'; number: number; url: string } | { kind: 'challenge'; url: string };

export type ResultsResponse = {
  result: DayResult;
  /** 1-based; null when the result was not saved (logged out). */
  rank: number | null;
  players: number;
  average: number | null;
  streak: number;
  top: LeaderRow[];
  /** Whether the player joined the subreddit from the game. */
  joined: boolean;
  /** The player's flairs, sent with the card so the flair sheet opens already filled in; null when logged out. */
  flairs: BadgesResponse | null;
  /** Whether the player has earned a flair they haven't looked at yet. */
  newFlair: boolean;
  /**
   * The newest official game the player hasn't finished, else the newest player
   * challenge they haven't; null when there's nothing left, so the card offers
   * making a game instead.
   */
  next: NextGame | null;
  /** False once the player has posted their one game for today, so Create can say so before they draw. */
  canCreate: boolean;
};

/** Badges a player can earn and wear as their user flair in the subreddit, in the order they're shown. */
export const BADGES = ['player', 'streak', 'perfect', 'gold', 'silver', 'bronze', 'creator'] as const;
export type Badge = (typeof BADGES)[number];

export const isBadge = (value: unknown): value is Badge => BADGES.some((badge) => badge === value);

/** A badge the player has earned, with the words it shows, e.g. "7 Day Streak". */
export type EarnedBadge = { badge: Badge; text: string };

export type BadgesResponse = {
  earned: EarnedBadge[];
  /** The badge the player last chose to wear here, if any. */
  wearing: Badge | null;
};

export type WearRequest = { badge: Badge };

/** Whether a rank is on the podium: first, second or third. */
export const onPodium = (rank: number | null): boolean => rank !== null && rank >= 1 && rank <= 3;

export const untilNextPuzzle = (now = Date.now()): string => {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 5);
  const minutes = Math.max(1, Math.round((next - now) / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

/** Logged-in players save each cut as they make it; that saved cut is the one that counts. */
export type CutRequest = { index: number; cut: Cut };
export type CutResponse = { cut: Cut };

/** Logged-in players' results are scored from their saved cuts; `cuts` is used only when logged out. */
export type SubmitRequest = { cuts: Cut[] };

export type ApiError = { status: 'error'; message: string };

/** A player's five drawn shapes, each the loops drawn for it on the board. */
export type ChallengeRequest = { shapes: Pt[][][]; title: string };

/** The longest title a player can give their game, so it fits the game card on a phone. */
export const MAX_TITLE_LENGTH = 30;

/**
 * A game title as typed, tidied: spaces trimmed and runs of them (or line
 * breaks) made single, control characters dropped. Null when nothing is left
 * or it's longer than MAX_TITLE_LENGTH.
 */
export const cleanTitle = (typed: unknown): string | null => {
  if (typeof typed !== 'string') return null;
  // eslint-disable-next-line no-control-regex -- stripping control characters is the point
  const title = typed.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return title.length > 0 && [...title].length <= MAX_TITLE_LENGTH ? title : null;
};
export type ChallengeResponse = { url: string };

/** Reporting a challenge; it is taken down once enough players have reported it. */
/** Whether this report was passed on to the subreddit's moderators. */
export type ReportResponse = { sentToMods: boolean };
