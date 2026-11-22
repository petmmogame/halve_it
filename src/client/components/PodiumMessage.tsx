import { useEffect, useState } from 'react';

/** When the message starts fading, and when it's gone (ms after it appears). */
const FADE_AT_MS = 2400;
const GONE_AT_MS = 3000;

/**
 * "Congratulations!" over the result card for a top-three finish. Timed here,
 * not in CSS, so it still shows and goes when reduced motion skips animations.
 */
export const PodiumMessage = () => {
  const [stage, setStage] = useState<'shown' | 'fading' | 'gone'>('shown');
  useEffect(() => {
    const fade = setTimeout(() => setStage('fading'), FADE_AT_MS);
    const gone = setTimeout(() => setStage('gone'), GONE_AT_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, []);
  if (stage === 'gone') return null;
  return (
    <div className={`podium-message${stage === 'fading' ? ' fading' : ''}`} role="status">
      <strong>Congratulations!</strong>
      <span>You are on the podium!</span>
    </div>
  );
};
