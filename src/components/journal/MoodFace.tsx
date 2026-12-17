import type { MoodLevel } from '../../domain/journal';
import { PixelSprite } from '../pixel/PixelSprite';

/** A little cat head; the face pixels change with the mood. */
const BASE = [
  'o........o',
  'oo......oo',
  'ofoooooofo',
  'offffffffo',
  'offffffffo',
  'offffffffo',
  'offffffffo',
  'offffffffo',
  '.oooooooo.',
];

/** [row, column, pixel] changes on top of the base head. */
const FACES: Record<MoodLevel, [number, number, string][]> = {
  // Teary eyes, frown.
  1: [[4, 2, 'e'], [4, 7, 'e'], [5, 2, 't'], [6, 2, 't'], [6, 4, 'm'], [6, 5, 'm'], [7, 3, 'm'], [7, 6, 'm']],
  // Frown.
  2: [[4, 2, 'e'], [4, 7, 'e'], [6, 4, 'm'], [6, 5, 'm'], [7, 3, 'm'], [7, 6, 'm']],
  // Flat mouth.
  3: [[4, 2, 'e'], [4, 7, 'e'], [6, 3, 'm'], [6, 4, 'm'], [6, 5, 'm'], [6, 6, 'm']],
  // Smile.
  4: [[4, 2, 'e'], [4, 7, 'e'], [5, 3, 'm'], [5, 6, 'm'], [6, 4, 'm'], [6, 5, 'm']],
  // Happy closed eyes, smile, blush.
  5: [[3, 2, 'e'], [3, 7, 'e'], [4, 1, 'e'], [4, 3, 'e'], [4, 6, 'e'], [4, 8, 'e'], [5, 1, 'c'], [5, 8, 'c'], [5, 3, 'm'], [5, 6, 'm'], [6, 4, 'm'], [6, 5, 'm']],
};

/**
 * Mood is ordered, so its colors diverge: blue for low days, a neutral gray
 * for okay, coral to pink-red for good days. Checked for colorblind and normal-vision
 * separation on both themes; a face or name always sits beside the color.
 */
export const MOOD_COLORS: Record<MoodLevel, string> = {
  1: '#2f5fd0',
  2: '#7fb0ff',
  3: '#7a7682',
  4: '#f7a07f',
  5: '#e2507a',
};

function faceRows(level: MoodLevel): string[] {
  const rows = BASE.map((r) => r.split(''));
  for (const [y, x, ch] of FACES[level]) {
    const row = rows[y];
    if (row) row[x] = ch;
  }
  return rows.map((r) => r.join(''));
}

const ROWS: Record<MoodLevel, string[]> = { 1: faceRows(1), 2: faceRows(2), 3: faceRows(3), 4: faceRows(4), 5: faceRows(5) };

const palette = (level: MoodLevel) => ({
  o: '#3a2e33',
  e: '#3a2e33',
  m: '#3a2e33',
  f: MOOD_COLORS[level],
  c: '#ff7f9f',
  t: '#4fa3e3',
});
const PALETTES: Record<MoodLevel, Record<string, string>> = { 1: palette(1), 2: palette(2), 3: palette(3), 4: palette(4), 5: palette(5) };

export function MoodFace({ level, scale = 3, title, className }: { level: MoodLevel; scale?: number; title?: string; className?: string }) {
  return <PixelSprite rows={ROWS[level]} palette={PALETTES[level]} scale={scale} title={title} className={className} />;
}
