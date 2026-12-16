import 'fake-indexeddb/auto';
import { isJournalWritten } from '../domain/journal';
import { en } from '../i18n/en';
import { zh } from '../i18n/zh';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { translator } from '../i18n';
import { addDays } from '../lib/dates';
import { MeowmentumDB } from './db';
import { CHECK_IN_DAYS, DEMO_DAYS, seedDemo, seededRandom } from './demoSeed';
import { missedGap } from '../domain/checkin';
import { loadWallet } from './economyRepo';
import { loadOutfit } from './shopRepo';

const TODAY = '2026-12-10';
let db: MeowmentumDB;

beforeEach(async () => {
  db = new MeowmentumDB(`demo-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

describe('seedDemo', () => {
  it('fills two months of generic history, half done today', async () => {
    await seedDemo(db, TODAY, translator('zh'));

    const habits = await db.habits.toArray();
    expect(habits.map((h) => h.name).sort()).toEqual(['喝水 8 杯', '早睡', '深度工作', '运动 30 分钟', '阅读 20 分钟'].sort());
    expect(habits.find((h) => h.name === '喝水 8 杯')?.pinnedAt).not.toBeNull();

    const checkIns = await db.checkIns.toArray();
    // An unbroken run of check-ins (no backfill offer), and today's is left to try.
    expect(checkIns).toHaveLength(CHECK_IN_DAYS);
    expect(missedGap(new Set(checkIns.map((c) => c.date)), TODAY)).toEqual([]);
    expect(checkIns.some((c) => c.date === addDays(TODAY, -1))).toBe(true);
    expect(checkIns.some((c) => c.date === TODAY)).toBe(false);

    const today = (await db.completions.where('date').equals(TODAY).toArray()).filter((c) => c.deletedAt === null);
    expect(today.length).toBeGreaterThanOrEqual(1);
    expect(await db.sleep.count()).toBeGreaterThan(DEMO_DAYS * 0.7);
    expect(await db.focusSessions.count()).toBeGreaterThan(DEMO_DAYS);

    // Something was bought, and the wallet never went negative.
    const wallet = await loadWallet(db);
    expect(wallet.fish).toBeGreaterThanOrEqual(0);
    expect(await loadOutfit(db)).toMatchObject({ cat: 'cat-calico', wear: { neck: 'acc-scarf', head: 'acc-bow' }, names: { 'cat-calico': '团子' } });
  });

  it('uses English names in English, and is the same every time', async () => {
    await seedDemo(db, TODAY, translator('en'), seededRandom(1));
    const first = (await db.completions.toArray()).map((c) => c.id).sort();
    expect((await db.habits.toArray()).some((h) => h.name === 'Drink 8 glasses of water')).toBe(true);

    const again = new MeowmentumDB(`demo-${crypto.randomUUID()}`);
    await seedDemo(again, TODAY, translator('en'), seededRandom(1));
    const second = (await again.completions.toArray()).map((c) => c.id.replace(/^[^:]+/, ''));
    expect(second.sort()).toEqual(first.map((id) => id.replace(/^[^:]+/, '')).sort());
    await again.delete();
  });
});

describe('demo journal lines', () => {
  it('are long enough to count as written, in both languages', () => {
    for (const dict of [zh, en] as Record<string, unknown>[]) {
      const lines = Object.entries(dict).filter(([k]) => k.startsWith('demo.journal.'));
      expect(lines.length).toBe(6);
      for (const [, line] of lines) expect(isJournalWritten(String(line))).toBe(true);
    }
  });
});
