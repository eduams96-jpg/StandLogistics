import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-long-session-v03933'),
  port = 3234;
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
async function cycle(n = 1) {
  const paths = [
    '/ui/workspace/workers',
    '/ui/workspace/suppliers',
    '/ui/workspace/capacity',
    '/ui/workspace/finance',
    '/ui/workspace/travel',
    '/ui/workspace/documents',
    '/ui/workspace/templates',
    '/operations/today?limit=40&days=7',
  ];
  for (let i = 0; i < n; i++) for (const p of paths) await call(p);
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  for (let i = 0; i < 80; i++)
    await call('/records/worker', {
      method: 'POST',
      json: {
        id: `w${i}`,
        name: `Trabalhador ${i}`,
        role: i % 3 === 0 ? 'Montador' : 'Técnico',
        company: 'Stand',
        notes: 'x'.repeat(400),
      },
    });
  for (let i = 0; i < 24; i++)
    await call('/records/supplier', {
      method: 'POST',
      json: { id: `s${i}`, name: `Fornecedor ${i}`, categories: ['Logística'], notes: 'y'.repeat(400) },
    });
  for (let i = 0; i < 16; i++)
    await call('/records/fair', {
      method: 'POST',
      json: {
        id: `f${i}`,
        name: `Feira ${i}`,
        eventStart: `2026-10-${String((i % 20) + 1).padStart(2, '0')}`,
        eventEnd: `2026-10-${String((i % 20) + 2).padStart(2, '0')}`,
        city: 'Lisboa',
      },
    });
  await cycle(8);
  await sleep(100);
  const before = (await call('/system/status')).memory;
  await cycle(35);
  await sleep(150);
  const after = (await call('/system/status')).memory;
  const heapGrowth = after.heapUsed - before.heapUsed,
    rssGrowth = after.rss - before.rss;
  // Generous budgets: catches unbounded session growth without flaking on allocator noise.
  assert.ok(heapGrowth < 24 * 1024 * 1024, `heap grew too much: ${heapGrowth}`);
  assert.ok(rssGrowth < 64 * 1024 * 1024, `rss grew too much: ${rssGrowth}`);
  assert.ok(after.heapUsed < 96 * 1024 * 1024, `heap absolute budget exceeded: ${after.heapUsed}`);
  console.log(
    'PASS',
    JSON.stringify({
      requests: 35 * 8,
      warmupRequests: 8 * 8,
      heapBefore: before.heapUsed,
      heapAfter: after.heapUsed,
      heapGrowth,
      rssBefore: before.rss,
      rssAfter: after.rss,
      rssGrowth,
    }),
  );
} catch (e) {
  console.error('FAIL', e);
  console.error(logs.slice(-5000));
  process.exitCode = 1;
} finally {
  const stopped =
    child.exitCode !== null ? Promise.resolve() : new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  await stopped;
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
