// A thin launcher for the difit multi-PR server. It holds no difit code: it attaches to the
// server that runs (found through server.json and /api/server-info), or starts one from a
// local clone with `difit serve --background`, and shows its pages in a window.
// The server belongs to difit: quitting the app never stops it (difit stop does).
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron';

import { errorInfo, errorPageHtml } from './lib/errors.js';
import {
  classifyProbe,
  decideLaunch,
  isDifitMultiServer,
  isProcessAlive,
  parseServeOutput,
  probeErrorCode,
} from './lib/launch.js';
import { allowedOrigins, linkTarget } from './lib/links.js';
import { serverEnv, serverPath } from './lib/path-env.js';
import { recoveredUrl, sessionPageState } from './lib/recovery.js';
import { checkRepo, REPO_CONFIG_FILE, resolveRepoDir } from './lib/repo.js';
import { parseServerState, serverOrigin, serverStatePath } from './lib/server-state.js';
import { closeAction, healthStep } from './lib/window.js';

const NAME = 'difit';
const here = path.dirname(fileURLToPath(import.meta.url));
const SERVE_ENTRY = path.join(here, 'serve-entry.js');
const env = process.env;

const PROBE_TIMEOUT_MS = 2000;
const PROBE_MAX_BYTES = 1024 * 1024;
const START_TIMEOUT_MS = 30_000;
const LOGIN_SHELL_TIMEOUT_MS = 5000;
const HEALTH_INTERVAL_MS = 5000;
const RESTORE_WAIT_MS = 15_000;
const RESTORE_POLL_MS = 500;

// For checking the app: they change nothing unless set.
const HIDDEN = env.DIFIT_APP_HIDDEN === '1';
const OPEN_LOG = env.DIFIT_APP_OPEN_LOG || '';
const DEBUG_PORT = env.DIFIT_APP_DEBUG_PORT || '';

app.setName(NAME);
app.setPath('userData', env.DIFIT_APP_USER_DATA || path.join(app.getPath('appData'), NAME));
if (DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', DEBUG_PORT);
}

let win = null;
let currentOrigin = null; // the server the window shows; null while it shows an error
let lastUrl = ''; // the last page of the server, to come back to
let showingError = false;
let recovering = null;
let quitting = false;
let health = { failures: 0 };

const readText = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
};
const isDirectory = (dir) => {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
};
const isFile = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

// GET /api/server-info: { status, body } or { error: code }
function probe(origin) {
  return new Promise((resolve) => {
    const request = http.get(
      `${origin}/api/server-info`,
      { agent: false, timeout: PROBE_TIMEOUT_MS },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > PROBE_MAX_BYTES) {
            request.destroy(Object.assign(new Error('too large'), { code: 'TOO_LARGE' }));
          } else {
            chunks.push(chunk);
          }
        });
        response.on('end', () =>
          resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString('utf8') }),
        );
        response.on('error', (error) => resolve({ error: probeErrorCode(error) }));
      },
    );
    request.on('timeout', () =>
      request.destroy(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })),
    );
    request.on('error', (error) => resolve({ error: probeErrorCode(error) }));
  });
}

// GET /api/sessions: its `sessions`, or undefined when the read did not work.
function readSessions(origin) {
  return new Promise((resolve) => {
    const request = http.get(
      `${origin}/api/sessions`,
      { agent: false, timeout: PROBE_TIMEOUT_MS },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > PROBE_MAX_BYTES) {
            request.destroy();
          } else {
            chunks.push(chunk);
          }
        });
        response.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')).sessions);
          } catch {
            resolve(undefined);
          }
        });
        response.on('error', () => resolve(undefined));
      },
    );
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve(undefined));
  });
}

