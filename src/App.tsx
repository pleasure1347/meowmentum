import { MotionConfig } from 'motion/react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Layout } from './components/Layout';
import { ToastProvider } from './components/ui/Toast';
import { PurrsistDB } from './db/db';
import { DbProvider } from './db/DbContext';
import { I18nProvider } from './i18n';
import { TodayProvider } from './lib/today';
import { HabitDetailPage } from './pages/HabitDetailPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SettingsPage } from './pages/SettingsPage';
import { TodayPage } from './pages/TodayPage';

const db = new PurrsistDB();

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'habit/:id', element: <HabitDetailPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <DbProvider db={db}>
        <TodayProvider>
          <I18nProvider>
            <ToastProvider>
              <RouterProvider router={router} />
            </ToastProvider>
          </I18nProvider>
        </TodayProvider>
      </DbProvider>
    </MotionConfig>
  );
}
