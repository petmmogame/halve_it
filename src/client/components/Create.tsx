import { useState } from 'react';
import { navigateTo } from '@devvit/web/client';
import { type ChallengeRequest, type ChallengeResponse, MAX_TITLE_LENGTH, cleanTitle } from '../../shared/api';
import {
  type Drawing,
  type DrawingProblem,
  SHAPES_PER_CHALLENGE,
  MAX_LOOPS,
  addLoop,
  drawingFromLoops,
} from '../../shared/drawing';
import type { Pt } from '../../shared/geometry';
import { getJson } from '../lib/api';
import { journey } from '../lib/journey';
import { sound } from '../lib/sound';
import { DrawBoard } from './DrawBoard';
import { Logo } from './Logo';
import { Mini } from './Mini';

/** What to tell the player for each rule a drawing can break. */
const PROBLEMS: Record<DrawingProblem, string> = {
  'too-small': 'Red means too small. Keep drawing to make it bigger.',
  'too-thin': 'Red means too thin to cut fairly. Make it chunkier, or undo it.',
  'piece-too-small': 'Red means too small. Make it bigger, or undo it.',
  'too-narrow': 'It is too long and narrow. Make it wider, or undo.',
  'too-close': 'Two pieces overlap. Undo one.',
  'bad-hole': 'It has a hole that can’t be cut fairly. Undo.',
};

const EMPTY: Drawing = drawingFromLoops([]);

type TitleSheetProps = {
  title: string;
  posting: boolean;
  error: string | null;
  onChange: (title: string) => void;
  onPost: (title: string) => void;
  onClose: () => void;
};

/** Asks for the game's title, which leads the game card and the post title, then posts. */
const TitleSheet = ({ title, posting, error, onChange, onPost, onClose }: TitleSheetProps) => {
  const clean = cleanTitle(title);
  const close = () => {
    if (!posting) onClose();
  };
  return (
    <div className="sheet-backdrop" onClick={close}>
      <form
        className="sheet"
        role="dialog"
        aria-labelledby="title-heading"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (clean) onPost(clean);
        }}
      >
        <header className="sheet-head">
          <h2 id="title-heading">Name Your Game</h2>
          <button type="button" className="sheet-close" aria-label="Close" onClick={close}>
            ×
          </button>
        </header>
        <p className="caption sheet-note">It leads your game card and the post&rsquo;s title.</p>
        <label className="title-field">
          <input
            value={title}
            maxLength={MAX_TITLE_LENGTH}
            placeholder="e.g. Spiky Things"
            aria-label="Game title"
            autoFocus
            disabled={posting}
            onChange={(e) => onChange(e.target.value)}
          />
          <span className="title-count" aria-hidden="true">
            {title.length}/{MAX_TITLE_LENGTH}
          </span>
        </label>
        <button type="submit" className="cta" disabled={!clean || posting}>
          {posting ? 'Posting…' : 'Post game'}
        </button>
        <p className={`sheet-status${error ? ' bad' : ''}`} aria-live="polite">
          {error ?? ' '}
        </p>
      </form>
    </div>
  );
};

/**
 * Drawing a challenge: five shapes, one at a time. Each loop the player drags
 * adds to the shape (overlaps merge, crossings keep the outer outline), and the
 * shape is checked as it grows. Then the five are posted for others to play.
 */
export const Create = () => {
  const [loops, setLoops] = useState<Pt[][][]>(() => Array.from({ length: SHAPES_PER_CHALLENGE }, () => []));
  const [drawings, setDrawings] = useState<Drawing[]>(() => Array(SHAPES_PER_CHALLENGE).fill(EMPTY));
  const [index, setIndex] = useState(0);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  /** The title sheet is open: the last step before posting. */
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState('');
  const mine = loops[index] ?? [];
  const drawing = drawings[index] ?? EMPTY;
  const last = index === SHAPES_PER_CHALLENGE - 1;

  /** Replaces this shape's loops, and works out what they now make. */
  const redraw = (next: Pt[][]) => {
    const made = drawingFromLoops(next);
    setLoops(loops.map((each, i) => (i === index ? next : each)));
    setDrawings(drawings.map((each, i) => (i === index ? made : each)));
    return made;
  };

  const drawn = (loop: Pt[]) => {
    const next = addLoop(mine, loop);
    if (next.length === mine.length) return;
    const made = redraw(next);
    if (made.shape) sound.snip();
  };

  const post = async (gameTitle: string) => {
    setPosting(true);
    setPostError(null);
    try {
      const body: ChallengeRequest = { shapes: loops, title: gameTitle };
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
      setNaming(true);
      return;
    }
    setIndex(index + 1);
  };

  const ready = drawing.shape !== null;
  const caption =
    postError ??
    (mine.length === 0
      ? // The daily limit shows up front, rather than as an error after five drawings.
        index === 0
        ? 'Drag loops on the mat to draw a shape. You can post one game a day.'
        : 'Drag loops on the mat to draw a shape. Each one adds to it.'
      : mine.length >= MAX_LOOPS
        ? 'That’s the most loops one shape can hold. Undo, or move on.'
        : drawing.problem
        ? PROBLEMS[drawing.problem]
        : 'Keep drawing to add to it, or move on.');

  return (
    <main className="screen play create">
      <header className="bar">
        <Logo size="small" />
        <ol className="steps" aria-label={`Shape ${index + 1} of ${SHAPES_PER_CHALLENGE}`}>
          {drawings.map((each, i) => (
            <li key={i} className={`step ${i === index ? 'now' : each.shape ? 'drawn' : 'todo'}`}>
              {each.shape ? <Mini shape={each.shape} /> : <span className="step-number">{i + 1}</span>}
            </li>
          ))}
        </ol>
        <span className="running">Create</span>
      </header>

      <div className="board-wrap">
        <DrawBoard
          outline={drawing.outline}
          badPieces={drawing.badPieces}
          onDrawn={drawn}
          label={`Drawing shape ${index + 1} of ${SHAPES_PER_CHALLENGE}`}
        />
      </div>

      <div className="panel">
        <p className="prompt">{ready ? 'Nice shape!' : `Draw shape ${index + 1} of ${SHAPES_PER_CHALLENGE}`}</p>
        <p className={`caption${(drawing.problem && mine.length > 0) || postError ? ' caption-warn' : ''}`}>{caption}</p>
        <div className="action-row">
          <button className="paper-btn" disabled={mine.length === 0 || posting} onClick={() => redraw(mine.slice(0, -1))}>
            Undo
          </button>
          <button className="cta" disabled={!ready || posting} onClick={next}>
            {last ? 'Post game' : 'Next shape'}
          </button>
        </div>
      </div>
      {naming && (
        <TitleSheet
          title={title}
          posting={posting}
          error={postError}
          onChange={setTitle}
          onPost={(gameTitle) => void post(gameTitle)}
          onClose={() => setNaming(false)}
        />
      )}
    </main>
  );
};
