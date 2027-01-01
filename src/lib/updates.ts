import { createContext, useContext, useSyncExternalStore } from 'react';

/**
 * Checking for a new version (SPEC §13, 检查更新). The website, the
 * home-screen app and the Windows app share these states, words and timing;
 * only where a new version comes from differs: the service worker on the web
 * (components/AppUpdates.tsx), electron-updater in the Windows app
 * (desktop/main.cjs, through desktop/preload.cjs).
 *
 * A new version is only ever offered. It is applied when the user presses
 * 更新, never on its own: they might be typing or in a pomodoro.
 */

export type UpdateStatus =
  | 'idle' // nothing to report
  | 'checking' // a check the user asked for is running
  | 'latest' // this is the newest version
  | 'downloading' // a new version was found and is on its way
  | 'ready' // a new version is ready: press 更新
  | 'offline' // the check needs the internet
  | 'failed'; // the check did not work

export interface UpdateState {
  status: UpdateStatus;
  /** Download progress, 0–100, when the source knows it. */
  percent: number | null;
}

export type UpdateNews = { status: UpdateStatus; percent?: number | null };

/** Where new versions come from. */
export interface UpdateSource {
  /** Look for a new version now. Rejects when the check could not be made. */
  check(): Promise<UpdateStatus>;
  /** Switch to the new version: reload the page, or restart the Windows app into it. */
  apply(): void;
  /** What the source finds out on its own (download progress, a version found by the browser). */
  subscribe(listener: (news: UpdateNews) => void): () => void;
}

/** Automatic checks run on opening, every hour and on coming back to the app, at most once per 5 minutes. */
export const AUTO_CHECK_EVERY_MS = 60 * 60 * 1000;
export const AUTO_CHECK_GAP_MS = 5 * 60 * 1000;

const found = (status: UpdateStatus) => status === 'downloading' || status === 'ready';

export class UpdateStore {
  private state: UpdateState = { status: 'idle', percent: null };
  private source: UpdateSource | null = null;
  private unsubscribeSource: (() => void) | null = null;
  private readonly listeners = new Set<() => void>();
  private lastAutoCheck = -Infinity;
  private running: Promise<UpdateState> | null = null;
  /** The user is waiting for the running check: show how it ends, whatever it is. */
  private showResult = false;

  constructor(private readonly deps: { now?: () => number; online?: () => boolean } = {}) {}

  private now() {
    return (this.deps.now ?? Date.now)();
  }

  private online() {
    if (this.deps.online) return this.deps.online();
    return typeof navigator === 'undefined' || navigator.onLine !== false;
  }

  getState = (): UpdateState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private set(news: UpdateNews): UpdateState {
    const next = { status: news.status, percent: news.percent ?? null };
    if (next.status !== this.state.status || next.percent !== this.state.percent) {
      this.state = next;
      this.listeners.forEach((listener) => listener());
    }
    return this.state;
  }

  setSource(source: UpdateSource | null) {
    this.unsubscribeSource?.();
    this.source = source;
    this.unsubscribeSource = source ? source.subscribe((news) => this.report(news)) : null;
  }

  /** News from the source. A version that is ready stays ready until it is applied. */
  report(news: UpdateNews) {
    if (this.state.status === 'ready' && news.status !== 'ready') return;
    this.set(news);
  }

  /**
   * Look for a new version. `manual`: the user pressed 检查更新, so the outcome
   * is shown whatever it is (checking, latest, offline, failed). Automatic
   * checks stay quiet unless they find a new version, and skip when another
   * automatic check ran in the last 5 minutes, or when there is nothing to ask
   * yet (the service worker is still registering: AppUpdates checks once it is).
   */
  check({ manual = false }: { manual?: boolean } = {}): Promise<UpdateState> {
    if (found(this.state.status)) return Promise.resolve(this.state);
    const source = this.source;
    if (manual) {
      this.showResult = true;
    } else {
      if (!source || this.now() - this.lastAutoCheck < AUTO_CHECK_GAP_MS) return Promise.resolve(this.state);
      this.lastAutoCheck = this.now();
    }
    if (this.running) {
      if (manual) this.set({ status: 'checking' });
      return this.running;
    }
    const quiet = () => !this.showResult;
    const finish = (status: UpdateStatus) => {
      const show = !quiet() || found(status);
      this.showResult = false;
      return show ? this.set({ status }) : this.state;
    };
    if (!source) return Promise.resolve(finish('failed'));
    if (!this.online()) return Promise.resolve(finish('offline'));
    if (manual) this.set({ status: 'checking' });
    const task = source
      .check()
      .then(
        (status) => {
          // The source already reported a new version while the check ran.
          if (found(this.state.status)) {
            this.showResult = false;
            return this.state;
          }
          return finish(status);
        },
        () => finish(this.online() ? 'failed' : 'offline'),
      )
      .finally(() => {
        this.running = null;
      });
    this.running = task;
    return task;
  }

  /** Switch to the new version: only once one is ready, and only because the user asked. */
  apply() {
    if (this.state.status === 'ready') this.source?.apply();
  }
}

/** The app's one store. AppUpdates connects its source; Settings shows it. */
export const appUpdates = new UpdateStore();

/** The store the screens read: the app's own, or a test's. */
export const UpdatesContext = createContext<UpdateStore>(appUpdates);

export function useUpdates() {
  const store = useContext(UpdatesContext);
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return {
    ...state,
    check: (options?: { manual?: boolean }) => store.check(options),
    apply: () => store.apply(),
  };
}

/**
 * The website and home-screen app: a new service worker is a new version.
 * Only a page that a service worker already controls can be updated; on the
 * very first visit the page is the newest version already.
 */
export function serviceWorkerSource(registration: ServiceWorkerRegistration, apply: () => void): UpdateSource {
  const controlled = () => typeof navigator !== 'undefined' && navigator.serviceWorker?.controller != null;
  return {
    async check() {
      await registration.update();
      if (!controlled()) return 'latest';
      if (registration.waiting) return 'ready';
      if (registration.installing) return 'downloading';
      return 'latest';
    },
    apply,
    subscribe(listener) {
      const watch = () => {
        const worker = registration.installing;
        if (!worker || !controlled()) return;
        listener({ status: 'downloading' });
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && registration.waiting) listener({ status: 'ready' });
          else if (worker.state === 'redundant' && !registration.waiting) listener({ status: 'failed' });
        });
      };
      // The browser may have found a new version before this page was listening.
      if (registration.waiting && controlled()) listener({ status: 'ready' });
      else watch();
      registration.addEventListener('updatefound', watch);
      return () => registration.removeEventListener('updatefound', watch);
    },
  };
}

/** What the Windows app's shell offers for updates (desktop/preload.cjs). */
export interface DesktopUpdates {
  check(): Promise<UpdateStatus>;
  install(): Promise<boolean>;
  onStatus(listener: (news: UpdateNews) => void): () => void;
}

/** The Windows app: electron-updater, reached through the preload bridge. */
export function desktopSource(bridge: DesktopUpdates): UpdateSource {
  return {
    check: () => bridge.check(),
    apply: () => void bridge.install(),
    subscribe: (listener) => bridge.onStatus(listener),
  };
}
