import { type MouseEvent, useState } from 'react';
import { type ChallengeInfo, type Duelist, formatPct } from '../../shared/api';
import type { Shape } from '../../shared/geometry';
import { reportChallenge } from '../lib/report';
import { DemoBoard } from './DemoBoard';
import { Trophy } from './Trophy';

/** A player's Reddit avatar in a neon ring, or their initial when they have none or it won't load. */
const Avatar = ({ name, url }: { name: string; url: string | null }) => {
  const [failed, setFailed] = useState(false);
  return (
    <span className="creator-avatar" aria-hidden="true">
      {url && !failed ? <img src={url} alt="" onError={() => setFailed(true)} /> : name.charAt(0).toUpperCase()}
    </span>
  );
};

/** Who made the game: shown until someone has finished it. */
const Creator = ({ name, avatar }: { name: string; avatar: string | null }) => (
  <div className="creator">
    <Avatar name={name} url={avatar} />
    <p>
      <span className="creator-label">Created by</span>
      <span className="creator-name">u/{name}</span>
    </p>
  </div>
);

/** Once someone has finished: the player looking at it against the best score, and that score to beat. */
const Versus = ({ viewer, leader }: { viewer: Duelist | null; leader: Duelist & { total: number } }) => {
  // Logged out, the viewer is just "you", with a question mark for a face.
  const you = viewer ?? { name: 'You', avatar: null };
  return (
    <div className="versus">
      <figure className="duelist">
        {viewer ? <Avatar name={you.name} url={you.avatar} /> : <span className="creator-avatar">?</span>}
        <figcaption>{you.name}</figcaption>
      </figure>
      <div className="vs-middle">
        <span className="vs-mark" aria-label="versus">
          VS
        </span>
        <p className="beat">
          <span className="beat-label">Score to beat</span>
          <span className="beat-score">{formatPct(leader.total)}%</span>
        </p>
      </div>
      <figure className="duelist">
        {/* The record holder wears a gold trophy on their ring. */}
        <span className="leader-face">
          <Avatar name={leader.name} url={leader.avatar} />
          <Trophy medal="gold" />
        </span>
        <figcaption>{leader.name}</figcaption>
      </figure>
    </div>
  );
};

type ChallengeSplashProps = {
  challenge: ChallengeInfo;
  shape: Shape;
  startLabel: string;
  onStart: (e: MouseEvent) => void;
};

/**
 * A player's game in the feed, led by its title. Until someone finishes it,
 * it shows who made it; after that it's a challenge: you against the best score.
 */
export const ChallengeSplash = ({ challenge, shape, startLabel, onStart }: ChallengeSplashProps) => {
  const { creator, title, avatar, leader, viewer } = challenge;
  return (
    <main className="screen challenge-splash">
      <section className="card challenge-card">
        <div className="challenge-info">
          <div className="challenge-heading">
            <span className="play-pill">{leader ? 'Challenge' : 'Player game'}</span>
            <h1 className="game-title">{title ?? `${creator}'s game`}</h1>
          </div>
          {leader ? <Versus viewer={viewer} leader={leader} /> : <Creator name={creator} avatar={avatar} />}
        </div>
        <DemoBoard shape={shape} label={`u/${creator}'s first shape being cut into two halves`} />
      </section>

      <footer className="actions">
        <button className="cta glow-sweep" onClick={onStart}>
          {startLabel}
          <svg viewBox="0 0 24 24" aria-hidden="true" className="cta-icon">
            <path d="M5 12h13M13 6l6 6-6 6" />
          </svg>
        </button>
        <button className="link-btn" onClick={() => void reportChallenge()}>
          Report this challenge
        </button>
      </footer>
    </main>
  );
};
