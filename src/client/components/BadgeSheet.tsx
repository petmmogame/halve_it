import { useEffect, useRef, useState } from 'react';
import { context } from '@devvit/web/client';
import { BADGES, type Badge, type BadgesResponse } from '../../shared/api';
import { getJson } from '../lib/api';
import { journey } from '../lib/journey';
import bronze from '../assets/badges/bronze.png';
import challenge from '../assets/badges/challenge.png';
import create from '../assets/badges/create.png';
import gold from '../assets/badges/gold.png';
import player from '../assets/badges/it.png';
import perfect from '../assets/badges/perfect.png';
import silver from '../assets/badges/silver.png';
import streak from '../assets/badges/streak.png';

/** Each badge's picture (the subreddit's custom emoji), name, and how to earn it. */
const INFO: Record<Badge, { image: string; name: string; how: string }> = {
  player: { image: player, name: 'Halve It player', how: 'Finish a puzzle' },
  streak: { image: streak, name: 'Day Streak', how: 'Play 2 days in a row' },
  perfect: { image: perfect, name: 'Perfect cutter', how: 'Cut a shape 0.0 off' },
  gold: { image: gold, name: 'Winner', how: 'Finish a day 1st' },
  silver: { image: silver, name: '2nd place', how: 'Finish a day 2nd' },
  bronze: { image: bronze, name: '3rd place', how: 'Finish a day 3rd' },
  challenger: { image: challenge, name: 'New challenger', how: 'Challenge a friend' },
  creator: { image: create, name: 'The creator', how: 'Post your shapes' },
};

type BadgeSheetProps = {
  /** The flairs sent with the result card, so the sheet opens already filled in. */
  badges: BadgesResponse | null;
  onChange: (badges: BadgesResponse) => void;
  onClose: () => void;
};

/** The player's user flairs; tapping an earned one wears it as their flair in the subreddit. */
export const BadgeSheet = ({ badges, onChange, onClose }: BadgeSheetProps) => {
  const [busy, setBusy] = useState<Badge | null>(null);
  const [status, setStatus] = useState<{ text: string; bad: boolean } | null>(null);

  // Opening the sheet marks the flairs as seen, and catches anything earned since the card loaded.
  const hadBadges = useRef(badges !== null);
  useEffect(() => {
    getJson<BadgesResponse>('/api/badges')
      .then(onChange)
      .catch((error: unknown) => {
        if (hadBadges.current) console.error('Could not refresh the flairs', error);
        else setStatus({ text: error instanceof Error ? error.message : 'Could not load your flairs', bad: true });
      });
  }, [onChange]);

  const wear = async (badge: Badge) => {
    setBusy(badge);
    try {
      onChange(await getJson<BadgesResponse>('/api/flair', { badge }));
      journey.interaction(`badge_worn_${badge}`);
      setStatus({ text: `Now your flair in r/${context.subredditName}`, bad: false });
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : 'Could not change your flair', bad: true });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-labelledby="flairs-title" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2 id="flairs-title">User Flairs</h2>
          <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <p className="caption sheet-note">Tap a flair you&rsquo;ve earned to wear it in r/{context.subredditName}.</p>

        <ul className="badge-grid" aria-busy={badges === null}>
          {BADGES.map((badge) => {
            const earned = badges?.earned.find((b) => b.badge === badge);
            const wearing = badges?.wearing === badge;
            return (
              <li key={badge}>
                <button
                  type="button"
                  className={`badge-tile${earned ? '' : ' locked'}${wearing ? ' wearing' : ''}`}
                  disabled={!earned || busy !== null}
                  aria-pressed={wearing}
                  onClick={() => void wear(badge)}
                >
                  <img src={INFO[badge].image} alt="" width={36} height={36} />
                  <span className="badge-text">
                    <strong>{earned ? earned.text : INFO[badge].name}</strong>
                    <small>{wearing ? 'Wearing ✓' : busy === badge ? 'Putting on…' : earned ? 'Tap to wear' : INFO[badge].how}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <p className={`sheet-status${status?.bad ? ' bad' : ''}`} aria-live="polite">
          {status?.text ?? ' '}
        </p>
      </div>
    </div>
  );
};
