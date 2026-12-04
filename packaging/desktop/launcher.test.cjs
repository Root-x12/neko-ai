'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const vm = require('node:vm');
const code = fs.readFileSync(require.resolve('./main.cjs'), 'utf8');
const tick = () => new Promise(setImmediate);

test('desktop shell opens the local UI and supplies the setup code only to its own main frame', async () => {
  const app = new EventEmitter();
  app.enableSandbox = () => {};
  app.setAppUserModelId = () => {};
  app.requestSingleInstanceLock = () => true;
  app.whenReady = () => Promise.resolve();
  app.getPath = () => '/fake/user';
  let quits = 0;
  app.quit = () => { quits++; };
  const frame = { url: 'http://127.0.0.1:8080/' };
  let win;
  class Window extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.webContents = new EventEmitter();
      this.webContents.mainFrame = frame;
      this.webContents.setWindowOpenHandler = (f) => { this.popup = f; };
      this.webContents.session = {
        setPermissionRequestHandler() {},
        setPermissionCheckHandler() {},
      };
      win = this;
    }
    isDestroyed() { return false; }
    loadURL(url) { this.url = url; return Promise.resolve(); }
  }
  const handlers = new Map();
  let options;
  const child = new EventEmitter();
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.exitCode = null;
  child.signalCode = null;
  child.kill = () => { throw new Error('Expected graceful shutdown'); };
  const errors = [];
  vm.runInNewContext(code, {
    require(name) {
      if (name === 'electron') return {
        app, BrowserWindow: Window, ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
        dialog: { showErrorBox: (...args) => errors.push(args) },
      };
      if (name === 'node:child_process') return {
        spawn(binary, args, opts) { assert.match(binary, /neko-ai\.exe$/); assert.equal(args[0], '--desktop'); options = opts; return child; },
      };
      return require(name);
    },
    __dirname, URL, setTimeout, clearTimeout,
    process: { platform: 'win32', resourcesPath: '/app/resources', env: { LOCALAPPDATA: '/fake/local' } },
  });
  await tick();
  child.stdout.write('NEKO_DESKTOP_READY {"setup_code":"FIRST-ONE"}\n');
  await tick();
  assert.equal(options.windowsHide, true);
  assert.equal(options.detached, false);
  assert.equal(win.url, frame.url);
  assert.equal(win.options.webPreferences.sandbox, true);
  assert.equal(win.options.webPreferences.nodeIntegration, false);
  const ipc = handlers.get('neko:setup-code');
  assert.equal(ipc({ sender: win.webContents, senderFrame: frame }), 'FIRST-ONE');
  assert.equal(ipc({ sender: win.webContents, senderFrame: { url: frame.url } }), null);
  assert.equal(ipc({ sender: {}, senderFrame: frame }), null);
  frame.url = 'https://external.invalid';
  assert.equal(ipc({ sender: win.webContents, senderFrame: frame }), null);
  assert.equal(win.popup().action, 'deny');
  app.emit('before-quit', { preventDefault() {} });
  assert.equal(child.stdin.read().toString(), 'stop\n');
  child.emit('exit');
  child.stdout.end();
  child.stderr.end();
  await tick();
  assert.equal(quits, 1);
  assert.equal(errors.length, 0);
});
