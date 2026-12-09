/** Hours with at most one decimal: 450 → "7.5", 480 → "8". */
export function formatHours(minutes: number): string {
  const hours = Math.round(minutes / 6) / 10;
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}
