import './index.css';

import { type MouseEvent, StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { type InitResponse, type ResultsResponse, prettyDate } from '../shared/api';
import { shapesForDate } from '../shared/shapes';
import { DemoBoard } from './components/DemoBoard';
import { Logo } from './components/Logo';
import { Results } from './components/Results';
import { getJson } from './lib/api';
import { reportProblem } from './lib/report';
import { applyPalette } from './lib/theme';

const Splash = () => {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [results, setResults] = useState<ResultsResponse | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await getJson<InitResponse>('/api/init');
        applyPalette(data.date);
        // Once played, the post shows the result card itself, buttons and all.
        if (data.result) setResults(await getJson<ResultsResponse>('/api/results'));
        setInit(data);
      } catch (error) {
        console.error('Failed to load puzzle', error);
      }
    };
    void load();
    // Coming back from the expanded game: pick up the fresh result.
    const refresh = () => void load();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  const shapes = useMemo(() => (init ? shapesForDate(init.date) : []), [init]);
  const open = (e: MouseEvent) => requestExpandedMode(e.nativeEvent, 'game');

  if (init?.result && results) {
    return <Results init={init} shapes={shapes} data={results} />;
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
