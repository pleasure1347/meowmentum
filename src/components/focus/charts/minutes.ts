import { niceDomain } from '../../charts/scale';

/** Tick steps for focus minutes: quarter hours up to half days. */
export const MINUTE_STEPS = [15, 30, 60, 120, 180, 240, 360, 720] as const;

/** A y-domain from 0 that fits `max` minutes; never flatter than a quarter hour. */
export function minuteDomain(max: number) {
  return niceDomain(0, Math.max(max, 15), MINUTE_STEPS);
}

/**
 * One unit per axis, chosen by the step: whole hours ("2h") once steps are an
 * hour or more, otherwise minutes through `minuteLabel` ("30分" / "30m").
 */
export function minuteTick(value: number, step: number, minuteLabel: (n: number) => string): string {
  if (value === 0) return '0';
  return step >= 60 ? `${value / 60}h` : minuteLabel(value);
}
