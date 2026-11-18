import { context, navigateTo } from '@devvit/web/client';
import { journey } from './journey';

/** Opens a message to the community's moderators about a problem with the game. */
export const reportProblem = (puzzle?: number): void => {
  journey.interaction('report_opened');
  const subject = encodeURIComponent(
    puzzle === undefined ? 'Halve It: problem report' : `Halve It #${puzzle}: problem report`
  );
  navigateTo(`https://www.reddit.com/message/compose/?to=/r/${context.subredditName}&subject=${subject}`);
};
