'use strict';

const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { createInterface } = require('node:readline');

const origin = 'http://127.0.0.1:8080';
const readyPrefix = 'NEKO_DESKTOP_READY ';
let child;
let window;
let setupCode = null;
let quitting = false;

app.enableSandbox();
app.setAppUserModelId('io.github.rootx12.nekoai');
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(start).catch(() => {
    dialog.showErrorBox('Neko AI could not start', 'Close any other app using port 8080, or reinstall Neko AI and try again.');
    app.quit();
  });
}

ipcMain.handle('neko:setup-code', (event) => {
  if (!window || window.isDestroyed() || event.sender !== window.webContents ||
      !event.senderFrame || event.senderFrame !== window.webContents.mainFrame ||
      !isLocal(event.senderFrame.url)) return null;
  return setupCode;
});

// Only an explicit local renderer action may open the fixed developer report form.
// No prompts, response content, keys or attachments are included in the URL.
ipcMain.handle('neko:report-response', async (event) => {
  if (!window || window.isDestroyed() || event.sender !== window.webContents ||
      !event.senderFrame || event.senderFrame !== window.webContents.mainFrame ||
      !isLocal(event.senderFrame.url)) return false;
  try {
    await shell.openExternal('https://github.com/Root-x12/neko-ai/issues/new?title=AI%20response%20report');
    return true;
  } catch { return false; }
});

function isLocal(location) {
  try { return new URL(location).origin === origin; }
  catch { return false; }
}

function waitForServer(process) {
  return new Promise((resolve, reject) => {
    const output = createInterface({ input: process.stdout });
    process.stderr.resume();
    const timeout = setTimeout(() => finish(new Error('Startup timed out')), 30_000);
    function finish(error, value) {
      clearTimeout(timeout);
      output.off('line', onLine);
      if (error) reject(error); else resolve(value);
    }
    function onLine(line) {
      if (!line.startsWith(readyPrefix)) return;
      try {
        const value = JSON.parse(line.slice(readyPrefix.length)).setup_code;
        if (value !== null && (typeof value !== 'string' || !value || value.length > 128)) {
          throw new Error('Unexpected startup response');
        }
        finish(null, value);
      } catch (error) { finish(error); }
    }
    output.on('line', onLine);
    process.once('error', (error) => finish(error));
    process.once('exit', () => finish(new Error('Server stopped')));
  });
}

async function start() {
  const runtime = path.join(process.resourcesPath, 'neko-runtime');
  const binary = path.join(runtime, process.platform === 'win32' ? 'neko-ai.exe' : 'neko-ai');
  const data = process.platform === 'win32' && process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'Neko AI', 'Data')
    : path.join(app.getPath('userData'), 'Data');
  child = spawn(binary, ['--desktop'], {
    cwd: runtime,
    env: { ...process.env, NEKO_DATA_DIR: data, NEKO_WEB_DIR: path.join(runtime, 'web') },
    shell: false, detached: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
  });
  child.stdin.on('error', () => {});
  setupCode = await waitForServer(child);

  window = new BrowserWindow({
    width: 1200, height: 820, minWidth: 560, minHeight: 480, show: false, autoHideMenuBar: true,
    title: 'Neko AI',
    webPreferences: {
      nodeIntegration: false, nodeIntegrationInSubFrames: false, webSecurity: true,
      contextIsolation: true, sandbox: true, webviewTag: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  for (const name of ['will-navigate', 'will-redirect']) {
    contents.on(name, (event, url) => { if (!isLocal(url)) event.preventDefault(); });
  }
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.session.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  contents.session.setPermissionCheckHandler(() => false);
  window.once('ready-to-show', () => { if (window && !window.isDestroyed()) window.show(); });
  window.on('closed', () => { window = undefined; });
  await window.loadURL(origin + '/');
}

function stopServer() {
  const process = child;
  child = undefined;
  setupCode = null;
  if (!process || process.exitCode !== null || process.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      try { process.kill(); } finally { resolve(); }
    }, 2500);
    process.once('exit', () => { clearTimeout(timeout); resolve(); });
    if (!process.stdin.destroyed) process.stdin.end('stop\n');
  });
}

app.on('window-all-closed', () => app.quit());
app.on('before-quit', (event) => {
  if (quitting || !child) return;
  event.preventDefault();
  quitting = true;
  stopServer().finally(() => app.quit());
});
