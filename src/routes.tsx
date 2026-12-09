import type { RouteObject } from 'react-router';
import { Layout } from './components/Layout';
import { FocusPage } from './pages/FocusPage';
import { HabitDetailPage } from './pages/HabitDetailPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SettingsPage } from './pages/SettingsPage';
import { SleepPage } from './pages/SleepPage';
import { TodayPage } from './pages/TodayPage';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'habit/:id', element: <HabitDetailPage /> },
      { path: 'focus', element: <FocusPage /> },
      { path: 'sleep', element: <SleepPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
