const { app, BrowserWindow, dialog, ipcMain, Menu, protocol, screen, shell } = require('electron');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');

const isDev = !app.isPackaged;
const devServerUrl = process.env.INKNOTE_DEV_SERVER || '';
let mainWindow = null;
let diagnosticsPath = null;
let sessionLibraryDirectory = null;

function writeDiagnostic(message) {
  if (!diagnosticsPath) {
    const candidates = [];
    try {
      const directory = app.getPath('userData');
      fsSync.mkdirSync(directory, { recursive: true });
      candidates.push(path.join(directory, 'inknote-startup.log'));
    } catch {
      // Fall through to the workspace log below.
    }
    candidates.push(path.join(process.cwd(), 'inknote-startup.log'));

    for (const candidate of candidates) {
      try {
        fsSync.appendFileSync(candidate, '', 'utf8');
        diagnosticsPath = candidate;
        break;
      } catch {
        // Try the next writable diagnostic location.
      }
    }
  }
  if (!diagnosticsPath) return;
  try {
    fsSync.appendFileSync(
      diagnosticsPath,
      `[${new Date().toISOString()}] ${message}\n`,
      'utf8',
    );
  } catch {
    // Diagnostics must never interfere with startup.
  }
}

writeDiagnostic(
  `start version=${app.getVersion()} packaged=${app.isPackaged} devServer=${devServerUrl || 'none'} electron=${process.versions.electron} cwd=${process.cwd()} args=${JSON.stringify(process.argv)}`,
);

process.on('exit', (code) => {
  writeDiagnostic(`process exit code=${code}`);
});

for (const stream of [process.stdout, process.stderr].filter(Boolean)) {
  stream.on('error', (error) => {
    if (error && error.code === 'EPIPE') return;
  });
}

process.on('uncaughtException', (error) => {
  writeDiagnostic(`uncaughtException: ${error?.stack || error}`);
});

process.on('unhandledRejection', (reason) => {
  writeDiagnostic(`unhandledRejection: ${reason?.stack || reason}`);
});

app.on('child-process-gone', (_event, details) => {
  writeDiagnostic(`child-process-gone: ${JSON.stringify(details)}`);
});

app.on('before-quit', () => {
  writeDiagnostic('before-quit');
});

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.icc': 'application/octet-stream',
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'inknote',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function createWindow() {
  writeDiagnostic('createWindow:start');
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const windowWidth = Math.max(1000, Math.min(1480, workArea.width - 48));
  const windowHeight = Math.max(640, Math.min(940, workArea.height - 48));

  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    minWidth: 980,
    minHeight: 620,
    center: true,
    show: Boolean(devServerUrl),
    backgroundColor: '#eef1f6',
    autoHideMenuBar: true,
    title: 'InkNote 墨记',
    icon: path.join(__dirname, '..', 'build', 'icon-512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  writeDiagnostic(`createWindow:created ${windowWidth}x${windowHeight}`);

  mainWindow.webContents.on('did-finish-load', () => {
    writeDiagnostic(`did-finish-load url=${mainWindow?.webContents.getURL()}`);
  });
  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    writeDiagnostic(`did-fail-load code=${code} description=${description} url=${url}`);
  });
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    writeDiagnostic(`render-process-gone: ${JSON.stringify(details)}`);
  });
  mainWindow.on('unresponsive', () => writeDiagnostic('window:unresponsive'));

  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    writeDiagnostic('ready-to-show');
    mainWindow.show();
  });

  const forceShowTimer = setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      writeDiagnostic('force-show after timeout');
      mainWindow.show();
    }
  }, 4000);
  mainWindow.on('closed', () => clearTimeout(forceShowTimer));

  mainWindow.webContents.on('preload-error', (_event, preloadPath, error) => {
    writeDiagnostic(`preload-error path=${preloadPath} error=${error?.stack || error}`);
  });
  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) {
      writeDiagnostic(`console[${level}] ${message} (${sourceId}:${line})`);
    }
  });

  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl).catch((error) => {
      writeDiagnostic(`loadURL failed: ${error?.stack || error}`);
    });
  } else {
    mainWindow.loadURL('inknote://app/index.html').catch((error) => {
      writeDiagnostic(`loadURL failed: ${error?.stack || error}`);
    });
  }
  writeDiagnostic('createWindow:load-requested');

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12' && isDev) {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
    if (input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  mainWindow.on('closed', () => {
    writeDiagnostic('window:closed');
    mainWindow = null;
  });
}

