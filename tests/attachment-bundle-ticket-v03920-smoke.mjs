import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-bundle-ticket-v03920'),
  port = 3191;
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
const base = `http://127.0.0.1:${port}/api`;
async function wait() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error('timeout');
}
async function json(p, opt = {}) {
  const h = {};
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
  return { r, b };
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  let x = await json('/auth/login', { method: 'POST', json: { email, password } });
  token = x.b.token;
  await json('/records/fair', { method: 'POST', json: { id: 'f1', name: 'Ticket Fair' } });
  await json('/attachments', {
    method: 'POST',
    json: {
      entityType: 'fair',
      entityId: 'f1',
      fairId: 'f1',
      category: 'Teste',
      fileName: 'a.txt',
      mimeType: 'text/plain',
      dataBase64: Buffer.from('STREAM-ME').toString('base64'),
    },
  });
  x = await json('/attachments/bundle-ticket', {
    method: 'POST',
    json: { fairId: 'f1', name: 'ticket-bundle.zip' },
  });
  assert.ok(x.r.ok && x.b.ticket);
  const url = base + '/attachments/bundle-download?ticket=' + encodeURIComponent(x.b.ticket);
  let r = await fetch(url);
  assert.ok(r.ok);
  assert.match(r.headers.get('content-type') || '', /application\/zip/);
  const buf = Buffer.from(await r.arrayBuffer());
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  assert.ok(buf.includes(Buffer.from('STREAM-ME')));
  r = await fetch(url);
  assert.equal(r.status, 404, 'ticket must be one-use');
  console.log('PASS', JSON.stringify({ ticketedDownload: true, oneUse: true, streamZip: true }));
} catch (e) {
  console.error('FAIL', e);
  console.error(logs);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 250);
}
