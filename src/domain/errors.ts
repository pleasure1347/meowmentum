export type DomainErrorCode =
  | 'name-empty'
  | 'name-too-long'
  | 'start-invalid'
  | 'start-after-records'
  | 'habit-not-found'
  | 'day-not-markable'
  | 'no-card'
  | 'max-cards'
  | 'not-enough-fish'
  | 'not-enough-clovers'
  | 'already-owned'
  | 'unknown-item'
  | 'already-checked-in'
  | 'nothing-to-fill'
  | 'sleep-night'
  | 'sleep-time'
  | 'sleep-zero'
  | 'sleep-too-long'
  | 'sleep-quality'
  | 'sleep-note-too-long'
  | 'sleep-goal'
  | 'focus-settings'
  | 'focus-goal'
  | 'reminder-time'
  | 'journal-date'
  | 'journal-mood'
  | 'journal-too-long'
  | 'journal-tag'
  | 'plan-title-empty'
  | 'plan-title-too-long'
  | 'plan-time'
  | 'plan-length'
  | 'plan-past-midnight'
  | 'plan-weekdays'
  | 'plan-full'
  | 'plan-date'
  | 'plan-not-found'
  | 'plan-done'
  | 'plan-step-too-long'
  | 'plan-ideas-full';

/** A rule violation the UI can explain to the user (translated by code). */
export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly detail: Record<string, string | number>;

  constructor(code: DomainErrorCode, detail: Record<string, string | number> = {}) {
    super(code);
    this.name = 'DomainError';
    this.code = code;
    this.detail = detail;
  }
}