function ensureExtension(filePath, extension) {
  if (!filePath) return filePath;
  return filePath.toLowerCase().endsWith(extension) ? filePath : `${filePath}${extension}`;
}

function configCandidates() {
  const candidates = [];
  try {
    candidates.push(path.join(app.getPath('userData'), 'inknote-config.json'));
  } catch {
    // Fall through to the workspace config.
  }
  try {
    candidates.push(path.join(process.cwd(), 'inknote-config.json'));
  } catch {
    // Keep whichever candidate is available.
  }
  return [...new Set(candidates)];
}

async function readConfig() {
  for (const candidate of configCandidates()) {
    try {
      const raw = await fs.readFile(candidate, 'utf8');
      return JSON.parse(raw);
    } catch {
      // Try the next config location.
    }
  }
  return {};
}

async function writeConfig(config) {
  let lastError = null;
  for (const candidate of configCandidates()) {
    try {
      await fs.mkdir(path.dirname(candidate), { recursive: true });
      await fs.writeFile(candidate, JSON.stringify(config, null, 2), 'utf8');
      writeDiagnostic(`config saved=${candidate}`);
      return candidate;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('无法保存笔记库配置');
}

function defaultLibraryDirectory() {
  return path.join(app.getPath('documents'), 'InkNote 墨记');
}

async function configuredLibraryDirectory() {
  if (sessionLibraryDirectory) return sessionLibraryDirectory;
  const config = await readConfig();
  return typeof config.libraryDirectory === 'string' && config.libraryDirectory
    ? config.libraryDirectory
    : null;
}

async function checkWritableDirectory(directory) {
  try {
    await fs.mkdir(directory, { recursive: true });
    const probe = path.join(
      directory,
      `.inknote-write-test-${process.pid}-${Date.now()}`,
    );
    await fs.writeFile(probe, 'ok', 'utf8');
    await fs.rm(probe, { force: true });
    return { writable: true };
  } catch (error) {
    return { writable: false, error: error?.message || String(error) };
  }
}

async function getLibraryInfo() {
  let configured = await configuredLibraryDirectory();
  if (!configured && isDev) {
    const devNotes = path.join(process.cwd(), 'notes');
    const devCheck = await checkWritableDirectory(devNotes);
    if (devCheck.writable) {
      sessionLibraryDirectory = devNotes;
      configured = devNotes;
      writeDiagnostic(`dev library auto-selected=${devNotes}`);
    }
  }
  if (!configured) {
    return {
      directory: null,
      suggested: defaultLibraryDirectory(),
      configured: false,
      writable: false,
    };
  }
  const check = await checkWritableDirectory(configured);
  return {
    directory: configured,
    suggested: defaultLibraryDirectory(),
    configured: true,
    writable: check.writable,
    error: check.error,
  };
}

async function requireLibraryDirectory() {
  const info = await getLibraryInfo();
  if (!info.configured || !info.directory) {
    throw new Error('尚未选择笔记库文件夹，请先在设置中选择保存位置');
  }
  if (!info.writable) {
    throw new Error(`笔记库文件夹不可写：${info.error || '权限不足'}`);
  }
  return info.directory;
}

function safeFileName(value) {
  const cleaned =
    String(value || '')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 110) || '未命名笔记';
  return ensureExtension(cleaned, '.inknote');
}

async function fileExists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function uniquePath(directory, fileName) {
  const extension = path.extname(fileName) || '.inknote';
  const base = path.basename(fileName, extension);
  let candidate = path.join(directory, fileName);
  let index = 2;
  while (await fileExists(candidate)) {
    candidate = path.join(directory, `${base} (${index})${extension}`);
    index += 1;
  }
  return candidate;
}

function isInsideDirectory(directory, target) {
  const resolvedDirectory = path.resolve(directory);
  const resolvedTarget = path.resolve(target);
  return (
    resolvedTarget.startsWith(`${resolvedDirectory}${path.sep}`) ||
    resolvedTarget === resolvedDirectory
  );
}

async function writeAtomic(target, data) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(temporary, data, 'utf8');
  try {
    await fs.rename(temporary, target);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function saveNoteToLibrary({ json, fileName, currentPath }) {
  const info = await getLibraryInfo();
  const directory = info.directory;
  const desiredName = safeFileName(fileName);

  if (currentPath) {
    const currentInside = Boolean(
      directory && isInsideDirectory(directory, currentPath),
    );
    if (!directory || !currentInside) {
      await writeAtomic(currentPath, json);
      return {
        path: currentPath,
        directory: directory || path.dirname(currentPath),
        fileName: path.basename(currentPath),
      };
    }
  }

  if (!info.configured || !directory) {
    throw new Error('尚未选择笔记库文件夹，请先在设置中选择保存位置');
  }
  if (!info.writable) {
    throw new Error(`笔记库文件夹不可写：${info.error || '权限不足'}`);
  }

  if (currentPath) {
    const currentExists = await fileExists(currentPath);
    if (currentExists && path.basename(currentPath) === desiredName) {
      await writeAtomic(currentPath, json);
      return { path: currentPath, directory, fileName: desiredName };
    }
    let target = path.join(directory, desiredName);
    if (await fileExists(target)) {
      target = await uniquePath(directory, desiredName);
    }
    await writeAtomic(target, json);
    if (currentExists && currentPath !== target) {
      await fs.rm(currentPath, { force: true }).catch(() => undefined);
    }
    return { path: target, directory, fileName: path.basename(target) };
  }

  const target = await uniquePath(directory, desiredName);
  await writeAtomic(target, json);
  return { path: target, directory, fileName: path.basename(target) };
}

async function writeFileWithDialog({ data, filePath, suggestedName, extension, filters, encoding }) {
  let target = filePath;
  if (!target) {
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: path.join(app.getPath('documents'), ensureExtension(suggestedName, extension)),
      filters,
    });
    if (result.canceled || !result.filePath) return null;
    target = ensureExtension(result.filePath, extension);
  }
  const payload = typeof data === 'string' || encoding ? data : Buffer.from(data);
  await fs.writeFile(target, payload, encoding ? { encoding } : undefined);
  return target;
}

