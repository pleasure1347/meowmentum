import { reachedMilestones, type Milestone } from '../domain/milestones';
import type { MeowmentumDB } from './db';

/** Milestone ids already celebrated, or reached before there were celebrations. Goes into backups with the rest of kv. */
export const MILESTONES_SEEN_KEY = 'milestonesSeen';

/** Every table milestones are derived from. */
export const milestoneTables = (db: MeowmentumDB) => [db.habits, db.completions, db.checkIns, db.focusSessions];

/** Every milestone reached so far, oldest first. Call inside a transaction that includes `milestoneTables`. */
export async function loadMilestones(db: MeowmentumDB): Promise<Milestone[]> {
  const [habits, completions, checkIns, focusSessions] = await Promise.all([
    db.habits.toArray(),
    db.completions.toArray(),
    db.checkIns.toArray(),
    db.focusSessions.toArray(),
  ]);
  return reachedMilestones({ habits, completions, checkIns, focusSessions });
}

const isIdList = (value: unknown): value is string[] => Array.isArray(value) && value.every((v) => typeof v === 'string');

/**
 * Mark reached milestones as celebrated and return the ones that were not yet:
 * those are the ones to celebrate. One transaction, so when two tabs notice
 * the same milestone only one of them gets it. The first call on a database
 * without the marker (a fresh install, the update that brings milestones, a
 * restored older backup) quietly marks everything reached so far and returns
 * nothing: old achievements don't throw a party.
 */
export async function claimNewMilestones(db: MeowmentumDB, reachedIds: readonly string[], now = Date.now()): Promise<string[]> {
  return db.transaction('rw', db.kv, async () => {
    const stored = (await db.kv.get(MILESTONES_SEEN_KEY))?.value;
    if (!isIdList(stored)) {
      await db.kv.put({ key: MILESTONES_SEEN_KEY, value: [...new Set(reachedIds)], updatedAt: now });
      return [];
    }
    const seen = new Set(stored);
    const fresh = [...new Set(reachedIds)].filter((id) => !seen.has(id));
    if (fresh.length > 0) await db.kv.put({ key: MILESTONES_SEEN_KEY, value: [...stored, ...fresh], updatedAt: now });
    return fresh;
  });
}
