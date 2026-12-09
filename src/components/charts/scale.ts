/** Map a value from [d0, d1] onto [r0, r1]; a flat domain maps to the middle. */
export function linear(d0: number, d1: number, r0: number, r1: number): (v: number) => number {
  if (d0 === d1) return () => (r0 + r1) / 2;
  return (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
}

/** Tick values from the first multiple of `step` at or above `from` up to `to`. */
export function ticks(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let v = Math.ceil(from / step) * step; v <= to + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

/** The smallest step from `steps` that keeps the tick count at or below `max`. */
export function pickStep(span: number, steps: readonly number[], max = 5): number {
  return steps.find((s) => span / s <= max) ?? steps[steps.length - 1] ?? 1;
}

/** Round a value range outwards to clean ticks, at most `maxTicks` intervals. */
export function niceDomain(lo: number, hi: number, steps: readonly number[], maxTicks = 4) {
  const step = pickStep(Math.max(hi - lo, steps[0] ?? 1), steps, maxTicks);
  const min = Math.floor(lo / step) * step;
  let max = Math.ceil(hi / step) * step;
  if (max <= min) max = min + step;
  return { min, max, step, values: ticks(min, max, step) };
}

/** Bar thickness: about 60% of its slot so the rest stays air, never over 24px, never under 1px. */
export const barWidthFor = (slot: number) => Math.max(1, Math.min(24, slot * 0.6));

/** Column/bar outline: 4px rounded data end, square at the baseline (dataviz mark spec). */
export function barPath(x: number, width: number, yBase: number, yEnd: number): string {
  const h = Math.abs(yBase - yEnd);
  if (h < 0.5) return '';
  const r = Math.min(4, width / 2, h);
  const up = yEnd < yBase;
  const x1 = x + width;
  const yr = up ? yEnd + r : yEnd - r;
  return `M${x},${yBase}V${yr}Q${x},${yEnd} ${x + r},${yEnd}H${x1 - r}Q${x1},${yEnd} ${x1},${yr}V${yBase}Z`;
}

/** Floating range bar: both ends are data ends, so both round. */
export function rangePath(x: number, width: number, y0: number, y1: number): string {
  const top = Math.min(y0, y1);
  const h = Math.abs(y1 - y0);
  if (h < 0.5) return '';
  const r = Math.min(4, width / 2, h / 2);
  return `M${x},${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${top + h - r}Q${x + width},${top + h} ${x + width - r},${top + h}H${x + r}Q${x},${top + h} ${x},${top + h - r}Z`;
}

/** Evenly spread `count` indexes over 0…n-1, always including both ends. */
export function spreadIndexes(n: number, count: number): number[] {
  if (n <= count) return Array.from({ length: n }, (_, i) => i);
  const out = new Set<number>();
  for (let k = 0; k < count; k++) out.add(Math.round((k * (n - 1)) / (count - 1)));
  return [...out];
}
