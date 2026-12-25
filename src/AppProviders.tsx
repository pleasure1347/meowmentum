import type { ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { FocusProvider } from './components/focus/FocusProvider';
import { SleepFormProvider } from './components/sleep/SleepFormProvider';
import { ToastProvider } from './components/ui/Toast';
import type { MeowmentumDB } from './db/db';
import { DbProvider } from './db/DbContext';
import { I18nProvider } from './i18n';
import { SyncProvider } from './sync/SyncProvider';
import type { SyncBackend } from './sync/backend';
import { TodayProvider } from './lib/today';

/** Everything the screens expect around them. UI tests use the same tree with a test database. */
export function AppProviders({ db, sync, children }: { db: MeowmentumDB; sync?: SyncBackend | null; children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <DbProvider db={db}>
        <SyncProvider backend={sync}>
          <TodayProvider>
            <I18nProvider>
              <ToastProvider>
                <FocusProvider>
                  <SleepFormProvider>{children}</SleepFormProvider>
                </FocusProvider>
              </ToastProvider>
            </I18nProvider>
          </TodayProvider>
        </SyncProvider>
      </DbProvider>
    </MotionConfig>
  );
}
