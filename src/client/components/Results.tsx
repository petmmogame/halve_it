import { type MouseEvent, useEffect, useRef, useState } from 'react';
import { context, navigateTo, showToast } from '@devvit/web/client';
import {
  type InitResponse,
  type NextGame,
  type ResultsResponse,
  errorOf,
  formatPct,
  gradeOf,
  onPodium,
  prettyDate,
  untilNextPuzzle,
} from '../../shared/api';
import type { Shape } from '../../shared/geometry';
import { getJson } from '../lib/api';
import { journey } from '../lib/journey';
import { reportChallenge, reportProblem } from '../lib/report';
import { sound } from '../lib/sound';
import badgeIcon from '../assets/badges/it.png';
import { BadgeSheet } from './BadgeSheet';
import { Confetti } from './Confetti';
import { PodiumMessage } from './PodiumMessage';
import { Mini } from './Mini';
import { type Medal, Trophy } from './Trophy';

type ResultsProps = {
  init: InitResponse;
  shapes: Shape[];
  data: ResultsResponse;
  /** The round was finished just now (not a card reopened later), so a top-three place gets a celebration. */
  celebrate?: boolean;
  /** Opens the drawing screen, to make a challenge of your own. */
  onCreate: (e: MouseEvent) => void;
};

/** Medals for the top three places, in order. */
const MEDALS: readonly Medal[] = ['gold', 'silver', 'bronze'];

const SHARE_STATES = ['ready', 'posting', 'posted'] as const;
type ShareState = (typeof SHARE_STATES)[number];

const SHARE_LABELS: Record<ShareState, string> = {
  ready: 'Post score as comment',
  posting: 'Posting…',
  posted: 'Score posted ✓',
};

const nextLabel = (next: NextGame | null): string =>
  !next ? 'Create your own game' : next.kind === 'daily' ? `Play Halve It #${next.number}` : "Play a player's game";

/** Says a player has already posted their one game today, before they start drawing another. */
const OneGameSheet = ({ onClose }: { onClose: () => void }) => (
  <div className="sheet-backdrop" onClick={onClose}>
    <div className="sheet" role="dialog" aria-labelledby="one-game-title" onClick={(e) => e.stopPropagation()}>
      <header className="sheet-head">
        <h2 id="one-game-title">One Game a Day</h2>
        <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      <p className="caption sheet-note">
        You&rsquo;ve already posted a game today. Come back tomorrow to make another!
      </p>
      <button type="button" className="cta" onClick={onClose}>
        Got it
      </button>
    </div>
  </div>
);

/** How many leaderboard rows fit on the card without scrolling. */
const TOP_ROWS = 3;