// The page to come back to: the one that was open, or the list when it is a PR page whose
// session does not come back (it waits for the restore of the server's PRs for a while).
async function pageAfterRestart(origin) {
  const deadline = Date.now() + RESTORE_WAIT_MS;
  for (;;) {
    const state = sessionPageState(lastUrl, await readSessions(origin));
    if (state === 'none' || state === 'open') {
      return recoveredUrl(lastUrl, origin);
    }
    if (state === 'gone' || Date.now() >= deadline) {
      return `${origin}/`;
    }
    await new Promise((resolve) => setTimeout(resolve, RESTORE_POLL_MS));
  }
}

// Reads server.json and asks its port: attach, start, or an error to show.
async function lookup() {
  const raw = readText(serverStatePath({ env, home: os.homedir() }));
  const state = raw === undefined ? null : parseServerState(raw);
  if (!state) {
    return decideLaunch({ state: null, probe: undefined, pidMatches: false });
  }
  const answer = await probe(serverOrigin(state));
  const kind = classifyProbe(answer);
  let pidMatches = false;
  if (kind === 'difit-multi') {
    try {
      pidMatches = isDifitMultiServer(JSON.parse(answer.body), state.pid);
    } catch {
      pidMatches = false;
    }
  }
  return decideLaunch({ state, probe: kind, pidMatches, pidAlive: isProcessAlive(state.pid) });
}

// What a Dock-launched app does not have: the PATH the login shell sets up.
function loginShellPath() {
  return new Promise((resolve) => {
    execFile(
      env.SHELL || '/bin/zsh',
      ['-lc', 'printf %s "$PATH"'],
      { timeout: LOGIN_SHELL_TIMEOUT_MS, env },
      (error, stdout) => resolve(error ? '' : stdout),
    );
  });
}

// `difit serve --background --no-open` of the clone, run as Node by the Electron binary
// (ELECTRON_RUN_AS_NODE, in the child's env only) through serve-entry.js. The server it leaves is detached from
// the app: it has its own life.
async function startServer() {
  const dir = resolveRepoDir({
    env,
    configRaw: readText(path.join(here, '..', REPO_CONFIG_FILE)),
  });
  const repo = checkRepo({ dir, isDirectory, isFile });
  if (!repo.ok) {
    return { error: errorInfo(repo.key, repo) };
  }
  const searchPath = serverPath({
    pathEnv: env.PATH,
    shellPath: await loginShellPath(),
    ghBin: env.GH_BIN,
  });
  const result = await new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    const child = spawn(process.execPath, [SERVE_ENTRY, 'serve', '--background', '--no-open'], {
      cwd: dir,
      env: serverEnv({ env, path: searchPath, cli: repo.cli }),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timer = setTimeout(() => {
      child.kill();
      resolve({ stdout, stderr: `${stderr}\nTimed out after ${START_TIMEOUT_MS / 1000} s` });
    }, START_TIMEOUT_MS);
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ stdout, stderr: error.message });
    });
    child.on('close', () => {
      clearTimeout(timer);
      resolve({ stdout, stderr });
    });
  });
  const started = parseServeOutput(result.stdout);
  if (started) {
    return { origin: new URL(started.url).origin };
  }
  // Another start may have won in the meantime: the server of server.json then is the one.
  const other = await lookup();
  if (other.action === 'attach') {
    return { origin: other.origin };
  }
  return { error: errorInfo('start-failed', { detail: result.stderr.trim() }) };
}

// { origin } of a server that answers, or { error } to show.
async function ensureServer() {
  const decision = await lookup();
  if (decision.action === 'attach') {
    return { origin: decision.origin };
  }
  if (decision.action === 'error') {
    return { error: errorInfo(decision.key, decision) };
  }
  return startServer();
}

function openOutside(url) {
  if (linkTarget(url, currentOrigin ? allowedOrigins(currentOrigin) : []) !== 'external') {
    return;
  }
  if (OPEN_LOG) {
    fs.appendFileSync(OPEN_LOG, `${url}\n`);
  } else {
    void shell.openExternal(url);
  }
}

