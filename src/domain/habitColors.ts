/**
 * Habit identity colors. The ORDER is the color-vision-deficiency safety
 * mechanism, not decoration: this sequence passed the dataviz validator for
 * adjacent pairs in both light (#ffffff) and dark (#15111f) mode.
 * New habits take the first unused slot in this order — never a generated hue.
 * Actual hex values per theme live in `index.css` as `--habit-<name>`.
 */
export const HABIT_COLORS = ['violet', 'orange', 'aqua', 'yellow', 'magenta', 'green', 'blue', 'red'] as const;

export type HabitColor = (typeof HABIT_COLORS)[number];

export function isHabitColor(value: unknown): value is HabitColor {
  return typeof value === 'string' && (HABIT_COLORS as readonly string[]).includes(value);
}

/** First color in palette order not used yet; when all are taken, the least-used one. */
export function nextHabitColor(used: readonly HabitColor[]): HabitColor {
  const counts = new Map<HabitColor, number>(HABIT_COLORS.map((c) => [c, 0]));
  for (const c of used) counts.set(c, (counts.get(c) ?? 0) + 1);
  let best: HabitColor = HABIT_COLORS[0];
  for (const c of HABIT_COLORS) {
    if ((counts.get(c) ?? 0) < (counts.get(best) ?? 0)) best = c;
  }
  return best;
}

/** CSS custom property holding the fill for this habit color in the active theme. */
export const habitColorVar = (color: HabitColor) => `var(--habit-${color})`;

/** Ink for icons/text drawn ON a filled habit color. */
export const habitOnColorVar = (color: HabitColor) => `var(--on-habit-${color})`;
