import { telemetry } from '@devvit/analytics/client/reddit';

/**
 * Journey events are sent one after another so they arrive in order, and a
 * failed event never interrupts play.
 */
let queue: Promise<unknown> = Promise.resolve();

const send = (event: () => Promise<unknown>): void => {
  queue = queue.then(event).catch((error: unknown) => {
    console.warn('Journey event failed', error);
  });
};

export const journey = {
  /** The game has loaded and can be played. */
  ready: () => send(() => telemetry.appReady()),

  /** The player committed their first cut of the day. */
  start: () => send(() => telemetry.startJourney()),

  /** A shape was cut. `done` counts finished shapes out of `of`. */
  shapeCut: (done: number, of: number, grade: string) =>
    send(() =>
      telemetry.progress({
        progress: done / of,
        action: 'shape_cut',
        actionDetails: `shape_${done}_${grade}`,
      })
    ),

  /** All shapes are cut and the result was accepted by the server. */
  finish: (totalError: number) =>
    send(() =>
      telemetry.endJourney({
        complete: true,
        game: { win: true, score: Math.round(Math.max(0, 100 - totalError) * 10) },
      })
    ),

  interaction: (action: string) => send(() => telemetry.interaction({ action })),
};
