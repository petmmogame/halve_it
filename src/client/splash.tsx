import './index.css';

import { type MouseEvent, StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import {
  type InitResponse,
  errorOf,
  formatPct,
  gradeOf,
  prettyDate,
  untilNextPuzzle,
} from '../shared/api';
import { shapesForDate } from '../shared/shapes';
import { Board } from './components/Board';
import { DemoBoard } from './components/DemoBoard';
import { Logo } from './components/Logo';
import { Mini } from './components/Mini';
import { getJson } from './lib/api';
import { reportProblem } from './lib/report';
import { applyPalette } from './lib/theme';

const Splash = () => {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [picked, setPicked] = useState(0);
  const [countdown, setCountdown] = useState(() => untilNextPuzzle());

  useEffect(() => {
    const load = async () => {
      try {
        const data = await getJson<InitResponse>('/api/init');
        applyPalette(data.date);
        setInit(data);
      } catch (error) {
        console.error('Failed to load puzzle', error);
      }
    };
    void load();
    // Coming back from the expanded game: pick up the fresh result.
    const refresh = () => {
      void load();
      setCountdown(untilNextPuzzle());
    };
    window.addEventListener('focus', refresh);
    const timer = setInterval(() => setCountdown(untilNextPuzzle()), 30_000);
    return () => {
      window.removeEventListener('focus', refresh);
      clearInterval(timer);
    };
  }, []);

  const shapes = useMemo(() => (init ? shapesForDate(init.date) : []), [init]);
  const played = init?.result ?? null;
  const open = (e: MouseEvent) => requestExpandedMode(e.nativeEvent, 'game');

  if (played && init) {
    const shape = shapes[picked];
    return (
      <main className="screen splash done">
        <header className="done-head">
          <Logo size="small" />
          <p className="done-score">
            <span>#{init.number}</span>
            <strong>{formatPct(played.total)}%</strong> off
          </p>
        </header>

        <div className="recap" role="tablist" aria-label="Your cuts">
          {played.shares.map((s, i) => {
            const each = shapes[i];
            const grade = gradeOf(errorOf(s));
            return (
              <button
                key={i}
                role="tab"
                className={`recap-item grade-${grade}`}
                aria-selected={i === picked}
                aria-label={`Shape ${i + 1}, off by ${formatPct(errorOf(s))}`}
                onClick={() => setPicked(i)}
              >
                {each && <Mini shape={each} cut={played.cuts[i]} />}
                <span className="recap-off">{formatPct(errorOf(s))}</span>
              </button>
            );
          })}
        </div>

        {shape && (
          <Board
            shape={shape}
            key={picked}
            cut={played.cuts[picked]}
            split
            label={`Your cut on shape ${picked + 1}`}
          />
        )}

        <footer className="actions">
          <button className="cta" onClick={open}>
            See today&rsquo;s results
          </button>
          <p className="next">
            {init.live ? (
              <>
                Next shapes in <strong>{countdown}</strong>
              </>
            ) : (
              prettyDate(init.date)
            )}
            {' · '}
            <button className="link-btn" onClick={() => reportProblem(init.number)}>
              Report a problem
            </button>
          </p>
        </footer>
      </main>
    );
  }

  const first = shapes[0];

  return (
    <main className="screen splash">
      <header className="masthead">
        <Logo />
        <p className="tagline">
          Can you cut this <mark>perfectly in half?</mark>
        </p>
      </header>

      {first ? <DemoBoard shape={first} label="A shape being cut into two equal halves" /> : <div className="board" />}

      <footer className="actions">
        <ul className="chips" aria-label="Today">
          {init && (
            <li className="chip-meta">
              #{init.number} · {prettyDate(init.date)}
            </li>
          )}
          {init && init.players > 0 && (
            <li className="chip-meta">{init.players.toLocaleString()} played today</li>
          )}
          {init && init.streak > 1 && <li className="chip-meta">🔥 {init.streak}-day streak</li>}
        </ul>
        <button className="cta" onClick={open}>
          Start cutting
          <svg viewBox="0 0 24 24" aria-hidden="true" className="cta-icon">
            <path d="M5 12h13M13 6l6 6-6 6" />
          </svg>
        </button>
        <button className="link-btn" onClick={() => reportProblem(init?.number)}>
          Report a problem
        </button>
      </footer>
    </main>
  );
};

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
