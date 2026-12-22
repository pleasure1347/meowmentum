import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource-variable/inter';
import '@fontsource-variable/noto-sans-sc';
import '@fontsource/fusion-pixel-12px-proportional-sc';
import './room.css';
import { I18nProvider } from '../src/i18n';
import { FocusRoomApp } from './FocusRoomApp';

// Discord's language follows the person's system; a saved choice from this page wins.
try {
  if (!localStorage.getItem('purrsist.locale')) {
    localStorage.setItem('purrsist.locale', navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en');
  }
} catch {
  // storage blocked: Chinese by default
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <FocusRoomApp />
      </I18nProvider>
    </MotionConfig>
  </StrictMode>,
);
