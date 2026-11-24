import { useState } from 'react';
import { navigateTo } from '@devvit/web/client';
import type { ChallengeRequest, ChallengeResponse } from '../../shared/api';
import { type DrawingProblem, SHAPES_PER_CHALLENGE, shapeFromDrawing } from '../../shared/drawing';
import type { Pt, Shape } from '../../shared/geometry';
import { getJson } from '../lib/api';
import { journey } from '../lib/journey';
import { sound } from '../lib/sound';
import { DrawBoard } from './DrawBoard';
import { Logo } from './Logo';
import { Mini } from './Mini';

const PROBLEMS: Record<DrawingProblem, string> = {
  'too-small': 'Too small. Draw it bigger.',
  crossing: 'Your line crossed itself. Draw one loop.',
  unfair: 'Too thin to cut fairly. Try a chunkier shape.',
};

/**
 * Drawing a challenge: five shapes, one at a time, each checked as it's drawn,
 * then posted to the subreddit for others to play.
 */
export const Create = () => {
  const [shapes, setShapes] = useState<(Shape | null)[]>(() => Array(SHAPES_PER_CHALLENGE).fill(null));
  const [index, setIndex] = useState(0);
  const [problem, setProblem] = useState<DrawingProblem | null>(null);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const shape = shapes[index] ?? null;
  const last = index === SHAPES_PER_CHALLENGE - 1;

  const place = (next: Shape | null) => setShapes(shapes.map((s, i) => (i === index ? next : s)));

  const drawn = (loop: Pt[]) => {
    const made = shapeFromDrawing(loop);
    if ('problem' in made) {
      setProblem(made.problem);
      place(null);
      return;
    }
    setProblem(null);
    place(made.shape);
    sound.snip();
  };

  const post = async () => {
    setPosting(true);
    setPostError(null);
    try {
      const body: ChallengeRequest = { shapes: shapes.map((s) => s?.rings[0]?.pts ?? []) };
      const { url } = await getJson<ChallengeResponse>('/api/challenge', body);
      journey.interaction('challenge_posted');
      navigateTo(url);
    } catch (error) {
      setPostError(error instanceof Error ? error.message : 'Could not post your challenge');
      setPosting(false);
    }
  };

  const next = () => {
    if (last) {
      void post();
      return;
    }
    setIndex(index + 1);
    setProblem(null);
  };

  return (
    <main className="screen play create">
      <header className="bar">
        <Logo size="small" />
        <ol className="steps" aria-label={`Shape ${index + 1} of ${SHAPES_PER_CHALLENGE}`}>
          {shapes.map((each, i) => (
            <li key={i} className={`step ${i === index ? 'now' : each ? 'drawn' : 'todo'}`}>
              {each ? <Mini shape={each} /> : <span className="step-number">{i + 1}</span>}
            </li>
          ))}
        </ol>
        <span className="running">Create</span>
      </header>

      <div className="board-wrap">
        <DrawBoard shape={shape} onDrawn={drawn} label={`Drawing shape ${index + 1} of ${SHAPES_PER_CHALLENGE}`} />
      </div>

      <div className="panel">
        <p className="prompt">{shape ? 'Nice shape!' : `Draw shape ${index + 1} of ${SHAPES_PER_CHALLENGE}`}</p>
        <p className={`caption${problem || postError ? ' caption-warn' : ''}`}>
          {postError ??
            (problem
              ? PROBLEMS[problem]
              : shape
                ? 'Happy with it? Or draw over it to try again.'
                : 'Drag one loop around the mat, ending where you started.')}
        </p>
        <div className="action-row">
          <button className="paper-btn" disabled={!shape || posting} onClick={() => place(null)}>
            Redraw
          </button>
          <button className="cta" disabled={!shape || posting} onClick={next}>
            {posting ? 'Posting…' : last ? 'Post game' : 'Next shape'}
          </button>
        </div>
      </div>
    </main>
  );
};
