import { useId } from 'react';

export type Medal = 'gold' | 'silver' | 'bronze';

/** Light, mid and dark tones for each metal. */
const METAL: Record<Medal, [string, string, string]> = {
  gold: ['#fff1a8', '#f4c542', '#b9851a'],
  silver: ['#ffffff', '#cfd6e0', '#8a96a6'],
  bronze: ['#ffd2a8', '#d98c4f', '#8f4f24'],
};

/** A small trophy in gold, silver or bronze, with a glint that sweeps across now and then. */
export const Trophy = ({ medal }: { medal: Medal }) => {
  const id = useId().replace(/:/g, '');
  const [light, mid, dark] = METAL[medal];
  const cup = 'M6 3h12v4.5a6 6 0 0 1-12 0z';
  return (
    <svg className={`trophy trophy-${medal}`} viewBox="0 0 24 24" aria-label={`${medal} trophy`} role="img">
      <defs>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="0.5" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <clipPath id={`${id}-body`}>
          <path d={cup} />
          <rect x="10.8" y="13" width="2.4" height="4" />
          <rect x="7.5" y="16.5" width="9" height="4" rx="1.2" />
        </clipPath>
      </defs>
      {/* Handles */}
      <path
        d="M6.5 5H4a2.6 2.6 0 0 0 3 4.4M17.5 5H20a2.6 2.6 0 0 1-3 4.4"
        fill="none"
        stroke={`url(#${id}-metal)`}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <g fill={`url(#${id}-metal)`}>
        <path d={cup} />
        <rect x="10.8" y="13" width="2.4" height="4" />
        <rect x="7.5" y="16.5" width="9" height="4" rx="1.2" />
      </g>
      {/* The glint: a pale band that slides across the cup, then rests. */}
      <g clipPath={`url(#${id}-body)`}>
        <polygon points="-6,0 -2,0 -10,24 -14,24" fill="#fff" opacity="0.75">
          <animateTransform
            attributeName="transform"
            type="translate"
            values="0 0;0 0;40 0;40 0"
            keyTimes="0;0.6;0.8;1"
            dur="3.2s"
            begin={medal === 'gold' ? '0s' : medal === 'silver' ? '0.25s' : '0.5s'}
            repeatCount="indefinite"
          />
        </polygon>
      </g>
    </svg>
  );
};
