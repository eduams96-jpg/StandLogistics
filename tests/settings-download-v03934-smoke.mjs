import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-settings-download-v03934'),
  port = 3235;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_TEST_AUTOCREATE_ADMIN: '1',
  STAND_DATA_DIR: path.join(tmp, 'data'),
  STAND_BACKUP_DIR: path.join(tmp, 'backups'),
  STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
};
const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '',
  token = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));
const base = `http://127.0.0.1:${port}/api`,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wait() {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base + '/health')).ok) return;
    } catch {}
    await sleep(75);
  }
  throw new Error('server timeout');
}
async function call(p, opt = {}) {
  const h = { ...(opt.headers || {}) };
  if (token) h.Authorization = `Bearer ${token}`;
  if (opt.json !== undefined) {
    h['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(opt.json);
  }
  const r = await fetch(base + p, { ...opt, headers: h });
  let b = {};
  try {
    b = await r.json();
  } catch {}
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const ws = await call('/ui/workspace/settings');
  for (const k of ['network', 'diagnostics', 'backups', 'smtp', 'system', 'users'])
    assert.ok(k in ws, `settings workspace missing ${k}`);
  assert.ok(Array.isArray(ws.users) && ws.users.length >= 1);
  assert.ok(ws.system?.memory?.rss > 0);
  const bytes = Buffer.alloc(3 * 1024 * 1024 + 137, 0x5a),
    q = new URLSearchParams({
      entityType: 'fair',
      entityId: 'stream-test',
      fileName: 'large.bin',
      mimeType: 'application/octet-stream',
    }),
    up = await fetch(base + '/attachments/raw?' + q, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(bytes.length),
      },
      body: bytes,
    });
  const upBody = await up.json();
  assert.ok(up.ok && upBody.item?.id);
  const ticket = await call(`/attachments/${encodeURIComponent(upBody.item.id)}/download-ticket`, {
    method: 'POST',
  });
  assert.ok(ticket.ticket && ticket.expiresIn === 60);
  const dl = await fetch(base + '/attachments/download?ticket=' + encodeURIComponent(ticket.ticket));
  assert.ok(dl.ok);
  const got = Buffer.from(await dl.arrayBuffer());
  assert.equal(got.length, bytes.length);
  assert.equal(Buffer.compare(got, bytes), 0);
  const reuse = await fetch(base + '/attachments/download?ticket=' + encodeURIComponent(ticket.ticket));
  assert.equal(reuse.status, 404);
  console.log(
    'PASS',
    JSON.stringify({
      settingsWorkspace: true,
      downloadTicket: true,
      streamBytes: bytes.length,
      oneTime: true,
    }),
  );
} catch (e) {
  console.error('FAIL', e);
  console.error(logs.slice(-5000));
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 250);
}