ipcMain.handle('pdf:open', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '导入 PDF',
    properties: ['openFile'],
    filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  const buffer = await fs.readFile(filePath);
  return {
    path: filePath,
    name: path.basename(filePath),
    data: new Uint8Array(buffer),
  };
});

ipcMain.handle('project:open', async () => {
  const info = await getLibraryInfo();
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '打开笔记项目',
    defaultPath: info.directory || app.getPath('home'),
    properties: ['openFile'],
    filters: [{ name: 'InkNote 笔记', extensions: ['inknote'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  const json = await fs.readFile(filePath, 'utf8');
  return { path: filePath, json };
});

ipcMain.handle('project:save', async (_event, { json, filePath, suggestedName }) => {
  return writeFileWithDialog({
    data: json,
    filePath,
    suggestedName: ensureExtension(suggestedName || '未命名笔记', '.inknote'),
    extension: '.inknote',
    filters: [{ name: 'InkNote 笔记', extensions: ['inknote'] }],
    encoding: 'utf8',
  });
});

ipcMain.handle('library:get', async () => {
  return getLibraryInfo();
});

ipcMain.handle('library:choose', async () => {
  const current = await getLibraryInfo();
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择 InkNote 笔记库文件夹',
    defaultPath: current.directory || app.getPath('home'),
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const directory = result.filePaths[0];
  const check = await checkWritableDirectory(directory);
  if (!check.writable) {
    throw new Error(`所选文件夹不可写：${check.error || '权限不足'}`);
  }
  sessionLibraryDirectory = directory;
  try {
    const config = await readConfig();
    config.libraryDirectory = directory;
    await writeConfig(config);
  } catch (error) {
    writeDiagnostic(
      `library config could not be persisted: ${error?.stack || error}`,
    );
  }
  writeDiagnostic(`library chosen=${directory}`);
  return directory;
});

ipcMain.handle('library:open', async () => {
  const info = await getLibraryInfo();
  if (!info.configured || !info.directory) {
    throw new Error('尚未选择笔记库文件夹');
  }
  if (!info.writable) {
    throw new Error(`笔记库文件夹不可访问：${info.error || '权限不足'}`);
  }
  const error = await shell.openPath(info.directory);
  if (error) throw new Error(error);
  return info.directory;
});

ipcMain.handle('library:save-note', async (_event, payload) => {
  return saveNoteToLibrary(payload);
});

ipcMain.handle('pdf:export', async (_event, { data, filePath, suggestedName }) => {
  return writeFileWithDialog({
    data,
    filePath,
    suggestedName: ensureExtension(suggestedName || '批注导出', '.pdf'),
    extension: '.pdf',
    filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
  });
});

ipcMain.handle('png:export', async (_event, { data, filePath, suggestedName }) => {
  return writeFileWithDialog({
    data,
    filePath,
    suggestedName: ensureExtension(suggestedName || '页面', '.png'),
    extension: '.png',
    filters: [{ name: 'PNG 图片', extensions: ['png'] }],
  });
});

ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  platform: process.platform,
}));

