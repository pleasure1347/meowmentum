// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { createHabit } from '../db/habitsRepo';
import { REMINDER_SETTINGS_KEY } from '../db/remindersRepo';
import { toDateStr } from '../lib/dates';
import { setPrivateMode } from '../lib/privacy';
import { renderApp, testDb } from '../test/renderApp';

let db: MeowmentumDB | undefined;

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(async () => {
  cleanup();
  localStorage.removeItem('purrsist.remindersShown');
  setPrivateMode(false);
  await db?.delete();
  db = undefined;
});

const today = () => toDateStr(new Date());

/** A db whose daily reminder is already due (00:00), with one unchecked habit. */
async function dueSetup(settings: { enabled: boolean; time: string } = { enabled: true, time: '00:00' }) {
  const seeded = testDb();
  db = seeded;
  await seeded.kv.put({ key: REMINDER_SETTINGS_KEY, value: settings, updatedAt: 1 });
  const water = await createHabit(seeded, { name: 'Water', color: 'blue', startDate: today(), nextDayConfirm: false, pinned: false }, today());
  return { seeded, water };
}

describe('reminders', () => {
  it('reminds once about unchecked habits, and not again on this device today', async () => {
    const { seeded } = await dueSetup();
    renderApp('/stats', seeded, { reminders: true });
    expect(await screen.findByText('还有 1 个习惯今天没打勾')).toBeTruthy();
    const go = screen.getByRole('button', { name: '去打勾' });
    await userEvent.setup().click(go);
    await waitFor(() => expect(screen.getByRole('heading', { name: '今日', level: 1 })).toBeTruthy());

    cleanup();
    renderApp('/', seeded, { reminders: true });
    await screen.findByRole('heading', { name: '今日', level: 1 });
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByText('还有 1 个习惯今天没打勾')).toBeNull();
  });

  it("brings up a habit's own reminder, hiding a private name", async () => {
    const { seeded, water } = await dueSetup({ enabled: true, time: '23:59' });
    await seeded.habits.update(water.id, { reminder: '00:00', private: true });
    renderApp('/', seeded, { reminders: true });
    expect(await screen.findByText('该「••••」了')).toBeTruthy();
  });

  it('stays quiet when switched off in settings', async () => {
    const user = userEvent.setup();
    const { seeded } = await dueSetup({ enabled: false, time: '00:00' });
    renderApp('/settings', seeded, { reminders: true });
    const toggle = await screen.findByRole('switch', { name: '每日提醒' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByText(/今天没打勾/)).toBeNull();

    await user.click(toggle);
    const time = await screen.findByLabelText('提醒时间');
    fireEvent.change(time, { target: { value: '20:15' } });
    await waitFor(async () => expect((await seeded.kv.get(REMINDER_SETTINGS_KEY))?.value).toEqual({ enabled: true, time: '20:15' }));
  });
});
