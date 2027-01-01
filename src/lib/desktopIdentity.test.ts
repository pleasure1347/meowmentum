import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Updates must never lose the Windows app's data (SPEC §13). It lives in
 * %APPDATA%\Meowmentum, stored under the origin app://meowmentum; both come
 * from the names checked here. An update that changed one would open an
 * empty app (the old data still on disk, but no longer read).
 */
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
const main = readFileSync(new URL('../../desktop/main.cjs', import.meta.url), 'utf8');

describe('Windows app: updates keep the data', () => {
  it('keeps its name, id and origin', () => {
    expect(pkg.build.productName).toBe('Meowmentum');
    expect(pkg.build.appId).toBe('com.pleasure1347.meowmentum');
    expect(main).toContain("app.setName(pkg.desktopName ?? 'Meowmentum');");
    expect(main).toContain("app.setAppUserModelId(pkg.desktopAppId ?? 'com.pleasure1347.meowmentum');");
    expect(main).toContain("const SCHEME = 'app';");
    expect(main).toContain('const ORIGIN = `${SCHEME}://meowmentum`;');
    // Only local test builds rename themselves (electron-builder extraMetadata).
    expect(pkg).not.toHaveProperty('desktopName');
    expect(pkg).not.toHaveProperty('desktopAppId');
  });

  it('never deletes the data folder, and installs an update only when asked', () => {
    expect(pkg.build.nsis.deleteAppDataOnUninstall).toBe(false);
    expect(pkg.build.nsis.perMachine).toBe(false);
    expect(main).toContain('autoUpdater.autoInstallOnAppQuit = false;');
  });

  it('gets updates from the GitHub Releases that CI publishes to', () => {
    expect(pkg.build.publish).toEqual([{ provider: 'github', owner: 'pleasure1347', repo: 'meowmentum' }]);
    expect(pkg.dependencies).toHaveProperty('electron-updater');
    // The version lives in package.json only; the app and the installer read it from there.
    expect(pkg.build.nsis.artifactName).toBe('Meowmentum-Setup-${version}.${ext}');
  });
});
