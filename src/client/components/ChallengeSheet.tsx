import { useRef, useState } from 'react';
import { context } from '@devvit/web/client';
import { formatPct } from '../../shared/api';
import { getJson } from '../lib/api';
import { journey } from '../lib/journey';

type ChallengeSheetProps = {
  /** The puzzle's name, as in "Halve It #7". */
  title: string;
  total: number;
  /** Logged-in players earn the challenger badge by copying the link. */
  loggedIn: boolean;
  onClose: () => void;
};

/** Link to the post the player is on, for sharing outside the game. */
const postLink = (): string => {
  const id = context.postId?.replace(/^t3_/, '') ?? '';
  return `https://www.reddit.com/r/${context.subredditName}/comments/${id}/`;
};

/** Copies text, falling back to selecting it for browsers that block the clipboard. */
const copy = async (text: string, field: HTMLInputElement | null): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!field) return false;
    field.select();
    return document.execCommand('copy');
  }
};

/** Shows the post link with a copy button, for the player to send to a friend themselves. */
export const ChallengeSheet = ({ title, total, loggedIn, onClose }: ChallengeSheetProps) => {
  const link = postLink();
  const message = `I was off by ${formatPct(total)}% on ${title}. Can you cut closer? ${link}`;
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<'link' | 'message' | null>(null);
  const [failed, setFailed] = useState(false);

  const copyText = async (what: 'link' | 'message') => {
    const ok = await copy(what === 'link' ? link : message, field.current);
    setCopied(ok ? what : null);
    setFailed(!ok);
    if (!ok) return;
    journey.interaction(`challenge_${what}_copied`);
    if (loggedIn) {
      // The badge is a bonus: copying has already worked, so a failure here only gets logged.
      getJson('/api/challenged', {}).catch((error: unknown) => console.error('Could not record the challenger badge', error));
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-labelledby="challenge-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet-head">
          <h2 id="challenge-title">Challenge a friend</h2>
          <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <p className="caption sheet-note">
          Share this link with a friend to challenge them. Can they beat your{' '}
          <strong>{formatPct(total)}%</strong>?
        </p>

        <div className="link-field">
          <input
            ref={field}
            value={link}
            readOnly
            aria-label="Link to today's puzzle"
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className="copy-btn" onClick={() => void copyText('link')}>
            {copied === 'link' ? 'Copied ✓' : 'Copy'}
          </button>
        </div>

        <button type="button" className="cta" onClick={() => void copyText('message')}>
          {copied === 'message' ? 'Copied ✓' : 'Copy link with my score'}
        </button>

        <p className={`sheet-status${failed ? ' bad' : ''}`} aria-live="polite">
          {failed
            ? 'Copying was blocked. Select the link above and copy it yourself.'
            : copied === 'message'
              ? 'Paste it to a friend in chat, Discord or anywhere.'
              : ' '}
        </p>
      </div>
    </div>
  );
};
