import type { MeowmentumDB } from '../db/db';

/** Set once a visitor chooses "Open the app": from then on the site opens straight into it. */
export const LANDING_SEEN_KEY = 'purrsist.landingSeen';

export function landingSeen(): boolean {
  try {
    return localStorage.getItem(LANDING_SEEN_KEY) !== null;
  } catch {
    return true;
  }
}

export function markLandingSeen() {
  try {
    localStorage.setItem(LANDING_SEEN_KEY, String(Date.now()));
  } catch {
    // storage unavailable: the app still opens, the intro may show again next time
  }
}

/** Anything the person has ever recorded here (settings alone don't count). */
export async function hasAnyRecords(db: MeowmentumDB): Promise<boolean> {
  const tables = [db.habits, db.completions, db.checkIns, db.ledger, db.sleep, db.focusSessions, db.journal, db.planTasks, db.planClasses, db.planIdeas];
  for (const table of tables) if ((await table.count()) > 0) return true;
  return false;
}

interface LandingContext {
  /** Path inside the app (base path removed), e.g. "/" or "/stats". */
  path: string;
  demo: boolean;
  /** Opened from an installed app (home screen, browser app or the Windows app). */
  installed: boolean;
}

/**
 * The intro page is for first-time visitors only (SPEC §14, phase 13): someone
 * opening the start page with nothing recorded, outside the demo and outside an
 * installed app, who hasn't chosen "Open the app" before.
 */
export async function shouldShowLanding(db: MeowmentumDB, { path, demo, installed }: LandingContext): Promise<boolean> {
  if (demo || installed || path !== '/' || landingSeen()) return false;
  return !(await hasAnyRecords(db));
}
