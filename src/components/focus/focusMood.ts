import type { FocusTimer } from '../../domain/focus';
import type { CatMood } from '../pixel/CatCompanion';

/** The cat's pose while the pomodoro clock has something to say (SPEC §7); null when it doesn't. */
export function focusCatMood(timer: FocusTimer, celebrating: boolean): CatMood | null {
  if (celebrating) return 'fish';
  const run = timer.run;
  if (!run) return null;
  if (run.phase !== 'focus') return 'break';
  return run.pausedAt === null ? 'focus' : null;
}
