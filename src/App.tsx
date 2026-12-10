import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from './AppProviders';
import { AppUpdates } from './components/AppUpdates';
import { MeowmentumDB } from './db/db';
import { DEMO_DB_NAME, IS_DEMO } from './lib/demo';
import { routes } from './routes';

/** The real database, or in a demo tab a separate one with made-up data. */
export const db = new MeowmentumDB(IS_DEMO ? DEMO_DB_NAME : undefined);
const router = createBrowserRouter(routes, { basename: import.meta.env.BASE_URL });

export function App() {
  return (
    <AppProviders db={db}>
      <RouterProvider router={router} />
      <AppUpdates />
    </AppProviders>
  );
}
