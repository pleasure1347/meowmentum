import { audioGraph } from './context';
import { getSoundSettings } from './settings';

/** Original 8-bit effects, synthesized on the spot (no audio files). */
export type Sfx =
  | 'check'
  | 'uncheck'
  | 'checkin'
  | 'clover'
  | 'coin'
  | 'allDone'
  | 'focusStart'
  | 'focusDone'
  | 'breakDone'
  | 'milestone';

type Note = [freq: number, start: number, length: number, wave?: OscillatorType, gain?: number];

const C5 = 523.25, E5 = 659.25, G5 = 783.99, A5 = 880, B5 = 987.77, C6 = 1046.5, E6 = 1318.5, G6 = 1568, C7 = 2093;
const E7 = 2637, G7 = 3136;

const SOUNDS: Record<Sfx, Note[]> = {
  check: [
    [C6, 0, 0.06],
    [G6, 0.055, 0.09],
  ],
  uncheck: [
    [G5, 0, 0.05],
    [C5, 0.05, 0.08],
  ],
  checkin: [
    [C5, 0, 0.08],
    [E5, 0.08, 0.08],
    [G5, 0.16, 0.08],
    [C6, 0.24, 0.18],
  ],
  clover: [
    [E6, 0, 0.06, 'triangle'],
    [G6, 0.06, 0.06, 'triangle'],
    [C7, 0.12, 0.08, 'triangle'],
    [G6, 0.22, 0.06, 'triangle', 0.6],
    [C7, 0.28, 0.06, 'triangle', 0.6],
    [E6 * 2, 0.34, 0.3, 'triangle', 0.7],
  ],
  coin: [
    [B5, 0, 0.07],
    [E6, 0.07, 0.22],
  ],
  allDone: [
    [C5, 0, 0.1],
    [E5, 0.1, 0.1],
    [G5, 0.2, 0.1],
    [C6, 0.3, 0.14],
    [A5, 0.46, 0.1],
    [C6, 0.56, 0.32],
  ],
  /** A short rising blip: the clock starts. Kept soft: it plays while you settle in. */
  focusStart: [
    [E5, 0, 0.05, 'triangle', 0.6],
    [A5, 0.05, 0.05, 'triangle', 0.6],
    [E6, 0.1, 0.14, 'triangle', 0.6],
  ],
  /** A pomodoro is done: a bright run, then the fish-coin. Soft, so it doesn't startle. */
  focusDone: [
    [C6, 0, 0.1, 'triangle', 0.5],
    [E6, 0.1, 0.1, 'triangle', 0.5],
    [G6, 0.2, 0.1, 'triangle', 0.5],
    [C7, 0.3, 0.34, 'triangle', 0.35],
    [B5, 0.72, 0.07, 'square', 0.35],
    [E6, 0.79, 0.24, 'square', 0.35],
  ],
  /** The break is over: a soft ding-dong-ding to call you back. */
  breakDone: [
    [G5, 0, 0.16, 'sine', 0.5],
    [C6, 0.18, 0.16, 'sine', 0.5],
    [G5, 0.36, 0.3, 'sine', 0.5],
  ],
  /** A milestone: a little fanfare (ta-da-da-daa, da-daaa) and a sparkle. */
  milestone: [
    [G5, 0, 0.09, 'square', 0.8],
    [C6, 0.09, 0.09, 'square', 0.8],
    [E6, 0.18, 0.09, 'square', 0.8],
    [G6, 0.27, 0.18, 'square', 0.8],
    [E6, 0.47, 0.09, 'square', 0.8],
    [G6, 0.56, 0.42, 'square', 0.8],
    [C7, 0.56, 0.42, 'triangle', 0.5],
    [E7, 1.02, 0.08, 'triangle', 0.4],
    [G7, 1.1, 0.22, 'triangle', 0.4],
  ],
};

export function playSfx(name: Sfx) {
  if (!getSoundSettings().sfx) return;
  const g = audioGraph();
  if (!g) return;
  // Most effects fire from clicks, so resuming here is allowed; a timer's end
  // sound plays because the clock was started with a click earlier.
  if (g.ctx.state !== 'running') void g.ctx.resume();
  const t0 = g.ctx.currentTime + 0.01;
  for (const [freq, start, length, wave = 'square', gain = 1] of SOUNDS[name]) {
    const osc = g.ctx.createOscillator();
    const env = g.ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    const at = t0 + start;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(0.5 * gain, at + 0.005);
    env.gain.setValueAtTime(0.5 * gain, at + length * 0.6);
    env.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(env).connect(g.sfx);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }
}