function showError(info) {
  showingError = true;
  currentOrigin = null;
  void win
    ?.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errorPageHtml(info))}`)
    .catch(() => {});
}

// Starts or finds the server, and shows its page: the one that was open, if there was one.
function recover() {
  recovering ??= (async () => {
    const result = await ensureServer();
    if (result.error) {
      showError(result.error);
      return;
    }
    showingError = false;
    currentOrigin = result.origin;
    health = { failures: 0 };
    await win?.loadURL(await pageAfterRestart(result.origin)).catch(() => {});
  })().finally(() => {
    recovering = null;
  });
  return recovering;
}

async function isHealthy() {
  return currentOrigin !== null && classifyProbe(await probe(currentOrigin)) === 'difit-multi';
}

function reveal() {
  if (!HIDDEN) {
    win.show();
    win.focus();
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    title: NAME,
    show: !HIDDEN,
    backgroundColor: '#0d1117',
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  const contents = win.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  const keepInside = (event, url) => {
    if (linkTarget(url, currentOrigin ? allowedOrigins(currentOrigin) : []) === 'internal') {
      return;
    }
    event.preventDefault();
    openOutside(url);
  };
  contents.on('will-navigate', keepInside);
  contents.on('will-redirect', keepInside);
  const remember = (_event, url) => {
    if (currentOrigin && linkTarget(url, allowedOrigins(currentOrigin)) === 'internal') {
      lastUrl = url;
    }
  };
  contents.on('did-navigate', remember);
  contents.on('did-navigate-in-page', remember);
  // The server went away under the window (difit stop, a crash): bring it back.
  contents.on('did-fail-load', (_event, code, _description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3 && !showingError) {
      void recover();
    }
  });
  // Closing hides the window, and the app stays in the Dock; quitting closes it.
  win.on('close', (event) => {
    if (closeAction({ quitting }) === 'hide') {
      event.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => {
    win = null;
  });
}

function buildMenu() {
  const reload = () => {
    if (showingError) {
      void recover();
    } else {
      win?.webContents.reload();
    }
  };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'appMenu' },
      // fileMenu holds Close Window (Cmd+W), which hides the window.
      { role: 'fileMenu' },
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [
          {
            label: 'PR List',
            accelerator: 'CmdOrCtrl+Shift+L',
            click: () => {
              if (currentOrigin && !showingError) {
                void win?.loadURL(`${currentOrigin}/`).catch(() => {});
              } else {
                void recover();
              }
            },
          },
          { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: reload },
          {
            label: 'Reconnect or Restart the Server',
            accelerator: 'CmdOrCtrl+Shift+R',
            click: () => void recover(),
          },
          { role: 'togglefullscreen' },
        ],
      },
      { role: 'windowMenu' },
    ]),
  );
}

// While the window is shown, a server that stops answering twice in a row is started again.
function watchHealth() {
  setInterval(async () => {
    if (!win || !win.isVisible() || showingError || recovering || currentOrigin === null) {
      return;
    }
    const step = healthStep(health, await isHealthy());
    health = { failures: step.failures };
    if (step.restart) {
      health = { failures: 0 };
      void recover();
    }
  }, HEALTH_INTERVAL_MS);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) {
        win.restore();
      }
      reveal();
    }
  });
  // The window is hidden, not closed, so this is only reached on quit.
  app.on('window-all-closed', () => {});
  // Quitting the app does not touch the server: it keeps running, and difit stop ends it.
  app.on('before-quit', () => {
    quitting = true;
  });
  app.on('activate', async () => {
    if (!win) {
      createWindow();
    }
    reveal();
    if (showingError || !(await isHealthy())) {
      await recover();
    }
  });
  ipcMain.handle('difit:retry', () => recover());
  void app.whenReady().then(() => {
    if (!app.isPackaged && app.dock) {
      app.dock.setIcon(path.join(here, '..', 'assets', 'icon.png'));
    }
    buildMenu();
    createWindow();
    void recover();
    watchHealth();
  });
}
