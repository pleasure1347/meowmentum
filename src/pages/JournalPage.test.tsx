// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { loadWallet, walletTables } from '../db/economyRepo';
import { saveJournal } from '../db/journalRepo';
import { addDays, toDateStr } from '../lib/dates';
import { resetPrivateModeForTests, setPrivateMode } from '../lib/privacy';
import { renderApp } from '../test/renderApp';

let db: MeowmentumDB | undefined;
const LONG = '今天去公园散步，看到很多小猫在晒太阳很开心';

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(async () => {
  cleanup();
  setPrivateMode(false);
  localStorage.clear();
  resetPrivateModeForTests();
  await db?.delete();
  db = undefined;
});

const fish = async (app: { db: MeowmentumDB }) => (await app.db.transaction('r', walletTables(app.db), () => loadWallet(app.db))).fish;

describe('Mood and journal', () => {
  it('logs today’s mood in one tap on Today (+2)', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;
    const card = await screen.findByRole('region', { name: '今天心情怎么样？' });
    await user.click(within(card).getByRole('button', { name: '不错' }));
    expect(await screen.findByText('心情记下了 · +2 小鱼干')).toBeTruthy();
    expect(await fish(app)).toBe(2);
    expect(within(await screen.findByRole('region', { name: '今天的心情' })).getByRole('button', { name: '不错' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('pays +3 once today’s journal reaches 20 characters', async () => {
    const user = userEvent.setup();
    const app = renderApp('/journal');
    db = app.db;
    const text = await screen.findByLabelText('日记');
    fireEvent.change(text, { target: { value: '有点累' } });
    expect(screen.getByText(/再写 17 字就算写完/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByText('记好了')).toBeTruthy();
    expect(await fish(app)).toBe(0);

    fireEvent.change(text, { target: { value: LONG } });
    expect(screen.getByText('21 字 · 写完了')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByText('日记写完了 · +3 小鱼干')).toBeTruthy();
    expect(await fish(app)).toBe(3);
  });

  it('fills in an earlier day for free from the calendar', async () => {
    const user = userEvent.setup();
    const app = renderApp('/journal');
    db = app.db;
    const today = toDateStr(new Date());
    await screen.findByLabelText('日记');
    await user.click(screen.getByRole('button', { name: '前一天' }));
    expect(screen.getByText('补记 · 不给小鱼干')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '超棒' }));
    fireEvent.change(screen.getByLabelText('日记'), { target: { value: LONG } });
    await user.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(async () => expect((await app.db.journal.get(addDays(today, -1)))?.mood).toBe(5));
    expect(await fish(app)).toBe(0);
  });

  it('keeps unsaved writing when switching days', async () => {
    const user = userEvent.setup();
    const app = renderApp('/journal');
    db = app.db;
    const today = toDateStr(new Date());
    fireEvent.change(await screen.findByLabelText('日记'), { target: { value: LONG } });
    await user.click(screen.getByRole('button', { name: '前一天' }));
    await waitFor(async () => expect((await app.db.journal.get(today))?.text).toBe(LONG));
    expect(await fish(app)).toBe(3);
  });

  it('hides journal text in private mode until asked', async () => {
    const user = userEvent.setup();
    const today = toDateStr(new Date());
    const app = renderApp('/journal');
    db = app.db;
    await saveJournal(app.db, { date: today, mood: 3, text: LONG }, today);
    setPrivateMode(true);
    await screen.findByRole('button', { name: '私密模式开着，点一下显示日记' });
    expect(screen.queryByText(LONG)).toBeNull();
    await user.click(screen.getByRole('button', { name: '私密模式开着，点一下显示日记' }));
    expect((screen.getByLabelText<HTMLTextAreaElement>('日记')).value).toBe(LONG);
  });

  it('deletes a day and takes its fish back', async () => {
    const user = userEvent.setup();
    const today = toDateStr(new Date());
    const app = renderApp('/journal');
    db = app.db;
    await saveJournal(app.db, { date: today, mood: 3, text: LONG }, today);
    await user.click(await screen.findByRole('button', { name: '删除' }));
    const dialog = await screen.findByRole('dialog', { name: '删除这天的心情和日记？' });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));
    await waitFor(async () => expect((await app.db.journal.get(today))?.deletedAt).not.toBeNull());
    expect(await fish(app)).toBe(0);
  });

  it('saves feelings with the day', async () => {
    const user = userEvent.setup();
    const app = renderApp('/journal');
    db = app.db;
    const today = toDateStr(new Date());
    const feelings = await screen.findByRole('group', { name: '感觉' });
    await user.click(within(feelings).getByRole('button', { name: '焦虑' }));
    await user.click(within(feelings).getByRole('button', { name: '累' }));
    await user.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(async () => expect((await app.db.journal.get(today))?.tags).toEqual(['tired', 'anxious']));
    expect(await fish(app)).toBe(0);
  });

  it('shows mood charts on the Stats page', async () => {
    const today = toDateStr(new Date());
    const app = renderApp('/stats');
    db = app.db;
    for (let i = 0; i < 4; i++) {
      await saveJournal(app.db, { date: addDays(today, -i), mood: i % 2 ? 2 : 4, text: '', tags: ['tired'] }, today);
    }
    const section = await screen.findByRole('region', { name: '心情' });
    expect((await within(section).findAllByText('3.0')).length).toBeGreaterThan(0);
    expect(within(section).getByRole('figure', { name: '心情变化' })).toBeTruthy();
    expect(within(section).getByRole('figure', { name: '常见的感觉' })).toBeTruthy();
    expect(within(section).getAllByText('累').length).toBeGreaterThan(0);
  });
});
