import type { Grade } from '../../shared/api';

/**
 * Every sound is synthesised with the Web Audio API: nothing to download, and
 * no audio files to license. Each cue takes a context and an output, so the
 * same code plays live and renders offline for checking.
 */

type Output = { ctx: BaseAudioContext; out: AudioNode; at: number };

/** A short burst of filtered noise: the body of clicks and snips. */
const noise = ({ ctx, out, at }: Output, ms: number, freq: number, q: number, peak: number): void => {
  const length = Math.ceil((ctx.sampleRate * ms) / 1000);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = peak;
  source.connect(filter).connect(gain).connect(out);
  source.start(at);
};

/** A plucked tone that fades out, optionally gliding to another pitch. */
const tone = (
  { ctx, out, at }: Output,
  type: OscillatorType,
  from: number,
  to: number,
  ms: number,
  peak: number
): void => {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + ms / 1000);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + ms / 1000);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + ms / 1000 + 0.02);
};

const later = (o: Output, ms: number): Output => ({ ...o, at: o.at + ms / 1000 });

/** Buttons: a light, dry tap. */
export const tapCue = (o: Output): void => {
  noise(o, 18, 3200, 1.2, 0.7);
  tone(o, 'sine', 1400, 900, 40, 0.14);
};

/** Touching the board: a woodier knock, like a blade set on paper. */
export const pressCue = (o: Output): void => {
  noise(o, 30, 1500, 2, 1.1);
  tone(o, 'triangle', 420, 300, 70, 0.22);
};

/** The cut: two quick blade scrapes and a bright metallic ring. */
export const snipCue = (o: Output): void => {
  noise(o, 45, 6500, 1.5, 0.6);
  noise(later(o, 55), 70, 5200, 1.2, 0.7);
  tone(later(o, 55), 'sine', 2900, 2700, 260, 0.08);
  tone(later(o, 55), 'sine', 4350, 4200, 180, 0.04);
};

/** One click of a number ticking over; the pitch climbs as the count goes on. */
export const tickCue = (o: Output, progress: number): void => {
  noise(o, 8, 4200 + progress * 1800, 4, 0.55);
  tone(o, 'square', 1800 + progress * 600, 1800 + progress * 600, 18, 0.04);
};

/** The verdict sounds, from fanfare to sad trombone. */
export type Verdict = 'perfect' | Grade;

const NOTE = (semitones: number): number => 523.25 * 2 ** (semitones / 12);

export const verdictCue = (o: Output, verdict: Verdict): void => {
  switch (verdict) {
    case 'perfect':
      [0, 4, 7, 12, 16].forEach((n, i) => tone(later(o, i * 70), 'triangle', NOTE(n), NOTE(n), 420, 0.22));
      [24, 28, 31].forEach((n, i) => tone(later(o, 380 + i * 50), 'sine', NOTE(n), NOTE(n), 300, 0.08));
      break;
    case 'great':
      [0, 4, 7, 12].forEach((n, i) => tone(later(o, i * 65), 'triangle', NOTE(n), NOTE(n), 360, 0.24));
      break;
    case 'good':
      tone(o, 'triangle', NOTE(0), NOTE(0), 260, 0.3);
      tone(later(o, 90), 'triangle', NOTE(7), NOTE(7), 380, 0.3);
      break;
    case 'okay':
      tone(o, 'triangle', NOTE(-3), NOTE(-3), 220, 0.3);
      tone(later(o, 110), 'triangle', NOTE(-5), NOTE(-5), 320, 0.28);
      break;
    case 'rough':
      // A sad trombone: three falling notes, the last one sagging.
      [0, -1, -2].forEach((n, i) => tone(later(o, i * 210), 'sawtooth', NOTE(n - 12), NOTE(n - 12), 220, 0.2));
      tone(later(o, 630), 'sawtooth', NOTE(-15), NOTE(-17), 620, 0.22);
      break;
  }
};

/** How long the crowd cheers for a top-three finish. */
const CHEER_MS = 3000;

/** The murmur of a crowd: noise shaped like voices, swelling in and fading away. */
const crowdRoar = ({ ctx, out, at }: Output): void => {
  const length = Math.ceil((ctx.sampleRate * CHEER_MS) / 1000);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const voices = ctx.createBiquadFilter();
  voices.type = 'bandpass';
  voices.frequency.value = 1000;
  voices.Q.value = 0.9;
  const gain = ctx.createGain();
  const end = at + CHEER_MS / 1000;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.22, at + 0.25);
  gain.gain.setValueAtTime(0.22, at + 1.8);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  source.connect(voices).connect(gain).connect(out);
  source.start(at);
};

