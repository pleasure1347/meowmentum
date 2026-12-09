/**
 * The original lofi loop, as data: which notes play in a bar. Pure so it can
 * be tested; `lofi.ts` turns events into sound. Times are in beats (4 per bar).
 */
export type LofiVoice = 'keys' | 'bass' | 'kick' | 'snare' | 'hat';

export interface LofiEvent {
  voice: LofiVoice;
  /** Beat within the bar, 0 ≤ beat < 4. */
  beat: number;
  /** Length in beats. */
  length: number;
  /** MIDI notes (keys: a chord, bass: one note, drums: none). */
  notes: number[];
  /** 0–1 loudness. */
  velocity: number;
}

/** Jazzy seventh-chord loops (MIDI notes). */
export const PROGRESSIONS: number[][][] = [
  // Fmaj7 – Em7 – Dm7 – Cmaj7
  [
    [53, 57, 60, 64],
    [52, 55, 59, 62],
    [50, 53, 57, 60],
    [48, 52, 55, 59],
  ],
  // Am9 – Dm9 – G13 – Cmaj9
  [
    [57, 60, 64, 67, 71],
    [50, 53, 57, 60, 64],
    [55, 59, 64, 65, 69],
    [48, 52, 55, 59, 62],
  ],
  // Ebmaj7 – Dm7 – Cm7 – Bb6
  [
    [51, 55, 58, 62],
    [50, 53, 57, 60],
    [48, 51, 55, 58],
    [46, 50, 53, 55],
  ],
];

export const LOFI_BPM = 74;
/** Offbeat eighths land late, for the lazy swing. */
export const SWING = 0.16;

export function lofiBar(bar: number, progression: number[][], random: () => number): LofiEvent[] {
  const chord = progression[bar % progression.length] ?? progression[0] ?? [];
  const root = Math.min(...chord);
  const events: LofiEvent[] = [];
  // Keys: the chord on beat 1, sometimes pushed again before beat 3.
  events.push({ voice: 'keys', beat: 0, length: 2.6, notes: chord, velocity: 0.55 + random() * 0.15 });
  if (random() < 0.55) events.push({ voice: 'keys', beat: 2.5 + SWING, length: 1.3, notes: chord.slice(1), velocity: 0.35 });
  // Bass: root on 1, root or fifth on 3.
  events.push({ voice: 'bass', beat: 0, length: 1.5, notes: [root - 12], velocity: 0.8 });
  events.push({ voice: 'bass', beat: 2, length: 1.2, notes: [random() < 0.5 ? root - 12 : root - 5], velocity: 0.65 });
  // Drums: kick on 1 and 3 (plus a ghost before 3), snare on 2 and 4, swung hats.
  events.push({ voice: 'kick', beat: 0, length: 0.5, notes: [], velocity: 1 });
  if (random() < 0.5) events.push({ voice: 'kick', beat: 1.5 + SWING, length: 0.5, notes: [], velocity: 0.55 });
  events.push({ voice: 'kick', beat: 2, length: 0.5, notes: [], velocity: 0.9 });
  events.push({ voice: 'snare', beat: 1, length: 0.5, notes: [], velocity: 0.7 });
  events.push({ voice: 'snare', beat: 3, length: 0.5, notes: [], velocity: 0.75 });
  for (let i = 0; i < 8; i++) {
    const offbeat = i % 2 === 1;
    if (offbeat && random() < 0.2) continue;
    events.push({ voice: 'hat', beat: i / 2 + (offbeat ? SWING : 0), length: 0.1, notes: [], velocity: offbeat ? 0.35 : 0.55 });
  }
  return events;
}

export const midiToHz = (note: number) => 440 * 2 ** ((note - 69) / 12);
