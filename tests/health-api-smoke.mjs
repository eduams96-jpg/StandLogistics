import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-health-api'),
  port = 3149;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  STAND_DATA_DIR: path.join(tmp, 'data'),
  STAND_BACKUP_DIR: path.join(tmp, 'backups'),
  STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
  NODE_NO_WARNINGS: '1',
  STAND_TEST_AUTOCREATE_ADMIN: '1',
};
const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));
const base = `http://127.0.0.1:${port}`;
let token = '';
async function wait() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(base + '/api/health');
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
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
  const r = await fetch(base + '/api' + p, { ...opt, headers: h });
  let b = {};
  try {
    b = await r.json();
  } catch {}
  if (!r.ok) throw new Error(`${p}: ${r.status} ${JSON.stringify(b)}`);
  return b;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  await call('/records/fair', {
    method: 'POST',
    json: { id: 'h1', name: 'Health Fair', state: 'Em preparação', isClosed: false },
  });
  const d1 = await call('/diagnostics');
  if (!d1.ok) throw new Error('diagnostics not ok');
  const created = await call('/backup', { method: 'POST' }),
    name = created.folder.split(/[\\/]/).pop();
  const list = await call('/backups');
  if (!list.items.some((x) => x.name === name)) throw new Error('backup list missing');
  await call('/records/fair/h1', { method: 'PATCH', json: { name: 'MUTATED' } });
  const restored = await call('/backup/restore', { method: 'POST', json: { name } });
  if (!restored.ok || !restored.requiresLogin) throw new Error('restore endpoint failed');
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const fair = (await call('/records/fair/h1')).item;
  if (fair.name !== 'Health Fair') throw new Error('restored fair mismatch');
  const d2 = await call('/diagnostics');
  if (!d2.ok) throw new Error('post restore diagnostics failed');
  console.log(
    'PASS',
    JSON.stringify({ diagnostics: true, backupList: true, restoreEndpoint: true, relogin: true }),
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
  }, 200);
}
