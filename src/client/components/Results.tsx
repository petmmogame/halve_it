import { useEffect, useState } from 'react';
import { showToast } from '@devvit/web/client';
import {
  type InitResponse,
  type ResultsResponse,
  errorOf,
  formatPct,
  gradeOf,
} from '../../shared/api';
import type { Shape } from '../../shared/geometry';
import { getJson } from '../lib/api';
import { journey } from '../lib/journey';
import { Board } from './Board';

type ResultsProps = {
  init: InitResponse;
  shapes: Shape[];
  data: ResultsResponse;
};

const untilNextPuzzle = (): string => {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5);
  const minutes = Math.max(1, Math.round((next - now.getTime()) / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

export const Results = ({ init, shapes, data }: ResultsProps) => {
  const { result } = data;
  const [tab, setTab] = useState<'cuts' | 'ranks'>('cuts');
  const [picked, setPicked] = useState(0);
  const [shared, setShared] = useState(result.shared);
  const [posting, setPosting] = useState(false);
  const [countdown, setCountdown] = useState(untilNextPuzzle);

  useEffect(() => {
    const timer = setInterval(() => setCountdown(untilNextPuzzle()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const share = async () => {
    setPosting(true);
    try {
      await getJson<{ status: string }>('/api/share', {});
      setShared(true);
      journey.interaction('result_shared');
      showToast('Your result is in the comments');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not post your comment');
    } finally {
      setPosting(false);
    }
  };

  const shape = shapes[picked];
  const others = data.crowd[picked] ?? [];
  const inTop = data.top.some((row) => row.name === init.username);

  const facts = [
    data.rank ? `Rank ${data.rank} of ${data.players}` : null,
    data.average !== null && data.players > 1 ? `Average ${formatPct(data.average)}%` : null,
    data.streak > 1 ? `${data.streak}-day streak` : null,
  ].filter((fact) => fact !== null);

  return (
    <main className="screen results">
      <header className="summary">
        <p className="eyebrow">
          Halve It #{init.number}
          {init.live ? '' : ' · past puzzle'}
        </p>
        <h1 className="total">
          <span className="total-label">Off by</span> {formatPct(result.total)}
          <span className="total-unit">%</span>
        </h1>
        {facts.length > 0 && <p className="facts">{facts.join(' · ')}</p>}
      </header>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'cuts'} onClick={() => setTab('cuts')}>
          Everyone&rsquo;s cuts
        </button>
        <button role="tab" aria-selected={tab === 'ranks'} onClick={() => {
            setTab('ranks');
            journey.interaction('leaderboard_opened');
          }}>
          Sharpest today
        </button>
      </div>

      {tab === 'cuts' && shape && (
        <section className="review">
          <Board
            shape={shape}
            cut={result.cuts[picked]}
            crowd={others}
            label={`Shape ${picked + 1} with everyone's cuts`}
          />
          <p className="caption">
            {others.length > 0
              ? `Your cut in red, over ${others.length} other ${others.length === 1 ? 'player' : 'players'}`
              : 'You got here early. Other cuts will show up as people play.'}
          </p>
          <div className="picker">
            {result.shares.map((s, i) => (
              <button
                key={i}
                className={`pick grade-${gradeOf(errorOf(s))}`}
                aria-pressed={i === picked}
                aria-label={`Shape ${i + 1}, off by ${formatPct(errorOf(s))}`}
                onClick={() => setPicked(i)}
              >
                {formatPct(errorOf(s))}
              </button>
            ))}
          </div>
        </section>
      )}

      {tab === 'ranks' && (
        <section className="ranks">
          <ol>
            {data.top.map((row, i) => (
              <li key={row.name} className={row.name === init.username ? 'me' : undefined}>
                <span className="place">{i + 1}</span>
                <span className="name">{row.name}</span>
                <span className="off">{formatPct(row.total)}%</span>
              </li>
            ))}
            {!inTop && data.rank && init.username && (
              <li className="me apart">
                <span className="place">{data.rank}</span>
                <span className="name">{init.username}</span>
                <span className="off">{formatPct(result.total)}%</span>
              </li>
            )}
          </ol>
          {data.top.length === 0 && <p className="caption">No saved results yet.</p>}
        </section>
      )}

      <footer className="actions">
        {init.username ? (
          <button className="primary" disabled={shared || posting} onClick={() => void share()}>
            {shared ? 'Posted to the comments' : posting ? 'Posting…' : 'Post my result as a comment'}
          </button>
        ) : (
          <p className="caption">Log in to Reddit to save your rank and streak.</p>
        )}
        {init.live && <p className="next">New shapes in {countdown}</p>}
      </footer>
    </main>
  );
};
