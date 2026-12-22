// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AppProviders } from '../../AppProviders';
import { MeowmentumDB } from '../../db/db';
import { createHabit } from '../../db/habitsRepo';
import { toDateStr } from '../../lib/dates';
import { LANDING_SEEN_KEY, shouldShowLanding } from '../../lib/landing';
import { FirstVisitGate } from './FirstVisitGate';

let db: MeowmentumDB;
const fresh = () => (db = new MeowmentumDB(`landing-${crypto.randomUUID()}`));
const start = { path: '/', demo: false, installed: false };

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(async () => {
  cleanup();
  localStorage.clear();
  await db?.delete();
});

describe('shouldShowLanding', () => {
  it('shows the intro only to a first-time visitor on the start page', async () => {
    fresh();
    expect(await shouldShowLanding(db, start)).toBe(true);
    expect(await shouldShowLanding(db, { ...start, path: '/stats' })).toBe(false);
    expect(await shouldShowLanding(db, { ...start, demo: true })).toBe(false);
    expect(await shouldShowLanding(db, { ...start, installed: true })).toBe(false);
  });

  it('never shows it to someone who has records or chose the app before', async () => {
    fresh();
    localStorage.setItem(LANDING_SEEN_KEY, '1');
    expect(await shouldShowLanding(db, start)).toBe(false);

    localStorage.clear();
    const today = toDateStr(new Date());
    await createHabit(db, { name: 'Water', color: 'blue', startDate: today, nextDayConfirm: false, pinned: false }, today);
    expect(await shouldShowLanding(db, start)).toBe(false);
  });
});

describe('FirstVisitGate', () => {
  it('opens the app from the intro, and remembers it', async () => {
    const user = userEvent.setup();
    fresh();
    render(
      <AppProviders db={db}>
        <FirstVisitGate db={db} context={start}>
          <p>the app</p>
        </FirstVisitGate>
      </AppProviders>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: /有小猫陪着，\s*坚持就没那么难/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /先看演示/ }).getAttribute('href')).toBe('/demo');
    // No Discord application yet: the room is announced, not linked.
    expect(screen.getByText('即将推出')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /加到 Discord/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByRole('heading', { level: 1, name: /Habits are easier\s+with a cat for company/ })).toBeTruthy();

    await user.click(screen.getAllByRole('button', { name: /Open the app/ })[0]!);
    expect(await screen.findByText('the app')).toBeTruthy();
    expect(localStorage.getItem(LANDING_SEEN_KEY)).not.toBeNull();
  });
});
