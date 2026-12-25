// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { createHabit, type HabitInput } from '../db/habitsRepo';
import { syncOnce } from '../db/sync';
import { toDateStr } from '../lib/dates';
import type { SyncBackend } from '../sync/backend';
import { memoryServer, TEST_SETUP_CODE } from '../test/fakeCloud';
import { renderApp, testDb } from '../test/renderApp';

const today = toDateStr(new Date());
const habit = (name: string): HabitInput => ({ name, color: 'aqua', startDate: today, nextDayConfirm: false, pinned: false });
let dbs: MeowmentumDB[] = [];

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(async () => {
  cleanup();
  localStorage.removeItem('purrsist.sync');
  await Promise.all(dbs.map((db) => db.delete()));
  dbs = [];
});

const newDb = () => {
  const db = testDb();
  dbs.push(db);
  return db;
};

/** A server whose first device (the computer) has set up sync and uploaded one habit. */
async function serverWithPc(name = 'Water') {
  const server = memoryServer();
  const pc = server.device('PC');
  const recoveryKey = await pc.setUp(TEST_SETUP_CODE);
  const pcDb = newDb();
  await createHabit(pcDb, habit(name), today);
  await syncOnce(pcDb, pc.remote, { storeId: pc.session()!.storeId, lastRev: 0, pushedAt: null });
  return { server, pc, recoveryKey };
}

const liveNames = async (db: MeowmentumDB) => (await db.habits.toArray()).filter((h) => h.deletedAt === null).map((h) => h.name).sort();

async function typeAndSubmit(user: ReturnType<typeof userEvent.setup>, label: string, value: string, button: string) {
  const input = await screen.findByLabelText(label);
  await user.clear(input);
  await user.type(input, value);
  await user.click(screen.getByRole('button', { name: button }));
}

describe('Settings · sync', () => {
  it('stays hidden when this build has no sync server', async () => {
    renderApp('/settings', newDb());
    expect(await screen.findByRole('heading', { name: '数据与备份' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: '同步' })).toBeNull();
  });

  it('first device: the setup code opens sync, shows the recovery key once, and uploads this device', async () => {
    const user = userEvent.setup();
    const server = memoryServer();
    const pc = server.device('Windows · Edge');
    const db = newDb();
    await createHabit(db, habit('Water'), today);
    renderApp('/settings#sync', db, { sync: pc });

    expect(await screen.findByText('第一次设置')).toBeTruthy();
    await typeAndSubmit(user, '设置码', 'not-the-code', '开始同步');
    expect(await screen.findByText('设置码不对。')).toBeTruthy();

    await typeAndSubmit(user, '设置码', TEST_SETUP_CODE, '开始同步');
    const dialog = await screen.findByRole('dialog', { name: '存好你的恢复密钥' });
    expect(within(dialog).getByTestId('recovery-key').textContent).toMatch(/^([0-9A-Z]{5}-){4}[0-9A-Z]{5}$/);
    await user.click(within(dialog).getByRole('button', { name: '我已经存好了' }));

    await waitFor(() => expect(server.store.hasRecords()).toBe(true));
    expect(await screen.findByText(/^已同步 · /)).toBeTruthy();
    expect(await screen.findByText('Windows · Edge')).toBeTruthy();
    expect(screen.getByText('这台设备')).toBeTruthy();
    expect(screen.getByText(/并同步到你的云端/)).toBeTruthy();
  });

  it('a phone joins with a pairing code and can take the cloud’s data instead of its own', async () => {
    const user = userEvent.setup();
    const { server, pc } = await serverWithPc('Water');
    const phone = server.device('iPhone');
    const db = newDb();
    await createHabit(db, habit('Trial habit'), today);
    renderApp('/settings#sync', db, { sync: phone });

    expect(await screen.findByText('用配对码连接')).toBeTruthy();
    const { code } = await pc.startPairing();
    await typeAndSubmit(user, '配对码', code === '000000' ? '111111' : '000000', '连接');
    expect(await screen.findByText(/配对码不对或已过期/)).toBeTruthy();

    await typeAndSubmit(user, '配对码', `${code.slice(0, 3)} ${code.slice(3)}`, '连接');
    expect(await screen.findByText('这台设备和云端都有数据')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '用云端的' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '替换' }));
    await waitFor(async () => expect(await liveNames(db)).toEqual(['Water']));
    expect(await screen.findByText(/^已同步 · /)).toBeTruthy();
    expect(await screen.findByText('PC')).toBeTruthy();
    expect(screen.getByText('iPhone')).toBeTruthy();
  });

  it('the recovery key connects a device; merging keeps both; a device removed elsewhere is signed out', async () => {
    const user = userEvent.setup();
    const { server, pc, recoveryKey } = await serverWithPc('Water');
    const phone = server.device('iPhone');
    const db = newDb();
    await createHabit(db, habit('Reading'), today);
    renderApp('/settings#sync', db, { sync: phone });

    await user.click(await screen.findByRole('button', { name: /用恢复密钥/ }));
    await typeAndSubmit(user, '恢复密钥', recoveryKey.toLowerCase(), '连接');
    await user.click(await screen.findByRole('button', { name: '两边合并' }));
    await waitFor(async () => expect(await liveNames(db)).toEqual(['Reading', 'Water']));
    await waitFor(() => expect(server.store.pull(0, 100).filter((r) => r.tbl === 'habits')).toHaveLength(2));

    // Removed from the computer: the phone's next sync finds out and shows the sign-in form again.
    await pc.removeDevice(phone.session()!.deviceId);
    await user.click(await screen.findByRole('button', { name: '立即同步' }));
    expect(await screen.findByText(/这台设备已经退出同步/)).toBeTruthy();
    expect(await screen.findByText('用配对码连接')).toBeTruthy();
    expect(await liveNames(db)).toEqual(['Reading', 'Water']);
  });

  it('adding a device shows a pairing code; stopping sync removes this device and keeps its data', async () => {
    const user = userEvent.setup();
    const { server, pc } = await serverWithPc('Water');
    const db = newDb();
    renderApp('/settings#sync', db, { sync: pc });
    await waitFor(async () => expect(await liveNames(db)).toEqual(['Water']));

    await user.click(await screen.findByRole('button', { name: '添加设备' }));
    const code = (await screen.findByTestId('pairing-code')).textContent!;
    const phone: SyncBackend = server.device('iPhone');
    await phone.pair(code);
    const closeButtons = within(screen.getByRole('dialog')).getAllByRole('button', { name: '关闭' });
    await user.click(closeButtons[closeButtons.length - 1]!);
    expect(await screen.findByText('iPhone')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: '退出同步' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '退出同步' }));
    expect(await screen.findByText('用配对码连接')).toBeTruthy();
    expect(server.store.listDevices().map((d) => d.name)).toEqual(['iPhone']);
    expect(await liveNames(db)).toEqual(['Water']);
  });

  it('an empty device just takes the cloud’s data', async () => {
    const { server, pc } = await serverWithPc('Water');
    const phone = server.device('iPhone');
    await phone.pair((await pc.startPairing()).code);
    renderApp('/', newDb(), { sync: phone });
    expect(await screen.findByText('Water')).toBeTruthy();
  });
});
