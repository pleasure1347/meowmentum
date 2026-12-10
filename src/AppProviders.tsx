import type { ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { FocusProvider } from './components/focus/FocusProvider';
import { SleepFormProvider } from './components/sleep/SleepFormProvider';
import { ToastProvider } from './components/ui/Toast';
import type { MeowmentumDB } from './db/db';
import { DbProvider } from './db/DbContext';
import { I18nProvider } from './i18n';
import { TodayProvider } from './lib/today';

/** Everything the screens expect around them. UI tests use the same tree with a test database. */
export function AppProviders({ db, children }: { db: MeowmentumDB; children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <DbProvider db={db}>
        <TodayProvider>
          <I18nProvider>
            <ToastProvider>
              <FocusProvider>
                <SleepFormProvider>{children}</SleepFormProvider>
              </FocusProvider>
            </ToastProvider>
          </I18nProvider>
        </TodayProvider>
      </DbProvider>
    </MotionConfig>
  );
}
