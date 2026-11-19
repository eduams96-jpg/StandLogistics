import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-attachment-stream'),
  port = 3233;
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
  token = (await json('/auth/login', { method: 'POST', json: { email, password } })).token;
  await json('/records/fair', { method: 'POST', json: { id: 'stream_fair', name: 'Stream Fair' } });
  const data = Buffer.alloc(2 * 1024 * 1024 + 17, 0x5a),
    q = new URLSearchParams({
      entityType: 'fair',
      entityId: 'stream_fair',
      fairId: 'stream_fair',
      category: 'Teste Stream',
      fileName: 'payload.bin',
      mimeType: 'application/octet-stream',
    }),
    r = await fetch(base + '/attachments/raw?' + q, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
      body: data,
    });
  const b = await r.json();
  assert.equal(r.status, 201);
  assert.equal(b.transport, 'stream');
  assert.equal(b.item.size, data.length);
  assert.equal(b.item.sha256, createHash('sha256').update(data).digest('hex'));
  const dl = await fetch(base + `/attachments/${b.item.id}/download`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
    round = Buffer.from(await dl.arrayBuffer());
  assert.equal(round.length, data.length);
  assert.equal(createHash('sha256').update(round).digest('hex'), b.item.sha256);
  const list = await json('/attachments?entityType=fair&entityId=stream_fair');
  assert.equal(list.items.length, 1);
  console.log('PASS', JSON.stringify({ bytes: data.length, stream: true, hash: true, download: true }));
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
