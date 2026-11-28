const fs = require('node:fs');
const path = require('node:path');

/**
 * On Windows 11 builds 26200+ Chromium's GPU sandbox can abort Electron on
 * startup. Electron ships a normal executable which we rename, then place a
 * tiny launcher at the expected file name. The launcher starts the real app
 * with --no-sandbox, which keeps double-click / Start Menu / portable launches
 * working on those systems.
 */
module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const appOutDir = context.appOutDir;
  const productName = context.packager.appInfo.productFilename;
  const expectedPath = path.join(appOutDir, `${productName}.exe`);
  if (!fs.existsSync(expectedPath)) {
    const candidates = fs
      .readdirSync(appOutDir)
      .filter((file) => file.toLowerCase().endsWith('.exe'))
      .filter((file) => !['electron.exe'].includes(file.toLowerCase()));
    if (candidates.length !== 1) {
      throw new Error(`Could not locate packaged app executable in ${appOutDir}`);
    }
    fs.renameSync(
      path.join(appOutDir, candidates[0]),
      path.join(appOutDir, 'InkNoteApp.exe'),
    );
    fs.copyFileSync(
      path.join(context.packager.projectDir, 'build', 'InkNoteLauncher.exe'),
      path.join(appOutDir, candidates[0]),
    );
    return;
  }

  fs.renameSync(expectedPath, path.join(appOutDir, 'InkNoteApp.exe'));
  fs.copyFileSync(
    path.join(context.packager.projectDir, 'build', 'InkNoteLauncher.exe'),
    expectedPath,
  );
};
