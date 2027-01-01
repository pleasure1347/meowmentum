import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTO_CHECK_GAP_MS, desktopSource, serviceWorkerSource, UpdateStore, type UpdateNews, type UpdateSource, type UpdateStatus } from './updates';

/** A source whose answers the test decides. */
function fakeSource(answer: () => Promise<UpdateStatus> = async () => 'latest') {
  let push: (news: UpdateNews) => void = () => undefined;
  const source = {
    check: vi.fn(answer),
    apply: vi.fn(),
    subscribe: (listener: (news: UpdateNews) => void) => {
      push = listener;
      return () => undefined;
    },
  } satisfies UpdateSource;
  return { source, push: (news: UpdateNews) => push(news) };
}

function storeWith(answer?: () => Promise<UpdateStatus>, deps: { online?: () => boolean; now?: () => number } = {}) {
  const store = new UpdateStore(deps);
  const fake = fakeSource(answer);
  store.setSource(fake.source);
  return { store, ...fake };
}

describe('UpdateStore · checking by hand', () => {
  it('shows checking, then the answer', async () => {
    let resolve: (s: UpdateStatus) => void = () => undefined;
    const { store } = storeWith(() => new Promise((r) => (resolve = r)));
    const done = store.check({ manual: true });
    expect(store.getState().status).toBe('checking');
    resolve('latest');
    await done;
    expect(store.getState()).toEqual({ status: 'latest', percent: null });
  });

  it('says offline without trying when there is no network', async () => {
    const { store, source } = storeWith(undefined, { online: () => false });
    await store.check({ manual: true });
    expect(store.getState().status).toBe('offline');
    expect(source.check).not.toHaveBeenCalled();
  });

  it('a check that breaks is "failed", or "offline" if the network went away', async () => {
    let online = true;
    const { store } = storeWith(() => Promise.reject(new Error('boom')), { online: () => online });
    await store.check({ manual: true });
    expect(store.getState().status).toBe('failed');
    online = false;
    const broken = storeWith(() => Promise.reject(new TypeError('network')), { online: () => online });
    online = true;
    const check = broken.store.check({ manual: true });
    online = false;
    await check;
    expect(broken.store.getState().status).toBe('offline');
  });

  it('with no way to check (e.g. no service worker), says it failed', async () => {
    const store = new UpdateStore();
    await store.check({ manual: true });
    expect(store.getState().status).toBe('failed');
  });

  it('a new version downloads, then is ready; only then does 更新 do anything', async () => {
    const { store, source, push } = storeWith(async () => 'downloading');
    store.apply();
    expect(source.apply).not.toHaveBeenCalled();
    await store.check({ manual: true });
    expect(store.getState().status).toBe('downloading');
    push({ status: 'downloading', percent: 40 });
    expect(store.getState()).toEqual({ status: 'downloading', percent: 40 });
    push({ status: 'ready' });
    expect(store.getState().status).toBe('ready');
    store.apply();
    expect(source.apply).toHaveBeenCalledOnce();
  });

  it('a version that is ready stays ready', async () => {
    const { store, source, push } = storeWith();
    push({ status: 'ready' });
    push({ status: 'downloading', percent: 10 });
    expect(store.getState().status).toBe('ready');
    await store.check({ manual: true });
    expect(store.getState().status).toBe('ready');
    expect(source.check).not.toHaveBeenCalled();
  });
});

describe('UpdateStore · automatic checks', () => {
  it('stay quiet unless they find a new version', async () => {
    const { store } = storeWith(async () => 'latest');
    await store.check();
    expect(store.getState().status).toBe('idle');
    const offline = storeWith(undefined, { online: () => false });
    await offline.store.check();
    expect(offline.store.getState().status).toBe('idle');
    const broken = storeWith(() => Promise.reject(new Error('x')));
    await broken.store.check();
    expect(broken.store.getState().status).toBe('idle');
    const found = storeWith(async () => 'downloading');
    await found.store.check();
    expect(found.store.getState().status).toBe('downloading');
  });

  it('wait for something to ask: a check before the source connects does not count', async () => {
    const store = new UpdateStore({ online: () => true, now: () => 5_000_000 });
    await store.check();
    expect(store.getState().status).toBe('idle');
    const fake = fakeSource(async () => 'downloading');
    store.setSource(fake.source);
    await store.check();
    expect(fake.source.check).toHaveBeenCalledOnce();
    expect(store.getState().status).toBe('downloading');
  });

  it('run at most once per 5 minutes; checks by hand always run', async () => {
    let now = 1_000_000;
    const { store, source } = storeWith(async () => 'latest', { now: () => now });
    await store.check();
    await store.check();
    expect(source.check).toHaveBeenCalledTimes(1);
    await store.check({ manual: true });
    expect(source.check).toHaveBeenCalledTimes(2);
    now += AUTO_CHECK_GAP_MS;
    await store.check();
    expect(source.check).toHaveBeenCalledTimes(3);
  });

  it('pressing 检查更新 while an automatic check runs shows how that check ends', async () => {
    let resolve: (s: UpdateStatus) => void = () => undefined;
    const { store, source } = storeWith(() => new Promise((r) => (resolve = r)));
    const auto = store.check();
    const manual = store.check({ manual: true });
    expect(store.getState().status).toBe('checking');
    resolve('latest');
    await Promise.all([auto, manual]);
    expect(store.getState().status).toBe('latest');
    expect(source.check).toHaveBeenCalledOnce();
  });
});

