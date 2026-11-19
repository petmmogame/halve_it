import { createTelemetryClient } from '@devvit/analytics/client/reddit';

/**
 * Requests are sent with keepalive so the final "left mid-round" event still
 * goes out while the expanded view is closing.
 */
const telemetry = createTelemetryClient({
  fetch: (input, init) => fetch(input, { ...init, keepalive: true }),
});

/** Journey events go out one after another, and a failure never interrupts play. */
let queue: Promise<unknown> = Promise.resolve();

const send = (event: () => Promise<unknown>): void => {
  queue = queue.then(event).catch((error: unknown) => {
    console.warn('Journey event failed', error);
  });
};

/** Where the current round is: no journey, mid-round, or finished. */
let state: 'idle' | 'playing' | 'done' = 'idle';

const abandon = () => {
  if (state !== 'playing') return;
  state = 'done';
  // Sent directly rather than queued: the page may be gone before the queue drains.
  void telemetry.endJourney({ complete: false }).catch(() => undefined);
};

// Closing the expanded view tears the page down; record a round left unfinished.
window.addEventListener('pagehide', abandon);

export const journey = {
  /** The game has loaded and can be played. */
  ready: () => send(() => telemetry.appReady()),

  /** The player committed their first cut of the day. */
  start: () => {
    state = 'playing';
    send(() => telemetry.startJourney());
  },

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
  finish: (totalError: number) => {
    state = 'done';
    send(() =>
      telemetry.endJourney({
        complete: true,
        game: { win: true, score: Math.round(Math.max(0, 100 - totalError) * 10) },
      })
    );
  },

  interaction: (action: string) => send(() => telemetry.interaction({ action })),
};
