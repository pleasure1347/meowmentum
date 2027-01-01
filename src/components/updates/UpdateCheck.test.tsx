// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { UpdateStore, type UpdateNews, type UpdateStatus } from '../../lib/updates';
import { renderApp } from '../../test/renderApp';
import packageJson from '../../../package.json?raw';

/** The one place the version lives (CLAUDE.md, Releases). */
const pkg = JSON.parse(packageJson) as { version: string };

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(() => {
  cleanup();
  localStorage.removeItem('purrsist.locale');
});

/** A store on a fake source: each check waits until the test answers it. */
function fakeUpdates({ online = true }: { online?: boolean } = {}) {
  const store = new UpdateStore({ online: () => online });
  let answer: { resolve: (s: UpdateStatus) => void; reject: (e: unknown) => void } | null = null;
  let push: (news: UpdateNews) => void = () => undefined;
  const source = {
    check: vi.fn(() => new Promise<UpdateStatus>((resolve, reject) => (answer = { resolve, reject }))),
    apply: vi.fn(),
    subscribe: (listener: (news: UpdateNews) => void) => {
      push = listener;
      return () => undefined;
    },
  };
  store.setSource(source);
  return {
    store,
    source,
    answer: (s: UpdateStatus) => answer?.resolve(s),
    fail: () => answer?.reject(new Error('unreachable')),
    push: (news: UpdateNews) => push(news),
  };
}

const about = () => within(document.getElementById('about')!);

describe('Settings · 检查更新', () => {
  it('shows this version next to the button; a check ends with "已经是最新版"', async () => {
    const user = userEvent.setup();
    const fake = fakeUpdates();
    renderApp('/settings', undefined, { updates: fake.store });
    expect(await screen.findByText(`版本 ${__APP_VERSION__}`)).toBeTruthy();
    expect(__APP_VERSION__).toBe(pkg.version);

    await user.click(about().getByRole('button', { name: '检查更新' }));
    expect(about().getByRole('status').textContent).toBe('正在检查更新…');
    expect((about().getByRole('button', { name: '检查更新' }) as HTMLButtonElement).disabled).toBe(true);
    fake.answer('latest');
    expect(await about().findByText('已经是最新版')).toBeTruthy();
  });

  it('a new version: downloading, then 有新版本可用 with 更新; only pressing it updates', async () => {
    const user = userEvent.setup();
    const fake = fakeUpdates();
    renderApp('/settings', undefined, { updates: fake.store });
    await user.click(await about().findByRole('button', { name: '检查更新' }));
    fake.answer('downloading');
    expect(await about().findByText('正在下载新版本…')).toBeTruthy();
    fake.push({ status: 'downloading', percent: 60 });
    expect(await about().findByText('正在下载新版本… 60%')).toBeTruthy();
    fake.push({ status: 'ready' });
    expect(await about().findByText('有新版本可用')).toBeTruthy();
    expect(fake.source.apply).not.toHaveBeenCalled();
    await user.click(about().getByRole('button', { name: '更新' }));
    expect(fake.source.apply).toHaveBeenCalledOnce();
  });

  it('no network, and a check that fails, each say so', async () => {
    const user = userEvent.setup();
    const offline = fakeUpdates({ online: false });
    const view = renderApp('/settings', undefined, { updates: offline.store });
    await user.click(await about().findByRole('button', { name: '检查更新' }));
    expect(await about().findByText('没有网络，连上网再试')).toBeTruthy();
    expect(offline.source.check).not.toHaveBeenCalled();
    view.unmount();

    const broken = fakeUpdates();
    renderApp('/settings', undefined, { updates: broken.store });
    await user.click(await about().findByRole('button', { name: '检查更新' }));
    broken.fail();
    expect(await about().findByText('检查失败，稍后再试')).toBeTruthy();
  });

  it('in English', async () => {
    localStorage.setItem('purrsist.locale', 'en');
    const user = userEvent.setup();
    const fake = fakeUpdates();
    renderApp('/settings', undefined, { updates: fake.store });
    expect(await screen.findByText(`Version ${__APP_VERSION__}`)).toBeTruthy();
    await user.click(about().getByRole('button', { name: 'Check for updates' }));
    expect(about().getByRole('status').textContent).toBe('Checking for updates…');
    fake.answer('latest');
    expect(await about().findByText("You're on the latest version")).toBeTruthy();

    await user.click(about().getByRole('button', { name: 'Check for updates' }));
    fake.answer('ready');
    expect(await about().findByText('A new version is available')).toBeTruthy();
    await user.click(about().getByRole('button', { name: 'Update' }));
    expect(fake.source.apply).toHaveBeenCalledOnce();
  });

  it('in English: offline and failed', async () => {
    localStorage.setItem('purrsist.locale', 'en');
    const user = userEvent.setup();
    const offline = fakeUpdates({ online: false });
    const view = renderApp('/settings', undefined, { updates: offline.store });
    await user.click(await about().findByRole('button', { name: 'Check for updates' }));
    expect(await about().findByText("You're offline. Connect and try again.")).toBeTruthy();
    view.unmount();
    const broken = fakeUpdates();
    renderApp('/settings', undefined, { updates: broken.store });
    await user.click(await about().findByRole('button', { name: 'Check for updates' }));
    broken.fail();
    expect(await about().findByText("Couldn't check for updates. Try again later.")).toBeTruthy();
  });
});
