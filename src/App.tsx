import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from './AppProviders';
import { AppUpdates } from './components/AppUpdates';
import { PurrsistDB } from './db/db';
import { routes } from './routes';

const db = new PurrsistDB();
const router = createBrowserRouter(routes);

export function App() {
  return (
    <AppProviders db={db}>
      <RouterProvider router={router} />
      <AppUpdates />
    </AppProviders>
  );
}
