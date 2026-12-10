import { useMemo } from 'react';
import { habitColorVar, type HabitColor } from '../../domain/habitColors';
import type { Milestone } from '../../domain/milestones';
import { PixelSprite } from '../pixel/PixelSprite';
import { MEDAL, MEDAL_GOLD, MEDAL_LOCKED } from '../pixel/sprites';

/** Ribbon colors: light and shade. */
export interface Ribbon {
  r: string;
  q: string;
}

/** Each track wears its own ribbon: clover green for check-ins, tomato red for focus, a habit's own color. */
export const CHECKIN_RIBBON: Ribbon = { r: '#5fd38d', q: '#2f8f5b' };
export const FOCUS_RIBBON: Ribbon = { r: '#e5533d', q: '#b8392b' };
export const habitRibbon = (color: HabitColor): Ribbon => ({
  r: habitColorVar(color),
  q: `color-mix(in oklab, ${habitColorVar(color)} 62%, black)`,
});

export function ribbonFor(milestone: Pick<Milestone, 'kind' | 'habitId'>, habitColor: (id: string) => HabitColor | undefined): Ribbon {
  if (milestone.kind === 'checkin') return CHECKIN_RIBBON;
  if (milestone.kind === 'focus') return FOCUS_RIBBON;
  const color = milestone.habitId === null ? undefined : habitColor(milestone.habitId);
  return color ? habitRibbon(color) : CHECKIN_RIBBON;
}

/** A milestone medal: gold on its track's ribbon once earned, gray until then. Decorative. */
export function Medal({ ribbon, earned, scale = 3 }: { ribbon: Ribbon; earned: boolean; scale?: number }) {
  const palette = useMemo(() => (earned ? { ...MEDAL_GOLD, r: ribbon.r, q: ribbon.q } : MEDAL_LOCKED), [earned, ribbon.r, ribbon.q]);
  return <PixelSprite rows={MEDAL} palette={palette} scale={scale} />;
}
