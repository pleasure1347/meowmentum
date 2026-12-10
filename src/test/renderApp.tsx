import { render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from '../AppProviders';
import { PurrsistDB } from '../db/db';
import { routes } from '../routes';

/** A fresh, uniquely named test database. */
export const testDb = () => new PurrsistDB(`ui-${crypto.randomUUID()}`);

/**
 * Renders the real screens at `path` against a test database: a fresh one,
 * or `db` when the test needs data there before the app starts. Needs
 * `fake-indexeddb/auto` imported first in the test file.
 */
export function renderApp(path = '/', db = testDb()) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <AppProviders db={db}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { db, router, ...view };
}
