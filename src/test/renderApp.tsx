import { render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from '../AppProviders';
import { TourEnabled } from '../components/guide/tour';
import { PlanPromptEnabled } from '../components/planner/DailyPlanPrompt';
import { RemindersEnabled } from '../components/reminders/ReminderWatcher';
import { MeowmentumDB } from '../db/db';
import { routes } from '../routes';
import type { SyncBackend } from '../sync/backend';

/** A fresh, uniquely named test database. */
export const testDb = () => new MeowmentumDB(`ui-${crypto.randomUUID()}`);

/**
 * Renders the real screens at `path` against a test database: a fresh one,
 * or `db` when the test needs data there before the app starts. Needs
 * `fake-indexeddb/auto` imported first in the test file. Reminders stay off
 * unless asked for (they depend on the time of day); so do the welcome tour
 * and the morning plan question.
 * Sync is off unless a (fake) backend is given.
 */
export function renderApp(
  path = '/',
  db = testDb(),
  {
    reminders = false,
    tour = false,
    sync = null,
    planPrompt = false,
  }: { reminders?: boolean; tour?: boolean; sync?: SyncBackend | null; planPrompt?: boolean } = {},
) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <TourEnabled value={tour}>
      <RemindersEnabled value={reminders}>
        <PlanPromptEnabled value={planPrompt}>
          <AppProviders db={db} sync={sync}>
            <RouterProvider router={router} />
          </AppProviders>
        </PlanPromptEnabled>
      </RemindersEnabled>
    </TourEnabled>,
  );
  return { db, router, ...view };
}