ipcMain.handle('app:set-title', (_event, title) => {
  if (mainWindow && typeof title === 'string' && title.trim()) {
    mainWindow.setTitle(`${title.trim()} — InkNote 墨记`);
  }
});

ipcMain.handle('app:show-in-folder', (_event, filePath) => {
  if (filePath) shell.showItemInFolder(filePath);
});

app.setAppUserModelId('com.inknote.desktop');

// Development mode intentionally skips the single-instance lock so that a
// stale or hidden instance can never make `npm run dev` exit silently.
const hasSingleInstanceLock = devServerUrl ? true : app.requestSingleInstanceLock();
writeDiagnostic(`singleInstanceLock=${hasSingleInstanceLock}`);
if (!hasSingleInstanceLock) {
  writeDiagnostic('another instance appears to be running; quitting');
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    writeDiagnostic('app:ready');
    getLibraryInfo()
      .then((info) =>
        writeDiagnostic(
          `library configured=${info.configured} writable=${info.writable} directory=${info.directory || 'none'}`,
        ),
      )
      .catch((error) => writeDiagnostic(`library info failed: ${error?.stack || error}`));
    const distRoot = path.resolve(__dirname, '..', 'dist');
    protocol.handle('inknote', async (request) => {
      try {
        const url = new URL(request.url);
        let pathname = decodeURIComponent(url.pathname);
        if (!pathname || pathname === '/') pathname = '/index.html';
        const target = path.resolve(distRoot, `.${pathname}`);
        if (target !== distRoot && !target.startsWith(`${distRoot}${path.sep}`)) {
          return new Response('Forbidden', { status: 403 });
        }
        const data = await fs.readFile(target);
        const mime =
          MIME_TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream';
        return new Response(data, {
          status: 200,
          headers: {
            'content-type': mime,
            'cache-control': 'no-cache',
          },
        });
      } catch (error) {
        return new Response(`Not found: ${String(error)}`, { status: 404 });
      }
    });

    createWindow();
    writeDiagnostic('createWindow:returned');
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  }).catch((error) => {
    writeDiagnostic(`app.whenReady failed: ${error?.stack || error}`);
  });
}

app.on('window-all-closed', () => {
  writeDiagnostic('window-all-closed');
  if (process.platform !== 'darwin') app.quit();
});
