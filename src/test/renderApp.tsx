import { render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from '../AppProviders';
import { PurrsistDB } from '../db/db';
import { routes } from '../routes';

/**
 * Renders the real screens at `path` against a fresh, uniquely named test
 * database. Needs `fake-indexeddb/auto` imported first in the test file.
 */
export function renderApp(path = '/') {
  const db = new PurrsistDB(`ui-${crypto.randomUUID()}`);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <AppProviders db={db}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { db, router, ...view };
}
