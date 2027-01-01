// The only desktop features the page can reach. Read by src/lib/desktop.ts.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('meowmentumDesktop', {
  getOpenAtLogin: () => ipcRenderer.invoke('open-at-login:get'),
  setOpenAtLogin: (on) => ipcRenderer.invoke('open-at-login:set', on === true),
  // New versions from GitHub Releases (desktop/main.cjs → handleUpdates).
  updates: {
    check: () => ipcRenderer.invoke('updates:check'),
    install: () => ipcRenderer.invoke('updates:install'),
    onStatus: (listener) => {
      const handler = (_event, news) => listener(news);
      ipcRenderer.on('updates:status', handler);
      return () => ipcRenderer.removeListener('updates:status', handler);
    },
  },
});
