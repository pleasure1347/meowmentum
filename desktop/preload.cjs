// The only desktop features the page can reach. Read by src/lib/desktop.ts.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('meowmentumDesktop', {
  getOpenAtLogin: () => ipcRenderer.invoke('open-at-login:get'),
  setOpenAtLogin: (on) => ipcRenderer.invoke('open-at-login:set', on === true),
});
