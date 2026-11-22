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

/** The verdict sounds, from fanfare to a quick shrug. */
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
      // A playful wobble, tipping up a step and settling back: "nearly!".
      [0, 2, 0].forEach((n, i) => tone(later(o, i * 75), 'triangle', NOTE(n), NOTE(n), i === 2 ? 260 : 120, 0.26));
      break;
    case 'rough':
      // Two short, flat falling notes: a shrug, over quickly so it doesn't sting.
      tone(o, 'triangle', NOTE(-3), NOTE(-3), 220, 0.3);
      tone(later(o, 110), 'triangle', NOTE(-5), NOTE(-5), 320, 0.28);
      break;
  }
};

/**
 * A small firework pop: a sharp crack, a short airy echo dying away, and a
 * few faint crackles as the sparks spread. No musical tone, so it never
 * sounds like a drum or a key press. Each pop sits slightly differently.
 */
export const popCue = (o: Output, index: number): void => {
  noise(o, 28, 1700 + index * 250, 0.5, 0.5);
  noise(o, 320, 650 + index * 80, 0.6, 0.35);
  for (let i = 0; i < 6; i++) {
    noise(later(o, 70 + Math.random() * 300), 6, 4000 + Math.random() * 3000, 2, 0.12 + Math.random() * 0.12);
  }
};

/** How loud the podium chime is, chosen to sit with the confetti pops. */
const CELESTA_LEVEL = 0.8;

/** A soft echo: a few repeats, each quieter and darker, so notes bloom and linger. */
const echo = ({ ctx, out }: Output): AudioNode => {
  const input = ctx.createGain();
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.11;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.42;
  const darken = ctx.createBiquadFilter();
  darken.type = 'lowpass';
  darken.frequency.value = 5200;
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  input.connect(out);
  input.connect(delay);
  delay.connect(darken).connect(feedback).connect(delay);
  darken.connect(wet).connect(out);
  return input;
};

/** A music-box bell: a few overtones that fade faster the higher they are. */
const celestaBell = ({ ctx, out, at }: Output, freq: number, peak: number): void => {
  for (const [ratio, level] of [
    [1, 1],
    [4, 0.28],
    [10, 0.06],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.frequency.value = freq * ratio;
    const gain = ctx.createGain();
    const fade = 1.6 / Math.sqrt(ratio);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak * level, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + fade);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + fade + 0.05);
  }
};

/** A held note that swells in, wavers gently, and fades: one voice of the closing chord. */
const heldNote = ({ ctx, out, at }: Output, freq: number, peak: number): void => {
  const osc = ctx.createOscillator();
  osc.frequency.value = freq;
  const waver = ctx.createOscillator();
  waver.frequency.value = 5.5;
  const depth = ctx.createGain();
  depth.gain.value = freq * 0.006;
  waver.connect(depth).connect(osc.frequency);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.15);
  osc.connect(gain).connect(out);
  osc.start(at);
  waver.start(at);
  osc.stop(at + 2.25);
  waver.stop(at + 2.25);
};

/**
 * The podium chime: music-box bells play a rising major arpeggio, which blooms
 * into a soft held chord, all through a gentle echo.
 */
export const sparkleCue = (o: Output): void => {
  const voiced = { ...o, out: echo(o) };
  [0, 4, 7, 12, 16].forEach((n, i) => celestaBell(later(voiced, i * 90), NOTE(n + 12), 0.13 * CELESTA_LEVEL));
  [12, 16, 19, 24].forEach((n) => heldNote(later(voiced, 430), NOTE(n), 0.035 * CELESTA_LEVEL));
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
  sparkle: () => play(sparkleCue),
  pop: (index: number) => play((o) => popCue(o, index)),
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
