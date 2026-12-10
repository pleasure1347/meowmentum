import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/noto-sans-sc';
import '@fontsource/fusion-pixel-12px-proportional-sc';
import './index.css';
import { App, db } from './App';
import { readLocale, translator } from './i18n';
import { toDateStr } from './lib/dates';
import { startAutoplay } from './audio/autoplay';
import { DEMO_REQUESTED, IS_DEMO } from './lib/demo';
import { listenForInstallPrompt } from './lib/pwa';

// Ask the browser not to evict our IndexedDB data. Chromium and Safari decide
// silently (no prompt); Settings shows the result and can ask again.
void navigator.storage?.persist?.().catch(() => undefined);
listenForInstallPrompt();
startAutoplay();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

/** Opening `<base>demo` starts a fresh demo; a demo tab that was reloaded keeps its data. */
async function prepareDemo() {
  if (DEMO_REQUESTED) {
    await db.delete();
    await db.open();
  } else if ((await db.habits.count()) > 0) {
    return;
  }
  const loading = document.createElement('p');
  loading.textContent = translator(readLocale())('demo.loading');
  loading.style.cssText = 'display:grid;place-items:center;min-height:100vh;margin:0;font:15px system-ui,sans-serif;color:#a59cbf';
  root!.append(loading);
  const { seedDemo } = await import('./db/demoSeed');
  await seedDemo(db, toDateStr(new Date()), translator(readLocale()));
  loading.remove();
}

function render() {
  createRoot(root!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

if (IS_DEMO) prepareDemo().then(render, (error: unknown) => {
  console.error(error);
  render();
});
else render();
