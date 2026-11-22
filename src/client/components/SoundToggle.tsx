import { useState } from 'react';
import { isMuted, setMuted } from '../lib/sound';

/** Turns the game's sounds on or off; remembered on this device. */
export const SoundToggle = () => {
  const [muted, setMutedState] = useState(isMuted);
  const toggle = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };
  return (
    <button
      className="sound-toggle"
      onClick={toggle}
      aria-pressed={!muted}
      aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path className="sound-speaker" d="M4 9h4l5-4v14l-5-4H4z" />
        {muted ? <path d="M16 9l5 6M21 9l-5 6" /> : <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />}
      </svg>
    </button>
  );
};