/**
 * A crowd clapping and cheering for a top-three finish: dozens of claps,
 * thickest at the start, over a swelling roar with a few whoops on top.
 */
export const cheerCue = (o: Output): void => {
  crowdRoar(o);
  for (let i = 0; i < 105; i++) {
    // Claps bunch up early and thin out as the applause dies down.
    const when = (Math.random() ** 1.6 * CHEER_MS * 0.9) / 1000;
    const fade = 1 - when / (CHEER_MS / 1000);
    noise({ ...o, at: o.at + when }, 14, 900 + Math.random() * 1500, 1.4, (0.5 + Math.random() * 0.6) * fade);
  }
  [0.15, 0.45, 0.8, 1.4].forEach((when, i) => {
    const pitch = 820 + i * 140;
    tone({ ...o, at: o.at + when }, 'sine', pitch, pitch * 1.6, 320, 0.05);
  });
};

/** Which verdict sound a cut earns. */
export const verdictFor = (error: number, grade: Grade): Verdict => (error === 0 ? 'perfect' : grade);

/** At most one tick this often, however fast the numbers roll. */
export const TICK_GAP_MS = 45;

/** Dragging creaks once each time the line grows this much (board units), like a spring winding. */
export const CREAK_STEP = 7;

/**
 * Whether a drag that has reached `reached` steps creaks at this length, and
 * the steps reached after it. Only lengthening creaks: easing off is silent.
 */
export const nextCreak = (reached: number, length: number): { creak: boolean; reached: number } => {
  const step = Math.floor(length / CREAK_STEP);
  return { creak: step > reached, reached: step };
};

/** One quiet creak of a spring under tension: higher and brighter as it tightens (0 to 1). */
export const creakCue = (o: Output, tension: number): void => {
  noise(o, 14, 600 + tension * 2400, 9, 0.5);
  tone(o, 'sine', 240 + tension * 380, 220 + tension * 360, 28, 0.03);
};

/* ---------------------------------------------------------------- */
/* Playing live                                                      */
/* ---------------------------------------------------------------- */

const MUTE_KEY = 'halve-it:muted';

const readMuted = (): boolean => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
};

let muted = readMuted();
let live: { ctx: AudioContext; out: GainNode } | null = null;

/** The audio context, made on first use (browsers only allow sound after a tap). */
const output = (): { ctx: AudioContext; out: GainNode } | null => {
  if (muted || typeof AudioContext === 'undefined') return null;
  if (!live) {
    const ctx = new AudioContext();
    const out = ctx.createGain();
    out.gain.value = 0.7;
    out.connect(ctx.destination);
    live = { ctx, out };
  }
  if (live.ctx.state === 'suspended') void live.ctx.resume();
  return live;
};

const play = (cue: (o: Output) => void): void => {
  const sound = output();
  if (sound) cue({ ctx: sound.ctx, out: sound.out, at: sound.ctx.currentTime });
};

export const isMuted = (): boolean => muted;

export const setMuted = (value: boolean): void => {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Not remembered on this device; the setting still holds until the page closes.
  }
};

export const sound = {
  tap: () => play(tapCue),
  press: () => play(pressCue),
  snip: () => play(snipCue),
  tick: (progress: number) => play((o) => tickCue(o, progress)),
  verdict: (verdict: Verdict) => play((o) => verdictCue(o, verdict)),
  cheer: () => play(cheerCue),
};

/**
 * The spring winding while a cut is dragged: call the result with the line's
 * length as it changes, and it creaks as the line grows.
 */
export const startStretch = (): ((length: number) => void) => {
  let reached = 0;
  return (length) => {
    const next = nextCreak(reached, length);
    reached = next.reached;
    if (next.creak) play((o) => creakCue(o, Math.min(length, 140) / 140));
  };
};

/** Plays the tap sound for every button pressed on the page. */
export const listenForButtonTaps = (): void => {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const button = e.target instanceof Element ? e.target.closest('button') : null;
      if (button && !button.disabled) sound.tap();
    },
    { capture: true }
  );
};
