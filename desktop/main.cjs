// Meowmentum for Windows: the built web app (dist/) in its own window, offline.
// Pages are served from app://meowmentum/ so the app gets a stable origin of its
// own (its IndexedDB and settings live in %APPDATA%\Meowmentum).
const { app, BrowserWindow, ipcMain, net, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SCHEME = 'app';
const ORIGIN = `${SCHEME}://meowmentum`;
const DIST = path.join(__dirname, '..', 'dist');
const ALLOWED_PERMISSIONS = new Set(['notifications', 'clipboard-sanitized-write', 'fileSystem']);

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

app.setName('Meowmentum');
app.setAppUserModelId('com.pleasure1347.meowmentum');

// One window only: opening the app again brings the first one back.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    serveApp();
    limitPermissions();
    handleBridge();
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}

/** Files from dist/ as they are; any other path is one of the app's pages (single-page app fallback). */
function serveApp() {
  protocol.handle(SCHEME, (request) => {
    const rel = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '');
    const file = path.normalize(path.join(DIST, rel));
    if (file !== DIST && !file.startsWith(DIST + path.sep)) return new Response('Not found', { status: 404 });
    const isFile = rel !== '' && fs.existsSync(file) && fs.statSync(file).isFile();
    return net.fetch(pathToFileURL(isFile ? file : path.join(DIST, 'index.html')).toString());
  });
}

function limitPermissions() {
  const fromApp = (url) => typeof url === 'string' && url.startsWith(`${ORIGIN}/`);
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback) =>
    callback(fromApp(contents.getURL()) && ALLOWED_PERMISSIONS.has(permission)),
  );
  session.defaultSession.setPermissionCheckHandler((contents, permission) => fromApp(contents?.getURL()) && ALLOWED_PERMISSIONS.has(permission));
}

/** What the page may ask the desktop shell for (see desktop/preload.cjs). */
function handleBridge() {
  ipcMain.handle('open-at-login:get', () => app.getLoginItemSettings().openAtLogin);
  ipcMain.handle('open-at-login:set', (_event, on) => {
    app.setLoginItemSettings({ openAtLogin: on === true });
    return app.getLoginItemSettings().openAtLogin;
  });
}

function openOutside(url) {
  if (/^https?:\/\//.test(url)) void shell.openExternal(url);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 600,
    title: 'Meowmentum',
    backgroundColor: '#0c0914',
    icon: path.join(DIST, 'pwa-512.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  win.removeMenu();
  // Links to the web (GitHub, font licenses…) open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(`${ORIGIN}/`)) return;
    event.preventDefault();
    openOutside(url);
  });
  void win.loadURL(`${ORIGIN}/`);
}
