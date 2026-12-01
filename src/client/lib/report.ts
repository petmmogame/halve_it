import { context, navigateTo, showToast } from '@devvit/web/client';
import type { ReportResponse } from '../../shared/api';
import { getJson } from './api';
import { journey } from './journey';

/** Opens a message to the community's moderators about a problem with the game. */
export const reportProblem = (puzzle?: number): void => {
  journey.interaction('report_opened');
  const subject = encodeURIComponent(
    puzzle === undefined ? 'Halve It: problem report' : `Halve It #${puzzle}: problem report`
  );
  navigateTo(`https://www.reddit.com/message/compose/?to=/r/${context.subredditName}&subject=${subject}`);
};

/**
 * Reports a player-made challenge as inappropriate. Each player counts once,
 * and after more than three reports the challenge goes to the moderators.
 */
export const reportChallenge = async (): Promise<void> => {
  journey.interaction('challenge_reported');
  try {
    const { sentToMods } = await getJson<ReportResponse>('/api/report', {});
    showToast(sentToMods ? 'Thanks. The moderators will take a look.' : 'Thanks, your report has been counted.');
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'Could not send your report. Try again later.');
  }
};
