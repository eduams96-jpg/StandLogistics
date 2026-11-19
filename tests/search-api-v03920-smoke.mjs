import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-search-v03920'),
  port = 3190;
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
async function call(p, opt = {}) {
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
  let x = await call('/auth/login', { method: 'POST', json: { email, password } });
  token = x.b.token;
  for (let i = 0; i < 80; i++)
    await call('/records/worker', {
      method: 'POST',
      json: {
        name: `Pessoa ${i}`,
        role: i === 42 ? 'Eletricista Alfa' : 'Montador',
        email: `p${i}@example.test`,
      },
    });
  await call('/records/supplier', {
    method: 'POST',
    json: { name: 'Fornecedor Nebulosa', categories: ['Eletricidade'] },
  });
  await call('/records/worker', { method: 'POST', json: { name: 'Oculto Nebulosa', archived: true } });
  const t = performance.now();
  x = await call('/search?q=Nebulosa&types=worker,supplier&limit=20');
  const ms = performance.now() - t;
  assert.ok(x.r.ok, JSON.stringify(x.b));
  assert.ok(x.b.items.some((v) => v.type === 'supplier' && v.item.name === 'Fornecedor Nebulosa'));
  assert.ok(!x.b.items.some((v) => v.item.name === 'Oculto Nebulosa'));
  x = await call('/search?q=Alfa&types=worker&limit=20');
  assert.equal(x.b.items.length, 1);
  assert.equal(x.b.items[0].item.name, 'Pessoa 42');
  x = await call('/search?q=a');
  assert.deepEqual(x.b.items, []);
  console.log(
    'PASS',
    JSON.stringify({
      serverSideSearch: true,
      archivedExcluded: true,
      typedSearch: true,
      latencyMs: Number(ms.toFixed(1)),
    }),
  );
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
