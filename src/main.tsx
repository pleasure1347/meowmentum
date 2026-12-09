import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/noto-sans-sc';
import '@fontsource/fusion-pixel-12px-proportional-sc';
import './index.css';
import { App } from './App';
import { startAutoplay } from './audio/autoplay';
import { listenForInstallPrompt } from './lib/pwa';

// Ask the browser not to evict our IndexedDB data. Chromium and Safari decide
// silently (no prompt); Settings shows the result and can ask again.
void navigator.storage?.persist?.().catch(() => undefined);
listenForInstallPrompt();
startAutoplay();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
