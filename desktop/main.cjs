// Meowmentum for Windows: the built web app (dist/) in its own window, offline.
// Pages are served from app://meowmentum/ so the app gets a stable origin of its
// own (its IndexedDB and settings live in %APPDATA%\Meowmentum).
const { app, BrowserWindow, ipcMain, net, protocol, session, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const pkg = require('../package.json');

const SCHEME = 'app';
const ORIGIN = `${SCHEME}://meowmentum`;
const DIST = path.join(__dirname, '..', 'dist');
const ALLOWED_PERMISSIONS = new Set(['notifications', 'clipboard-sanitized-write', 'fileSystem']);

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// The name decides the data folder (%APPDATA%\Meowmentum): it must never change, or an
// update would open an empty app. Only local test builds set desktopName / desktopAppId
// (electron-builder extraMetadata), so a test install keeps its own folder.
app.setName(pkg.desktopName ?? 'Meowmentum');
app.setAppUserModelId(pkg.desktopAppId ?? 'com.pleasure1347.meowmentum');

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
    handleUpdates();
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

/**
 * Updates (SPEC §13): electron-updater reads the newest GitHub Release
 * (latest.yml). A new version downloads in the background, then waits: it is
 * installed only when the user presses 更新 (never on quit, never on its own;
 * they may be typing or in a pomodoro). The installer replaces the program
 * files only: the data in %APPDATA%\Meowmentum is left as it is.
 * The page asks for checks (on opening, hourly, on coming back; see
 * src/components/AppUpdates.tsx) and gets news as 'updates:status'.
 */
function handleUpdates() {
  let current = { status: 'idle', percent: null };
  const tell = (next) => {
    current = { percent: null, ...next };
    for (const win of BrowserWindow.getAllWindows()) win.webContents.send('updates:status', current);
  };
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowDowngrade = false;
  // Progress stays unknown (no number shown) until the download reports some.
  autoUpdater.on('update-available', () => tell({ status: 'downloading' }));
  autoUpdater.on('download-progress', (progress) => tell({ status: 'downloading', percent: Math.floor(progress.percent) }));
  autoUpdater.on('update-downloaded', () => tell({ status: 'ready' }));
  autoUpdater.on('error', () => {
    // A failed download; a failed check is answered by 'updates:check' itself.
    if (current.status === 'downloading') tell({ status: net.isOnline() ? 'failed' : 'offline' });
  });

  ipcMain.handle('updates:check', async () => {
    if (current.status === 'downloading' || current.status === 'ready') return current.status;
    // `npm run desktop` runs from the source folder: there is nothing to update.
    if (!app.isPackaged) return 'latest';
    if (!net.isOnline()) return 'offline';
    try {
      const result = await autoUpdater.checkForUpdates();
      if (!result?.isUpdateAvailable) return 'latest';
      // The download reports through the events above.
      result.downloadPromise?.catch(() => undefined);
      return current.status === 'ready' ? 'ready' : 'downloading';
    } catch {
      return net.isOnline() ? 'failed' : 'offline';
    }
  });

  ipcMain.handle('updates:install', () => {
    if (current.status !== 'ready') return false;
    // Install quietly, then open the new version.
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
    return true;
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
