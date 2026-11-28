import './index.css';

import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  type Grade,
  type InitResponse,
  type CutRequest,
  type CutResponse,
  type ResultsResponse,
  type SubmitRequest,
  SHAPES_PER_DAY,
  errorOf,
  formatPct,
  gradeOf,
} from '../shared/api';
import { type Cut, leftShare } from '../shared/geometry';
import { Board } from './components/Board';
import { Logo } from './components/Logo';
import { Mini } from './components/Mini';
import { Create } from './components/Create';
import { Results } from './components/Results';
import { SoundToggle } from './components/SoundToggle';
import { getJson } from './lib/api';
import { journey } from './lib/journey';
import { applyPalette } from './lib/theme';
import { TICK_GAP_MS, listenForButtonTaps, sound, verdictFor } from './lib/sound';
import { readView } from './lib/viewCache';

const VERDICT: Record<Grade, string> = {
  great: 'Dead centre',
  good: 'Clean cut',
  okay: 'A bit lopsided',
  rough: 'Butchered',
};

const useCountUp = (target: number, ms = 650): number => {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const began = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - began) / ms);
      setValue(target * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return value;
};

/** Whether the cut on screen is safely stored on the server (logged-in players only). */
type SaveState = 'saved' | 'saving' | 'failed';

const Split = ({
  share,
  last,
  save,
  onNext,
  onRetry,
}: {
  share: number;
  last: boolean;
  save: SaveState;
  onNext: () => void;
  onRetry: () => void;
}) => {
  const error = errorOf(share);
  const grade = gradeOf(error);
  const shown = useCountUp(share);
  const settled = Math.abs(shown - share) < 0.05;

  // A ticker roll while the numbers count up, then the verdict's own sound.
  const lastTick = useRef(0);
  useEffect(() => {
    const now = performance.now();
    if (settled || now - lastTick.current < TICK_GAP_MS) return;
    lastTick.current = now;
    sound.tick(shown / Math.max(share, 1));
  }, [shown, share, settled]);
  useEffect(() => {
    if (settled) sound.verdict(verdictFor(error, grade));
  }, [settled, error, grade]);
  return (
    <div className="panel">
      <p className={`split${settled ? ' landed' : ''}`} aria-live="polite">
        <span className="chip chip-a">{formatPct(shown)}</span>
        <span className="chip chip-b">{formatPct(100 - shown)}</span>
      </p>
      <p className={`verdict grade-${grade}${settled ? ' in' : ''}`}>
        {error === 0 ? 'Perfect halves!' : VERDICT[grade]}
        <span className="verdict-off">{error === 0 ? '0.0 off' : `${formatPct(error)} off`}</span>
      </p>
      {save === 'failed' ? (
        <button className="cta" onClick={onRetry}>
          Couldn’t save · Try again
        </button>
      ) : (
        <button className="cta" onClick={onNext} disabled={save === 'saving'}>
          {save === 'saving' ? 'Saving…' : last ? 'See my results' : 'Next shape'}
        </button>
      )}
    </div>
  );
};

type Phase =
  | { name: 'loading' }
  | { name: 'failed'; message: string }
  | { name: 'play' }
  | { name: 'results' }
  | { name: 'create' };

/**
 * Where to open from the post's saved copy of this player's day. A round with
 * all five cuts but no score waits for the server, which scores it.
 */
const openingPhase = (view: InitResponse | null): Phase => {
  if (!view) return { name: 'loading' };
  if (view.result) return view.results ? { name: 'results' } : { name: 'loading' };
  return view.progress.length < SHAPES_PER_DAY ? { name: 'play' } : { name: 'loading' };
};

