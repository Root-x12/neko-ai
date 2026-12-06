'use strict';

// Run only on a disposable Windows CI runner. No provider or model calls.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { DatabaseSync } = require('node:sqlite');
const { setTimeout: delay } = require('node:timers/promises');

const origin = 'http://127.0.0.1:8080';
const title = 'Windows upgrade fixture';
const messages = ['Synthetic saved prompt', 'Synthetic saved reply'];
const settings = { enabled: false, auto_save: false };
const [mode, fixture, runtime] = process.argv.slice(2);

async function api(route, { method = 'GET', cookie, body } = {}) {
  const headers = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(origin + '/api' + route, {
    method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  assert.ok(res.ok, method + ' ' + route + ' returned HTTP ' + res.status);
  return { data: await res.json(), cookie: res.headers.get('set-cookie')?.split(';', 1)[0] };
}

async function verify({ cookie, username, id }) {
  assert.equal((await api('/auth/status')).data.needs_setup, false);
  assert.equal((await api('/auth/me', { cookie })).data.username, username);
  const { data: chat } = await api('/conversations/' + id, { cookie });
  assert.equal(chat.title, title);
  assert.deepEqual(chat.messages.map(({ role, content }) => [role, content]), [
    ['user', messages[0]], ['assistant', messages[1]],
  ]);
  const { data: prefs } = await api('/memory/settings', { cookie });
  assert.equal(prefs.enabled, settings.enabled);
  assert.equal(prefs.auto_save, settings.auto_save);
}

async function seed() {
  const data = path.join(process.env.LOCALAPPDATA, 'Neko AI', 'Data');
  const server = spawn(path.join(runtime, 'neko-ai.exe'), ['--desktop'], {
    cwd: runtime, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, NEKO_DATA_DIR: data, NEKO_WEB_DIR: path.join(runtime, 'web') },
  });
  let output = '';
  server.stderr.on('data', chunk => { output = (output + chunk).slice(-2000); });
  server.stdin.on('error', () => {});
  const exit = new Promise(resolve => {
    server.once('error', error => resolve({ error }));
    server.once('exit', code => resolve({ code }));
  });
  const lines = createInterface({ input: server.stdout });
  const ready = new Promise(resolve => {
    lines.on('line', line => {
      const prefix = 'NEKO_DESKTOP_READY ';
      if (line.startsWith(prefix)) resolve(line.slice(prefix.length));
    });
  });
  try {
    const result = await Promise.race([ready, exit, delay(30000, null, { ref: false })]);
    assert.equal(typeof result, 'string', 'Baseline server did not start: ' + output);
    const { setup_code } = JSON.parse(result);
    assert.ok(setup_code, 'Expected a clean baseline without prior accounts');
    const username = 'upgrade-fixture';
    const { cookie } = await api('/auth/register', {
      method: 'POST', body: { username, password: randomUUID(), setup_code },
    });
    assert.ok(cookie, 'Registration did not set a session cookie');
    const { data: { id } } = await api('/conversations', { method: 'POST', cookie, body: { title } });
    await api('/memory/settings', { method: 'PUT', cookie, body: settings });
    // Insert just the sample messages, so the test never calls an AI provider.
    const db = new DatabaseSync(path.join(data, 'neko.db'));
    try {
      db.exec('PRAGMA busy_timeout=5000');
      const insert = db.prepare('INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?, ?, ?, ?)');
      const now = Math.floor(Date.now() / 1000);
      insert.run(id, 'user', messages[0], now);
      insert.run(id, 'assistant', messages[1], now + 1);
    } finally { db.close(); }
    const saved = { cookie, username, id };
    await verify(saved);
    fs.writeFileSync(fixture, JSON.stringify(saved));
  } finally {
    server.stdin.end('stop\n');
    const result = await Promise.race([exit, delay(15000, null, { ref: false })]);
    lines.close();
    if (!result) server.kill();
    if (result?.code !== 0) throw new Error('Baseline server did not shut down cleanly: ' + output);
  }
}

(async () => {
  assert.equal(process.env.GITHUB_ACTIONS, 'true', 'This fixture is only for GitHub Actions');
  if (mode === 'seed') await seed();
  else if (mode === 'verify') {
    await verify(JSON.parse(fs.readFileSync(fixture, 'utf8')));
    console.log('PASS: existing sign-in session, conversation messages, and memory settings survived the upgrade');
  } else throw new Error('Expected seed or verify');
})().catch(error => { console.error(error); process.exitCode = 1; });