describe('serviceWorkerSource', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A registration with an update() that may bring a new worker. */
  function fakeRegistration() {
    const events = new EventTarget();
    const reg = {
      waiting: null as object | null,
      installing: null as (EventTarget & { state: string }) | null,
      update: vi.fn(async () => undefined),
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
      dispatchEvent: events.dispatchEvent.bind(events),
    };
    return reg;
  }
  const controlled = (yes: boolean) => vi.stubGlobal('navigator', { onLine: true, serviceWorker: { controller: yes ? {} : null } });

  it('asks the browser, and reads the answer from the registration', async () => {
    controlled(true);
    const reg = fakeRegistration();
    const source = serviceWorkerSource(reg as unknown as ServiceWorkerRegistration, () => undefined);
    expect(await source.check()).toBe('latest');
    expect(reg.update).toHaveBeenCalledOnce();
    reg.installing = Object.assign(new EventTarget(), { state: 'installing' });
    expect(await source.check()).toBe('downloading');
    reg.waiting = {};
    expect(await source.check()).toBe('ready');
  });

  it('a page no worker controls yet (the first visit) is the newest already', async () => {
    controlled(false);
    const reg = fakeRegistration();
    reg.waiting = {};
    expect(await serviceWorkerSource(reg as unknown as ServiceWorkerRegistration, () => undefined).check()).toBe('latest');
  });

  it('reports a worker the browser found on its own: downloading, then ready', () => {
    controlled(true);
    const reg = fakeRegistration();
    const news: UpdateStatus[] = [];
    serviceWorkerSource(reg as unknown as ServiceWorkerRegistration, () => undefined).subscribe((n) => news.push(n.status));
    const worker = Object.assign(new EventTarget(), { state: 'installing' });
    reg.installing = worker;
    reg.dispatchEvent(new Event('updatefound'));
    worker.state = 'installed';
    reg.waiting = worker;
    worker.dispatchEvent(new Event('statechange'));
    expect(news).toEqual(['downloading', 'ready']);
  });

  it('reports a new worker that was already installing before the page listened', () => {
    controlled(true);
    const reg = fakeRegistration();
    const worker = Object.assign(new EventTarget(), { state: 'installing' });
    reg.installing = worker;
    const news: UpdateStatus[] = [];
    serviceWorkerSource(reg as unknown as ServiceWorkerRegistration, () => undefined).subscribe((n) => news.push(n.status));
    worker.state = 'installed';
    reg.waiting = worker;
    worker.dispatchEvent(new Event('statechange'));
    expect(news).toEqual(['downloading', 'ready']);
  });

  it('apply is the reload it was given', () => {
    const apply = vi.fn();
    serviceWorkerSource(fakeRegistration() as unknown as ServiceWorkerRegistration, apply).apply();
    expect(apply).toHaveBeenCalledOnce();
  });
});

describe('desktopSource', () => {
  it('passes checks, installs and news through the Windows app bridge', async () => {
    let listener: (n: UpdateNews) => void = () => undefined;
    const bridge = {
      check: vi.fn(async () => 'downloading' as const),
      install: vi.fn(async () => true),
      onStatus: vi.fn((l: (n: UpdateNews) => void) => {
        listener = l;
        return () => undefined;
      }),
    };
    const store = new UpdateStore({ online: () => true });
    store.setSource(desktopSource(bridge));
    await store.check({ manual: true });
    expect(store.getState().status).toBe('downloading');
    listener({ status: 'ready' });
    store.apply();
    expect(bridge.install).toHaveBeenCalledOnce();
  });
});
