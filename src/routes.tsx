import type { RouteObject } from 'react-router';
import { Layout } from './components/Layout';
import { CatPage } from './pages/CatPage';
import { FocusPage } from './pages/FocusPage';
import { HabitDetailPage } from './pages/HabitDetailPage';
import { JournalPage } from './pages/JournalPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlanPage } from './pages/PlanPage';
import { SettingsPage } from './pages/SettingsPage';
import { SleepPage } from './pages/SleepPage';
import { StatsPage } from './pages/StatsPage';
import { TodayPage } from './pages/TodayPage';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      // `wide`: the page uses a second column on big screens (see Layout).
      { index: true, element: <TodayPage />, handle: { wide: true } },
      { path: 'habit/:id', element: <HabitDetailPage /> },
      { path: 'plan', element: <PlanPage /> },
      { path: 'focus', element: <FocusPage /> },
      { path: 'sleep', element: <SleepPage /> },
      { path: 'journal', element: <JournalPage /> },
      { path: 'stats', element: <StatsPage /> },
      { path: 'cat', element: <CatPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
