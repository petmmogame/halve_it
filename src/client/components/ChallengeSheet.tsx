import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  type ChallengeRequest,
  type ChallengeResponse,
  type LookupResponse,
  isUsername,
} from '../../shared/api';
import { getJson } from '../lib/api';
import { journey } from '../lib/journey';

type Lookup =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'found'; name: string }
  | { state: 'missing'; message: string };

const clean = (text: string): string => text.trim().replace(/^\/?u\//i, '');

export const ChallengeSheet = ({ onClose }: { onClose: () => void }) => {
  const [text, setText] = useState('');
  const [lookup, setLookup] = useState<Lookup>({ state: 'idle' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<ChallengeResponse[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  // Check the name shortly after the player stops typing.
  useEffect(() => {
    const name = clean(text);
    if (!isUsername(name)) return;
    let stale = false;
    const timer = setTimeout(() => {
      setLookup({ state: 'checking' });
      getJson<LookupResponse>(`/api/user-lookup?name=${encodeURIComponent(name)}`)
        .then((found) => {
          if (!stale) setLookup({ state: 'found', name: found.name });
        })
        .catch((err: unknown) => {
          if (!stale) {
            setLookup({
              state: 'missing',
              message: err instanceof Error ? err.message : 'No Reddit user by that name',
            });
          }
        });
    }, 450);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text]);

  const name = clean(text);
  const valid = isUsername(name);
  const found = valid && lookup.state === 'found' ? lookup.name : null;
  const remaining = sent.at(-1)?.remaining;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!found || sending) return;
    setSending(true);
    setError(null);
    try {
      const body: ChallengeRequest = { to: found };
      const done = await getJson<ChallengeResponse>('/api/challenge', body);
      setSent((list) => [...list, done]);
      setText('');
      setLookup({ state: 'idle' });
      journey.interaction('challenge_sent');
      input.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the challenge');
    } finally {
      setSending(false);
    }
  };

  let status: string | null = null;
  if (error) status = error;
  else if (text && !valid) status = 'Usernames are 3–20 letters, numbers, _ or -';
  else if (valid && lookup.state === 'checking') status = 'Looking them up…';
  else if (valid && lookup.state === 'missing') status = lookup.message;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        role="dialog"
        aria-labelledby="challenge-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => void send(e)}
      >
        <header className="sheet-head">
          <h2 id="challenge-title">Challenge a Redditor</h2>
          <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <p className="caption sheet-note">
          They get a Reddit message with your score and a link to today&rsquo;s puzzle.
        </p>

        <label className="user-field">
          <span aria-hidden="true">u/</span>
          <input
            ref={input}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            placeholder="username"
            aria-label="Reddit username"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={23}
          />
          {found && <span className="user-ok" aria-label="User found">✓</span>}
        </label>

        <p className={`sheet-status${error || lookup.state === 'missing' ? ' bad' : ''}`} aria-live="polite">
          {status ?? (found ? `Found u/${found}` : ' ')}
        </p>

        <button className="cta" type="submit" disabled={!found || sending}>
          {sending ? 'Sending…' : found ? `Send to u/${found}` : 'Send challenge'}
        </button>

        {sent.length > 0 && (
          <p className="sheet-sent">
            Sent to {sent.map((s) => `u/${s.to}`).join(', ')}
            {remaining !== undefined && ` · ${remaining} left today`}
          </p>
        )}
      </form>
    </div>
  );
};
