import './index.css';

import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { type InitResponse, formatPct, prettyDate } from '../shared/api';
import { shapesForDate } from '../shared/shapes';
import { Board } from './components/Board';
import { getJson } from './lib/api';

const Splash = () => {
  const [init, setInit] = useState<InitResponse | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        setInit(await getJson<InitResponse>('/api/init'));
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

  const teaser = useMemo(() => (init ? shapesForDate(init.date)[0] : undefined), [init]);
  const played = init?.result ?? null;

  const meta = init
    ? [
        `#${init.number}`,
        prettyDate(init.date),
        init.players > 0 ? `${init.players} played` : null,
        init.streak > 1 ? `${init.streak}-day streak` : null,
      ].filter((part) => part !== null)
    : [];

  return (
    <main className="screen splash">
      <header className="masthead">
        <h1 className="logo" aria-label="Halve It">
          Hal<span className="logo-cut" aria-hidden="true" />ve It
        </h1>
        <p className="tagline">Five shapes. One straight cut each. How close to 50/50 can you get?</p>
      </header>

      {teaser ? (
        <Board shape={teaser} hint={!played} label="Today's first shape" />
      ) : (
        <div className="board board-empty" />
      )}

      <footer className="actions">
        <button className="primary" onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}>
          {played ? `Off by ${formatPct(played.total)}% · see everyone's cuts` : 'Start cutting'}
        </button>
        <p className="next">{meta.join(' · ')}&nbsp;</p>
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
