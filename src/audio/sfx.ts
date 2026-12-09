import { audioGraph } from './context';
import { getSoundSettings } from './settings';

/** Original 8-bit effects, synthesized on the spot (no audio files). */
export type Sfx = 'check' | 'uncheck' | 'checkin' | 'clover' | 'coin' | 'allDone';

type Note = [freq: number, start: number, length: number, wave?: OscillatorType, gain?: number];

const C5 = 523.25, E5 = 659.25, G5 = 783.99, A5 = 880, B5 = 987.77, C6 = 1046.5, E6 = 1318.5, G6 = 1568, C7 = 2093;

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
};

export function playSfx(name: Sfx) {
  if (!getSoundSettings().sfx) return;
  const g = audioGraph();
  if (!g) return;
  // Effects only fire from clicks, so resuming here is allowed.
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
