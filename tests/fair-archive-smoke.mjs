import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..'),
  port = 3147,
  tmp = path.join(root, 'tests', '.tmp-fair-archive');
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
  const b = await r.json();
  if (!r.ok) throw new Error(`${p}: ${r.status} ${JSON.stringify(b)}`);
  return b;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const fair = {
    id: 'fa1',
    name: 'Archive Smoke',
    state: 'Em preparação',
    eventStart: '2027-06-01',
    eventEnd: '2027-06-03',
    isClosed: false,
  };
  await call('/records/fair', { method: 'POST', json: fair });
  await call('/records/project', {
    method: 'POST',
    json: { id: 'pr1', fairId: 'fa1', projectName: 'Stand Smoke' },
  });
  await call('/records/budget', { method: 'POST', json: { id: 'bu1', fairId: 'fa1', amount: 1000 } });
  await call('/records/cost', {
    method: 'POST',
    json: { id: 'co1', fairId: 'fa1', amount: 800, costStage: 'Gasto' },
  });
  const snapshot = {
    fair,
    projects: [{ id: 'pr1', fairId: 'fa1', projectName: 'Stand Smoke' }],
    budgets: [{ id: 'bu1', fairId: 'fa1', amount: 1000 }],
    costs: [{ id: 'co1', fairId: 'fa1', amount: 800, costStage: 'Gasto' }],
  };
  await call('/records/fair_archive', {
    method: 'POST',
    json: {
      id: 'ar1',
      fairId: 'fa1',
      closedAt: new Date().toISOString(),
      snapshot,
      finalSummary: { projects: 1, budget: 1000, committed: 800, spent: 800 },
    },
  });
  await call('/records/fair/fa1', { method: 'PATCH', json: { ...fair, state: 'Concluída', isClosed: true } });
  const archive = (await call('/records/fair_archive/ar1')).item,
    closed = (await call('/records/fair/fa1')).item;
  if (!archive.snapshot?.projects?.length || !closed.isClosed) throw new Error('archive close failed');
  await call('/records/fair/fa1', {
    method: 'PATCH',
    json: { ...closed, state: 'Em preparação', isClosed: false },
  });
  const reopened = (await call('/records/fair/fa1')).item;
  if (reopened.isClosed) throw new Error('reopen failed');
  console.log(
    'PASS',
    JSON.stringify({ snapshot: true, close: true, reopen: true, summary: archive.finalSummary }),
  );
} catch (e) {
  console.error('FAIL', e);
  console.error(logs);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => process.exit(process.exitCode || 0), 200);
}