export const Results = ({ init, shapes, data, celebrate = false, onCreate }: ResultsProps) => {
  const { result } = data;
  const podium = celebrate && onPodium(data.rank);
  // Sparkle once per card, even if React runs the effect again.
  const sparkled = useRef(false);
  useEffect(() => {
    if (!podium || sparkled.current) return;
    sparkled.current = true;
    sound.sparkle();
  }, [podium]);
  const [shared, setShared] = useState(result.shared);
  const [posting, setPosting] = useState(false);
  const [countdown, setCountdown] = useState(() => untilNextPuzzle());
  const [showFlairs, setShowFlairs] = useState(false);
  const [flairs, setFlairs] = useState(data.flairs);
  const [newFlair, setNewFlair] = useState(data.newFlair);

  const openFlairs = () => {
    setNewFlair(false);
    setShowFlairs(true);
  };
  const [joined, setJoined] = useState(data.joined);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCountdown(untilNextPuzzle()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const shareState: ShareState = shared ? 'posted' : posting ? 'posting' : 'ready';

  const share = async () => {
    setPosting(true);
    try {
      await getJson<{ status: string }>('/api/share', {});
      setShared(true);
      journey.interaction('result_shared');
      showToast('Your score is in the results thread');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not post your comment');
    } finally {
      setPosting(false);
    }
  };

  const join = async () => {
    setJoining(true);
    try {
      await getJson<{ joined: boolean }>('/api/join', {});
      setJoined(true);
      journey.interaction('subreddit_joined');
      showToast(`Joined r/${context.subredditName}`);
    } catch {
      // Until Reddit grants the app permission to subscribe for players,
      // send them to the community page, where Join is one tap.
      journey.interaction('subreddit_visit');
      navigateTo(`https://www.reddit.com/r/${context.subredditName}/`);
    } finally {
      setJoining(false);
    }
  };

  const { next } = data;
  // Players who've posted today's game hear so now, not after drawing five shapes.
  const [limitShown, setLimitShown] = useState(false);
  const create = (e: MouseEvent) => {
    if (data.canCreate) onCreate(e);
    else setLimitShown(true);
  };
  // With nothing left to play, the main button makes a game instead.
  const playNext = (e: MouseEvent) => {
    if (!next) return create(e);
    journey.interaction(next.kind === 'daily' ? 'catch_up_opened' : 'player_game_opened');
    navigateTo(next.url);
  };

  const top = data.top.slice(0, TOP_ROWS);
  const inTop = top.some((row) => row.name === init.username);
  const loggedIn = init.username !== null;

  return (
    <main className="screen results">
      <section className="card result-card">
        {loggedIn && (
          <div className="flairs-corner">
            <button type="button" className="flairs-btn" onClick={openFlairs}>
              <img src={badgeIcon} alt="" width={24} height={24} />
              User Flairs
            </button>
            {newFlair && (
              <p className="flair-nudge" role="status">
                New User Flair Obtained!
              </p>
            )}
          </div>
        )}
        <p className={loggedIn ? 'eyebrow beside-flairs' : 'eyebrow'}>
          {init.challenge ? (
            <>Challenge by u/{init.challenge.creator}</>
          ) : (
            <>
              Halve It #{init.number} · {prettyDate(init.date)}
              {init.live ? '' : ' · past puzzle'}
            </>
          )}
        </p>
        <h1 className="total">
          <span className="total-label">Off by</span>{' '}
          <span className="total-score">
            {formatPct(result.total)}
            <span className="total-unit">%</span>
          </span>
        </h1>

        <ol className="recap recap-static" aria-label="Your five cuts">
          {result.shares.map((s, i) => {
            const shape = shapes[i];
            return (
              <li key={i} className={`recap-item grade-${gradeOf(errorOf(s))}`}>
                {shape && <Mini shape={shape} cut={result.cuts[i]} />}
                <span className="recap-off">{formatPct(errorOf(s))}</span>
              </li>
            );
          })}
        </ol>

        <dl className="stats">
          <div>
            <dt>Rank</dt>
            <dd>{data.rank ? data.rank.toLocaleString() : '–'}</dd>
          </div>
          <div>
            <dt>Streak</dt>
            <dd>
              {data.streak}
              <small>{data.streak === 1 ? ' day' : ' days'}</small>
            </dd>
          </div>
          <div>
            <dt>Average</dt>
            <dd>{data.average !== null ? `${formatPct(data.average)}%` : '–'}</dd>
          </div>
        </dl>

        {top.length > 0 && (
          <ol className="podium" aria-label="Sharpest today">
            {top.map((row, i) => {
              const medal = MEDALS[i];
              const mine = row.name === init.username;
              return (
                <li
                  key={row.name}
                  className={[mine ? 'me' : '', medal ? `medal medal-${medal}` : ''].join(' ').trim()}
                >
                  <span className="place">{i + 1}</span>
                  <span className="name">
                    <span className="name-text">{row.name}</span>
                    {medal && <Trophy medal={medal} />}
                  </span>
                  <span className="off">{formatPct(row.total)}%</span>
                </li>
              );
            })}
            {!inTop && data.rank && init.username && (
              <li className="me">
                <span className="place">{data.rank.toLocaleString()}</span>
                <span className="name">{init.username}</span>
                <span className="off">{formatPct(result.total)}%</span>
              </li>
            )}
          </ol>
        )}
      </section>

      <footer className="actions dock">
        {!loggedIn && <p className="caption">Log in to Reddit to save your rank and streak.</p>}
        <div className="action-row">
          <button className={next ? 'cta' : 'cta create-cta glow-sweep'} onClick={playNext}>
            {nextLabel(next)}
          </button>
          {loggedIn && (
            <button className="paper-btn" disabled={shared || posting} onClick={() => void share()}>
              {/* Every label is laid out and only the current one shown, so the
                  button keeps the size of the longest whatever its state. */}
              <span className="label-stack">
                {SHARE_STATES.map((state) => (
                  <span key={state} className={state === shareState ? undefined : 'label-off'}>
                    {SHARE_LABELS[state]}
                  </span>
                ))}
              </span>
            </button>
          )}
        </div>
        {loggedIn && next && (
          <button className="join create-row" onClick={create}>
            <span>Create your own shapes and let others play it!</span>
            <strong>Create</strong>
          </button>
        )}
        {loggedIn && !joined && (
          <button className="join" disabled={joining} onClick={() => void join()}>
            <span>Get tomorrow&rsquo;s shapes in your feed</span>
            <strong>
              Join <span className="sub-name">r/{context.subredditName}</span>
            </strong>
          </button>
        )}
        <p className="next">
          {init.live && <>New shapes in {countdown} · </>}
          {init.challenge ? (
            <button className="link-btn" onClick={() => void reportChallenge()}>
              Report this challenge
            </button>
          ) : (
            <button className="link-btn" onClick={() => reportProblem(init.number)}>
              Report a problem
            </button>
          )}
        </p>
      </footer>
      {limitShown && <OneGameSheet onClose={() => setLimitShown(false)} />}
      {showFlairs && <BadgeSheet badges={flairs} onChange={setFlairs} onClose={() => setShowFlairs(false)} />}
      {podium && (
        <>
          <PodiumMessage />
          <Confetti />
        </>
      )}
    </main>
  );
};
