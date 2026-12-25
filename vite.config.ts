import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * Where the app is served from. `/` locally (the installed app on 4747 keeps
 * its identity); the GitHub Pages build sets BASE_PATH=/meowmentum/.
 */
const BASE = process.env.BASE_PATH ?? '/';

/** Dark theme page color (src/index.css): splash screen and title bar. */
const PAGE_DARK = '#0c0914';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Ask before swapping in a new version, so a half-filled form never reloads away.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: BASE,
        name: 'Meowmentum',
        short_name: 'Meowmentum',
        description: '小猫陪你一起坚持',
        lang: 'zh-CN',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        background_color: PAGE_DARK,
        theme_color: PAGE_DARK,
        categories: ['productivity', 'lifestyle'],
        // Launching again (e.g. at sign-in) focuses the open window instead of adding one.
        launch_handler: { client_mode: 'focus-existing' },
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The app shell works offline from the first visit. Fonts for other
        // scripts (~100 Noto Sans SC slices, Cyrillic/Greek/Vietnamese Inter)
        // are cached as pages use them; the 1.4 MB .woff fallback is never needed.
        globPatterns: ['**/*.{html,js,css,svg,png,txt,woff2}'],
        globIgnores: ['**/noto-sans-sc-*.woff2', '**/inter-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/licenses\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ request, sameOrigin }) => sameOrigin && request.destination === 'font',
            handler: 'CacheFirst',
            options: {
              cacheName: 'purrsist-fonts',
              expiration: { maxEntries: 200 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  // `npm run preview` is for checking builds; `npm start` serves the real app on 4747.
  preview: {
    port: 4748,
    strictPort: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'sync-worker/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    // Whole-page UI tests can take a few seconds each when every file runs at once.
    testTimeout: 20_000,
    // A few UI tests check what happens a second or so after a click (e.g. the sleep
    // question waiting behind a milestone card); with every core busy, renders lag past that.
    maxWorkers: '50%',
  },
});
