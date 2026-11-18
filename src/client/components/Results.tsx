import { useEffect, useState } from 'react';
import { context, navigateTo, showToast } from '@devvit/web/client';
import {
  type InitResponse,
  type ResultsResponse,
  errorOf,
  formatPct,
  gradeOf,
  prettyDate,
  scoreComment,
  untilNextPuzzle,
} from '../../shared/api';
import type { Shape } from '../../shared/geometry';
import { getJson } from '../lib/api';
import { journey } from '../lib/journey';
import { ChallengeSheet } from './ChallengeSheet';
import { CommentSheet } from './CommentSheet';
import { Mini } from './Mini';
import { type Medal, Trophy } from './Trophy';

type ResultsProps = {
  init: InitResponse;
  shapes: Shape[];
  data: ResultsResponse;
};

/** Medals for the top three places, in order. */
const MEDALS: readonly Medal[] = ['gold', 'silver', 'bronze'];

/** How many leaderboard rows fit on the card without scrolling. */
const TOP_ROWS = 3;

export const Results = ({ init, shapes, data }: ResultsProps) => {
  const { result } = data;
  const [shared, setShared] = useState(result.shared);
  const [posting, setPosting] = useState(false);
  const [countdown, setCountdown] = useState(() => untilNextPuzzle());
  const [challenging, setChallenging] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [joined, setJoined] = useState(data.joined);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCountdown(untilNextPuzzle()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const share = async () => {
    setPosting(true);
    setShareError(null);
    try {
      await getJson<{ status: string }>('/api/share', {});
      setShared(true);
      setConfirming(false);
      journey.interaction('result_shared');
      showToast('Your score is in the results thread');
    } catch (error) {
      setShareError(error instanceof Error ? error.message : 'Could not post your comment');
    } finally {
      setPosting(false);
    }
  };

  const reportProblem = () => {
    journey.interaction('report_opened');
    const subject = encodeURIComponent(`Halve It #${init.number}: problem report`);
    navigateTo(`https://www.reddit.com/message/compose/?to=/r/${context.subredditName}&subject=${subject}`);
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

  const verdict =
    data.sharperThan === null
      ? 'You set the bar. Everyone today is chasing you.'
      : data.sharperThan >= 50
        ? `Sharper than ${data.sharperThan}% of players`
        : `${100 - data.sharperThan}% of players cut closer. Tomorrow’s yours.`;

  const top = data.top.slice(0, TOP_ROWS);
  const inTop = top.some((row) => row.name === init.username);
  const loggedIn = init.username !== null;

  return (
    <main className="screen results">
      <section className="card result-card">
        <p className="eyebrow">
          Halve It #{init.number} · {prettyDate(init.date)}
          {init.live ? '' : ' · past puzzle'}
        </p>
        <h1 className="total">
          <span className="total-label">Off by</span> {formatPct(result.total)}
          <span className="total-unit">%</span>
        </h1>
        <p className="verdict-line">{verdict}</p>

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
            <dd>
              {data.rank ? (
                <>
                  {data.rank.toLocaleString()}
                  <small className="of">of {data.players.toLocaleString()}</small>
                </>
              ) : (
                '–'
              )}
            </dd>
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
          <button className="cta" onClick={() => setChallenging(true)}>
            Challenge a friend
          </button>
          {loggedIn && (
            <button className="paper-btn" disabled={shared} onClick={() => setConfirming(true)}>
              {shared ? 'Score posted ✓' : 'Post score as comment'}
            </button>
          )}
        </div>
        {loggedIn && !joined && (
          <button className="join" disabled={joining} onClick={() => void join()}>
            <span>Get tomorrow&rsquo;s shapes in your feed</span>
            <strong>Join r/{context.subredditName}</strong>
          </button>
        )}
        <p className="next">
          {init.live && <>New shapes in {countdown} · </>}
          <button className="link-btn" onClick={reportProblem}>
            Report a problem
          </button>
        </p>
      </footer>
      {challenging && (
        <ChallengeSheet number={init.number} total={result.total} onClose={() => setChallenging(false)} />
      )}
      {confirming && init.username && (
        <CommentSheet
          username={init.username}
          text={scoreComment(init.number, result)}
          posting={posting}
          error={shareError}
          onPost={() => void share()}
          onClose={() => setConfirming(false)}
        />
      )}
    </main>
  );
};
