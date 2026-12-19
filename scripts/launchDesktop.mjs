import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 8787;
const APP_URL = `http://127.0.0.1:${PORT}`;

function isServerUp() {
  return new Promise((resolve) => {
    const req = http.get(`${APP_URL}/api/spotify-open/api/server-time`, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isServerUp()) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function findBrowserAppExecutable() {
  const candidates = [
    path.join(process.env['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.ProgramFiles || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.ProgramFiles || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ].filter(Boolean);

  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function main() {
  let proxyChild = null;
  const alreadyRunning = await isServerUp();

  if (!alreadyRunning) {
    proxyChild = spawn(process.execPath, [path.join(__dirname, 'spotifyProxy.mjs')], {
      cwd: ROOT_DIR,
      stdio: 'ignore',
      detached: false,
    });
    const ready = await waitForServer();
    if (!ready) {
      console.error('Failed to start Viya local server on', APP_URL);
      proxyChild.kill();
      process.exit(1);
    }
  }

  const browserExe = findBrowserAppExecutable();
  if (browserExe) {
    const profileDir = path.join(os.homedir(), 'AppData', 'Local', 'ViyaDesktopProfile');
    const appProc = spawn(
      browserExe,
      [
        `--app=${APP_URL}`,
        `--user-data-dir=${profileDir}`,
        '--window-size=1280,820',
        '--no-first-run',
        '--no-default-browser-check',
      ],
      { stdio: 'ignore' }
    );
    appProc.on('exit', () => {
      if (proxyChild) proxyChild.kill();
      process.exit(0);
    });
  } else {
    console.log(`Viya PC running at ${APP_URL}`);
    spawn('cmd', ['/c', 'start', '', APP_URL], { stdio: 'ignore', detached: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
