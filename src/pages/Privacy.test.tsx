// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { createHabit } from '../db/habitsRepo';
import { toDateStr } from '../lib/dates';
import { isMasked, setPrivateMode } from '../lib/privacy';
import { renderApp, testDb } from '../test/renderApp';

let db: MeowmentumDB | undefined;

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(async () => {
  cleanup();
  setPrivateMode(false);
  await db?.delete();
  db = undefined;
});

const today = () => toDateStr(new Date());
const habit = (target: MeowmentumDB, name: string, extra: { private?: boolean } = {}) =>
  createHabit(target, { name, color: 'blue', startDate: today(), nextDayConfirm: false, pinned: false, ...extra }, today());

/** The habit list rows that show a name as ••••. */
const maskedNames = () => document.querySelectorAll('[data-private]');

describe('private mode', () => {
  it('hides a name when the device switch is on, or the habit is private', () => {
    expect(isMasked({ private: false }, false)).toBe(false);
    expect(isMasked({ private: true }, false)).toBe(true);
    expect(isMasked({ private: false }, true)).toBe(true);
  });

  it('the device switch hides every name, and screen readers still hear them', async () => {
    const user = userEvent.setup();
    const seeded = testDb();
    db = seeded;
    await habit(seeded, 'Water');
    await habit(seeded, 'Reading');
    const app = renderApp('/settings', seeded);

    await user.click(await screen.findByRole('switch', { name: '私密模式' }));
    expect(localStorage.getItem('purrsist.private')).toBe('on');
    await act(() => app.router.navigate('/'));
    await screen.findByRole('link', { name: /Water/ });
    expect(maskedNames()).toHaveLength(2);
    for (const el of maskedNames()) {
      expect(within(el as HTMLElement).getByText('••••').getAttribute('aria-hidden')).toBe('true');
    }
    // The real name is still in the page (visually hidden), so the link keeps its name.
    expect(screen.getByRole('link', { name: /Reading/ })).toBeTruthy();

    await act(() => app.router.navigate('/settings'));
    await user.click(await screen.findByRole('switch', { name: '私密模式' }));
    await act(() => app.router.navigate('/'));
    await screen.findByRole('link', { name: /Water/ });
    expect(maskedNames()).toHaveLength(0);
  });

  it('a private habit stays hidden on its own, including in toasts', async () => {
    const user = userEvent.setup();
    const seeded = testDb();
    db = seeded;
    const secret = await habit(seeded, 'Secret', { private: true });
    await habit(seeded, 'Water');
    const app = renderApp('/', seeded);

    await screen.findByRole('link', { name: /Water/ });
    expect(maskedNames()).toHaveLength(1);

    await act(() => app.router.navigate(`/habit/${secret.id}`));
    expect(await screen.findByText('私密')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '归档' }));
    await waitFor(() => expect(screen.getByText(/已归档「••••」/)).toBeTruthy());
  });

  it('is switched per habit in its form', async () => {
    const user = userEvent.setup();
    const seeded = testDb();
    db = seeded;
    const water = await habit(seeded, 'Water');
    renderApp(`/habit/${water.id}`, seeded);

    await user.click(await screen.findByRole('button', { name: '编辑' }));
    await user.click(screen.getByRole('switch', { name: '私密' }));
    await user.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(async () => expect((await seeded.habits.get(water.id))?.private).toBe(true));
  });
});
