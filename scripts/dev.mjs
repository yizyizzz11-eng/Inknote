import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const electronPath = require('electron');

let server;
let electron;
let shuttingDown = false;
const startedAt = Date.now();

async function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (electron && !electron.killed) {
    try {
      electron.kill();
    } catch {
      // The child already exited.
    }
  }
  if (server) {
    try {
      await server.close();
    } catch {
      // Ignore shutdown errors.
    }
  }
  process.exit(code);
}

try {
  server = await createServer({
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
    },
  });
  await server.listen();
  server.printUrls();

  console.log(`[inknote-dev] launching Electron: ${electronPath}`);
  electron = spawn(electronPath, ['.', '--no-sandbox'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      ELECTRON_DISABLE_SANDBOX: '1',
      INKNOTE_DEV_SERVER: 'http://127.0.0.1:5173',
    },
  });
  console.log(`[inknote-dev] Electron pid=${electron.pid ?? 'unknown'}`);

  electron.on('error', (error) => {
    console.error('[inknote-dev] Electron failed to start:', error);
    shutdown(1);
  });

  electron.on('exit', (code, signal) => {
    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    if (signal) {
      console.log(`[inknote-dev] Electron stopped by signal ${signal} after ${elapsed}s`);
    } else {
      console.log(`[inknote-dev] Electron exited with code ${code ?? 'unknown'} after ${elapsed}s`);
    }
    console.log(
      '[inknote-dev] If no window appeared, send me: %APPDATA%\\InkNote 墨记\\inknote-startup.log',
    );
    shutdown(code ?? 0);
  });

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));
} catch (error) {
  console.error('[inknote-dev] Development server failed to start:');
  console.error(error);
  await shutdown(1);
}
