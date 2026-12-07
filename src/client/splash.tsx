import './index.css';

import { type MouseEvent, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { type InitResponse, SHAPES_PER_DAY, prettyDate, puzzleNumber } from '../shared/api';
import { ChallengeSplash } from './components/ChallengeSplash';
import { DemoBoard } from './components/DemoBoard';
import { Logo } from './components/Logo';
import { Results } from './components/Results';
import { getJson } from './lib/api';
import { readPostPreview } from './lib/postPreview';
import { reportProblem } from './lib/report';
import { listenForButtonTaps } from './lib/sound';
import { readView, saveView } from './lib/viewCache';

const Splash = () => {
  // Start from what this post last showed on this device, so a reload draws
  // the right screen at once rather than flashing the start screen.
  const [init, setInit] = useState<InitResponse | null>(() => readView());
  // First time on this device: the post itself carries its date and first
  // shape, enough to draw the start screen without waiting for the server.
  const [preview] = useState(readPostPreview);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await getJson<InitResponse>('/api/init');
        setInit(data);
        saveView(data);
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

  const date = init?.date ?? preview?.date;

  const open = (e: MouseEvent) => requestExpandedMode(e.nativeEvent, 'game');
  const create = (e: MouseEvent) => requestExpandedMode(e.nativeEvent, 'create');

  // Once played, the post shows the result card itself, buttons and all.
  if (init?.result && init.results) {
    // The key changes when a fresh load changes what the card tracks itself
    // (posted, joined), so a card drawn from the cache never stays stale.
    const { result, joined } = init.results;
    return (
      <Results
        key={`${result.total}-${result.shared}-${joined}`}
        init={init}
        shapes={init.shapes}
        data={init.results}
        onCreate={create}
      />
    );
  }

  // Older posts carry no preview, so only the background shows until the server answers.
  const first = init?.shapes[0] ?? preview?.shape;
  if (!date || !first) return <main className="screen" aria-busy="true" />;
  const number = puzzleNumber(date);
  // Set on a challenge a player made, from the post itself before the server answers.
  const creator = init?.challenge?.creator ?? preview?.creator ?? null;
  // A round left part-way resumes where it stopped.
  const cutSoFar = init?.progress.length ?? 0;
  // A player's game someone has already finished is a challenge to accept.
  const startLabel =
    cutSoFar === 0
      ? init?.challenge?.leader
        ? 'Accept challenge'
        : 'Start cutting'
      : cutSoFar < SHAPES_PER_DAY
        ? `Continue · shape ${cutSoFar + 1} of ${SHAPES_PER_DAY}`
        : 'See my results';

  if (creator) {
    return (
      <ChallengeSplash
        // Before the server answers, the post's own data draws the creator's card.
        challenge={
          init?.challenge ?? {
            creator,
            title: preview?.title ?? null,
            avatar: preview?.avatar ?? null,
            leader: null,
            viewer: null,
          }
        }
        shape={first}
        startLabel={startLabel}
        onStart={open}
      />
    );
  }

  return (
    <main className="screen splash">
      <header className="masthead">
        <Logo />
        <p className="tagline">
          Can you cut this <mark>perfectly in half?</mark>
        </p>
      </header>

      <DemoBoard shape={first} label="A shape being cut into two equal halves" />

      <footer className="actions">
        <ul className="chips" aria-label="Today">
          <li className="chip-meta">
            #{number} · {prettyDate(date)}
          </li>
          {init && init.players > 0 && (
            <li className="chip-meta">
              {init.players.toLocaleString()} played today
            </li>
          )}
          {init && init.streak > 1 && <li className="chip-meta">🔥 {init.streak}-day streak</li>}
        </ul>
        <button className="cta glow-sweep" onClick={open}>
          {startLabel}
          <svg viewBox="0 0 24 24" aria-hidden="true" className="cta-icon">
            <path d="M5 12h13M13 6l6 6-6 6" />
          </svg>
        </button>
        <button className="link-btn" onClick={() => reportProblem(number)}>
          Report a problem
        </button>
      </footer>
    </main>
  );
};

listenForButtonTaps();

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
