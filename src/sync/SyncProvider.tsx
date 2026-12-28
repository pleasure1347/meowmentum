import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Dexie } from 'dexie';
import { useDb } from '../db/DbContext';
import { replaceWithCloud, syncOnce, type SyncCursor } from '../db/sync';
import { firstSync } from '../domain/sync';
import { hasAnyRecords } from '../lib/landing';
import { SYNC_AVAILABLE } from '../lib/syncConfig';
import { appBackend, syncErrorCode, type SyncBackend, type SyncErrorCode, type SyncSession } from './backend';

/**
 * Keeps this device and the cloud in step (SPEC §14, step 2b): after
 * signing in, when the app comes back to the front, when the network
 * returns, a few seconds after any local change, and every minute while open.
 */

export type SyncStatus =
  | 'unavailable' // not set up in this build, or the demo
  | 'signed-out'
  | 'needs-choice' // first sync here, and both this device and the cloud have data
  | 'syncing'
  | 'synced'
  | 'error';

export interface SyncState {
  status: SyncStatus;
  session: SyncSession | null;
  lastSyncedAt: number | null;
  error: SyncErrorCode | null;
  /** The backend, for the sign-in and device screens (null when unavailable). */
  backend: SyncBackend | null;
  syncNow(): void;
  /** Answer to needs-choice: keep both (merge), or replace this device's data with the cloud's. */
  choose(choice: 'merge' | 'replace'): Promise<void>;
}

const CURSOR_KEY = 'purrsist.sync';
const CHANGE_DELAY_MS = 3000;
const INTERVAL_MS = 60_000;

interface StoredCursor extends SyncCursor {
  lastSyncedAt: number;
}

function readCursor(storeId: string): StoredCursor | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CURSOR_KEY) ?? 'null') as StoredCursor | null;
    return saved?.storeId === storeId ? saved : null;
  } catch {
    return null;
  }
}

function writeCursor(cursor: StoredCursor | null) {
  try {
    if (cursor) localStorage.setItem(CURSOR_KEY, JSON.stringify(cursor));
    else localStorage.removeItem(CURSOR_KEY);
  } catch {
    // storage unavailable: the next sync starts over, which is safe
  }
}

/**
 * After a backup is merged in: pull every cloud row again and offer every
 * local row back, so this device and the cloud end up with the newest copy
 * of everything (the server still keeps whichever copy is newer).
 */
export function resyncEverythingNextSync() {
  try {
    const saved = JSON.parse(localStorage.getItem(CURSOR_KEY) ?? 'null') as StoredCursor | null;
    if (saved) writeCursor({ ...saved, lastRev: 0, pushedAt: null });
  } catch {
    // nothing saved: the next sync pushes everything anyway
  }
}

/** Run one sync at a time across this browser's tabs, when the browser can. */
function exclusive<T>(run: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks ? (locks.request('purrsist-sync', run) as Promise<T>) : run();
}

const SyncContext = createContext<SyncState | null>(null);

const UNAVAILABLE: SyncState = {
  status: 'unavailable',
  session: null,
  lastSyncedAt: null,
  error: null,
  backend: null,
  syncNow: () => undefined,
  choose: async () => undefined,
};

export function useSync(): SyncState {
  return useContext(SyncContext) ?? UNAVAILABLE;
}

/** `backend`: tests pass one; null = sync off. Defaults to the Worker when this build has one. */
export function SyncProvider({ backend, children }: { backend?: SyncBackend | null; children: ReactNode }) {
  if (backend === null || (backend === undefined && !SYNC_AVAILABLE)) return children;
  return <SyncRunner backend={backend ?? appBackend()}>{children}</SyncRunner>;
}

