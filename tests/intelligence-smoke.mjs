import { APP_VERSION, APP_VERSION_TAG } from '../app/version.mjs';
const NEXT_VERSION = APP_VERSION.split('.')
  .map((n, i) => (i === 2 ? Number(n) + 1 : Number(n)))
  .join('.');
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-intelligence'),
  port = 3175;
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
const iso = (year, month, day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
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
async function create(type, data) {
  return (await call('/records/' + type, { method: 'POST', json: data })).item;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  await create('fair', {
    id: 'hist1',
    name: 'Histórica 2025',
    city: 'Madrid',
    country: 'Espanha',
    state: 'Concluída',
    eventStart: iso(2025, 4, 10),
    eventEnd: iso(2025, 4, 12),
    isClosed: true,
  });
  await create('project', { id: 'hp1', fairId: 'hist1', projectName: 'Stand A', client: 'Cliente A' });
  await create('budget', { id: 'hb1', fairId: 'hist1', category: 'Hotel', amount: 3000 });
  await create('cost', {
    id: 'hc1',
    fairId: 'hist1',
    category: 'Hotel',
    amount: 2400,
    costStage: 'Gasto',
    date: iso(2025, 4, 10),
  });
  await create('fair', {
    id: 'f26',
    name: 'Expo 2026',
    city: 'Paris',
    country: 'França',
    state: 'Em preparação',
    eventStart: iso(2026, 11, 10),
    eventEnd: iso(2026, 11, 12),
    isClosed: false,
  });
  await create('project', { id: 'p26', fairId: 'f26', projectName: 'Stand 2026', client: 'Cliente B' });
  await create('budget', { id: 'b26', fairId: 'f26', category: 'Hotel', amount: 2000 });
  await create('cost', {
    id: 'c26',
    fairId: 'f26',
    category: 'Hotel',
    amount: 1500,
    costStage: 'Gasto',
    date: iso(2026, 9, 1),
  });
  await create('worker', { id: 'w1', name: 'Ana Teste', role: '', workerType: 'Interno', archived: false });
  await create('worker', {
    id: 'w2',
    name: 'Ana Teste',
    role: 'Montadora',
    workerType: 'Interno',
    archived: false,
  });
  await create('fair_team', { id: 'tm1', fairId: 'f26', workerId: 'w1' });
  const health = await call('/data-health');
  if (health.score >= 100) throw new Error('health score should detect issues');
  if (!health.issues.some((x) => x.code === 'duplicate-worker-name'))
    throw new Error('duplicate worker not detected');
  if (!health.issues.some((x) => x.code === 'worker-no-contact'))
    throw new Error('worker completeness not detected');
  const an = await call('/analytics?year=2026');
  if (an.year !== '2026') throw new Error('wrong analytics year');
  if (an.totals.spent !== 1500) throw new Error('wrong spent total ' + an.totals.spent);
  if (!an.categories.some((x) => x.name === 'Hotel')) throw new Error('category analytics missing');
  if (!Array.isArray(an.forecasts)) throw new Error('forecast missing');
  const status = await call('/system/status');
  if (status.version !== APP_VERSION_TAG) throw new Error('wrong version');
  if ((status.schema?.current || 0) < 3) throw new Error('schema migrations missing');
  console.log(
    'PASS',
    JSON.stringify({
      healthScore: health.score,
      healthIssues: health.total,
      analyticsYear: an.year,
      spent: an.totals.spent,
      schema: status.schema.current,
      forecasts: an.forecasts.length,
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
  }, 350);
}
