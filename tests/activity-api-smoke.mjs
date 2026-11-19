import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-activity-api'),
  port = 3173;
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
let logs = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));
const base = `http://127.0.0.1:${port}/api`;
let token = '';
async function wait() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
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
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const created = (
    await call('/records/fair', {
      method: 'POST',
      json: { id: 'activity_fair', name: 'Activity Fair', city: 'Porto', state: 'Em preparação' },
    })
  ).item;
  await call('/records/fair/activity_fair', {
    method: 'PATCH',
    json: { ...created, city: 'Lisboa', notes: 'Alteração auditada' },
  });
  const all = await call('/audit?limit=50'),
    fair = all.items.filter((x) => x.entity_type === 'fair' && x.entity_id === 'activity_fair');
  if (fair.length < 2) throw new Error('fair audit rows missing');
  const upd = fair.find((x) => x.action === 'update');
  if (!upd) throw new Error('update audit missing');
  if (upd.user_name !== 'Administrador') throw new Error('user name missing from audit');
  if (upd.before_state?.city !== 'Porto' || upd.after_state?.city !== 'Lisboa')
    throw new Error('audit before/after mismatch');
  const q = await call('/audit?entityType=fair&q=activity&limit=10');
  if (!q.items.some((x) => x.entity_id === 'activity_fair')) throw new Error('audit filters failed');
  const none = await call('/audit?entityType=worker&limit=10');
  if (none.items.some((x) => x.entity_type !== 'worker')) throw new Error('entityType filter failed');
  console.log(
    'PASS',
    JSON.stringify({ auditRows: fair.length, userName: true, beforeAfter: true, filters: true }),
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
  }, 350);
}