function SyncRunner({ backend, children }: { backend: SyncBackend; children: ReactNode }) {
  const db = useDb();
  const [session, setSession] = useState<SyncSession | null>(() => backend.session());
  const [status, setStatus] = useState<SyncStatus>(() => (backend.session() ? 'syncing' : 'signed-out'));
  const [error, setError] = useState<SyncErrorCode | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => {
    const s = backend.session();
    return s ? (readCursor(s.storeId)?.lastSyncedAt ?? null) : null;
  });
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const sessionRef = useRef(session);

  const finish = useCallback((cursor: SyncCursor) => {
    const saved = { ...cursor, lastSyncedAt: Date.now() };
    writeCursor(saved);
    setLastSyncedAt(saved.lastSyncedAt);
    setError(null);
    setStatus('synced');
  }, []);

  const fail = useCallback((e: unknown, next: SyncStatus = 'error') => {
    const code = syncErrorCode(e);
    setError(code);
    // A removed device is signed out by the backend; the session listener shows the sign-in form.
    if (code !== 'device-removed') setStatus(next);
  }, []);

  /** One round now (or right after the current one). */
  const run = useCallback((): Promise<void> => {
    if (running.current) {
      again.current = true;
      return running.current;
    }
    const task = (async () => {
      do {
        again.current = false;
        const current = sessionRef.current;
        if (!current) return;
        setStatus('syncing');
        try {
          await exclusive(async () => {
            const cursor = readCursor(current.storeId);
            if (cursor) return finish(await syncOnce(db, backend.remote, cursor));
            const plan = firstSync(await hasAnyRecords(db), await backend.remote.hasRecords());
            if (plan === 'ask') return setStatus('needs-choice');
            if (plan === 'pull') return finish(await replaceWithCloud(db, backend.remote, current.storeId));
            return finish(await syncOnce(db, backend.remote, { storeId: current.storeId, lastRev: 0, pushedAt: null }));
          });
        } catch (e) {
          fail(e);
          return;
        }
      } while (again.current);
    })().finally(() => {
      running.current = null;
    });
    running.current = task;
    return task;
  }, [backend, db, finish, fail]);

  // Signing in and out (here, or this device removed from another one).
  useEffect(() => {
    const apply = (next: SyncSession | null) => {
      if (next?.token === sessionRef.current?.token) return;
      const removed = sessionRef.current !== null && next === null;
      sessionRef.current = next;
      setSession(next);
      setLastSyncedAt(next ? (readCursor(next.storeId)?.lastSyncedAt ?? null) : null);
      if (next) {
        setError(null);
        void run();
      } else {
        writeCursor(null);
        setStatus('signed-out');
        if (!removed) setError(null);
      }
    };
    const unsubscribe = backend.onSessionChange(apply);
    if (sessionRef.current) void run();
    return unsubscribe;
  }, [backend, run]);

  // When to sync again.
  useEffect(() => {
    if (!session || status === 'needs-choice') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      // Our own pull also writes; those rows are not newer than the cloud, so the extra round is short.
      if (running.current) return;
      clearTimeout(timer);
      timer = setTimeout(() => void run(), CHANGE_DELAY_MS);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    const onOnline = () => void run();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void run();
    }, INTERVAL_MS);
    Dexie.on('storagemutated', onChange);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      Dexie.on('storagemutated').unsubscribe(onChange);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [session, status, run]);

  const value = useMemo<SyncState>(
    () => ({
      status,
      session,
      lastSyncedAt,
      error,
      backend,
      syncNow: () => void run(),
      choose: async (choice) => {
        const current = sessionRef.current;
        if (!current) return;
        setStatus('syncing');
        try {
          await exclusive(async () =>
            finish(
              choice === 'replace'
                ? await replaceWithCloud(db, backend.remote, current.storeId)
                : await syncOnce(db, backend.remote, { storeId: current.storeId, lastRev: 0, pushedAt: null }),
            ),
          );
        } catch (e) {
          fail(e, 'needs-choice');
          throw e;
        }
      },
    }),
    [backend, status, session, lastSyncedAt, error, run, finish, fail, db],
  );

  return <SyncContext value={value}>{children}</SyncContext>;
}