const Game = () => {
  // The post saved what it just showed, so the game can draw at once instead
  // of waiting for the server; the server's answer follows moments later.
  const [cached] = useState(readView);
  const [init, setInit] = useState<InitResponse | null>(cached);
  const [phase, setPhase] = useState<Phase>(() => openingPhase(cached));
  const [cuts, setCuts] = useState<Cut[]>(cached?.progress ?? []);
  const [revealed, setRevealed] = useState(false);
  const [missed, setMissed] = useState(false);
  const [results, setResults] = useState<ResultsResponse | null>(cached?.result ? cached.results : null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Set when this visit scored the round, so the card can celebrate a top-three place once.
  const [justFinished, setJustFinished] = useState(false);
  const [save, setSave] = useState<SaveState>('saved');
  // Once the player has cut, the server judges each cut as it is saved, so a
  // late answer from /api/init must not reset the board under them.
  const cutSinceOpen = useRef(false);

  useEffect(() => {
    if (cached) applyPalette(cached.date);
    const load = async () => {
      try {
        const data = await getJson<InitResponse>('/api/init');
        applyPalette(data.date);
        setInit(data);
        if (data.result) {
          setResults(data.results);
          setPhase({ name: 'results' });
        } else if (data.progress.length === SHAPES_PER_DAY) {
          // All five were saved but the round was never scored; score it now.
          setCuts(data.progress);
          setPhase({ name: 'results' });
          setResults(await getJson<ResultsResponse>('/api/submit', { cuts: data.progress }));
          setJustFinished(true);
        } else if (!cutSinceOpen.current) {
          // Pick up a round left part-way: cuts already made stand.
          setCuts(data.progress);
          setRevealed(false);
          setPhase({ name: 'play' });
        }
        journey.ready();
      } catch (error) {
        // With the saved copy on screen the player can carry on; each cut is
        // still saved to the server, which reports its own failures.
        if (cached) {
          console.error('Failed to refresh the puzzle', error);
          return;
        }
        setPhase({
          name: 'failed',
          message: error instanceof Error ? error.message : 'Something went wrong',
        });
      }
    };
    void load();
  }, [cached]);

  const shapes = init?.shapes ?? [];

  const submit = async (all: Cut[]) => {
    setSubmitError(null);
    try {
      const body: SubmitRequest = { cuts: all };
      const saved = await getJson<ResultsResponse>('/api/submit', body);
      setResults(saved);
      setJustFinished(true);
      journey.finish(saved.result.total);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not save your cuts');
    }
  };

  /** Stores a cut on the server, which keeps the first cut made on each shape. */
  const saveCut = async (all: Cut[]) => {
    const index = all.length - 1;
    const cut = all[index];
    if (!cut) return;
    setSave('saving');
    try {
      const body: CutRequest = { index, cut };
      const stored = await getJson<CutResponse>('/api/cut', body);
      // If this shape was already cut (say, in another window), that cut stands.
      const kept = all.map((each, i) => (i === index ? stored.cut : each));
      setCuts(kept);
      setSave('saved');
      if (kept.length === SHAPES_PER_DAY) void submit(kept);
    } catch (error) {
      console.error(`Failed to save cut ${index + 1}`, error);
      setSave('failed');
    }
  };

  if (phase.name === 'create') return <Create />;

  if (phase.name === 'loading') {
    return (
      <main className="screen centered">
        <p className="caption">Laying out the shapes…</p>
      </main>
    );
  }
  if (phase.name === 'failed' || !init) {
    return (
      <main className="screen centered">
        <p className="caption">{phase.name === 'failed' ? phase.message : 'Something went wrong'}</p>
        <button className="cta" onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    );
  }

  if (phase.name === 'results') {
    if (results) {
      return (
        <Results
          init={init}
          shapes={shapes}
          data={results}
          celebrate={justFinished}
          onCreate={() => setPhase({ name: 'create' })}
        />
      );
    }
    return (
      <main className="screen centered">
        <p className="caption">{submitError ?? 'Comparing your cuts…'}</p>
        {submitError && (
          <button className="cta" onClick={() => void submit(cuts)}>
            Try again
          </button>
        )}
      </main>
    );
  }

  const index = revealed ? cuts.length - 1 : cuts.length;
  const shape = shapes[index];
  const shares = cuts.map((cut, i) => {
    const s = shapes[i];
    return s ? Math.round(leftShare(s, cut) * 10) / 10 : 50;
  });
  const running = shares.reduce((sum, s) => sum + errorOf(s), 0);
  const currentShare = shares[index];
  if (!shape) return null;

  const onCut = (cut: Cut) => {
    cutSinceOpen.current = true;
    const all = [...cuts, cut];
    setCuts(all);
    setRevealed(true);
    setMissed(false);
    if (all.length === 1) journey.start();
    const cutShape = shapes[all.length - 1];
    if (cutShape) {
      journey.shapeCut(all.length, SHAPES_PER_DAY, gradeOf(errorOf(leftShare(cutShape, cut))));
    }
    // Logged-out players can't save cuts, so their round is scored as a whole at the end.
    if (init.username) void saveCut(all);
    else if (all.length === SHAPES_PER_DAY) void submit(all);
  };

  const next = () => {
    setRevealed(false);
    if (cuts.length === SHAPES_PER_DAY) setPhase({ name: 'results' });
  };

  return (
    <main className="screen play">
      <header className="bar">
        <Logo size="small" />
        <ol className="steps" aria-label={`Shape ${index + 1} of ${SHAPES_PER_DAY}`}>
          {shapes.map((each, i) => {
            const s = shares[i];
            const state = s === undefined ? (i === index ? 'now' : 'todo') : `done grade-${gradeOf(errorOf(s))}`;
            return (
              <li key={i} className={`step ${state}`}>
                <Mini shape={each} />
              </li>
            );
          })}
        </ol>
        <span className="running">
          {cuts.length > 0 ? (
            <>
              <strong>{formatPct(running)}</strong> off
            </>
          ) : (
            init.challenge ? 'Challenge' : `#${init.number}`
          )}
        </span>
      </header>

      {/* Shapes never reach the corners, so the sound button can't cover anything to cut. */}
      <div className="board-wrap">
        <Board
          key={`board-${index}`}
          shape={shape}
          cut={revealed ? cuts[index] : undefined}
          split={revealed}
          hint={index === 0 && !revealed}
          label={`Shape ${index + 1} of ${SHAPES_PER_DAY}`}
          {...(revealed ? {} : { onCut, onMiss: () => setMissed(true) })}
        />
        <SoundToggle />
      </div>

      {revealed && currentShare !== undefined ? (
        <Split
          key={`split-${index}`}
          share={currentShare}
          last={cuts.length === SHAPES_PER_DAY}
          save={save}
          onNext={next}
          onRetry={() => void saveCut(cuts)}
        />
      ) : (
        <div className="panel">
          <p className="prompt">
            {missed ? 'Slice all the way through the shape' : 'Drag one straight cut'}
          </p>
          <p className="caption">
            {index === 0
              ? 'Leave equal area on each side. One try per shape.'
              : `Shape ${index + 1} of ${SHAPES_PER_DAY}`}
            {init.labels[index] && ` · It's ${init.labels[index]}`}
          </p>
        </div>
      )}
    </main>
  );
};

listenForButtonTaps();

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Game />
    </StrictMode>
  );
}
