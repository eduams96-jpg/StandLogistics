import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-automation'),
  port = 3171;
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
const iso = (n) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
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
  const f = await create('fair', {
    id: 'auto_f1',
    name: 'Automation Fair',
    state: 'Em preparação',
    buildStart: iso(10),
    eventStart: iso(12),
    eventEnd: iso(14),
    dismantleEnd: iso(15),
    isClosed: false,
  });
  const w = await create('worker', {
    id: 'auto_w1',
    name: 'Ana Automation',
    workerType: 'Interno',
    ccNumber: '123',
    ccExpiry: iso(15),
    archived: false,
  });
  await create('fair_team', { id: 'auto_team', fairId: f.id, workerId: w.id });
  await create('travel', {
    id: 'auto_tr',
    fairId: f.id,
    type: 'Voo Ida',
    date: iso(9),
    workerIds: [w.id],
    passengerStatus: { [w.id]: 'Por tratar' },
  });
  await create('task', {
    id: 'auto_task',
    fairId: f.id,
    title: 'Confirmar transporte',
    state: 'Por fazer',
    due: iso(2),
  });
  await create('requirement', {
    id: 'auto_req',
    fairId: f.id,
    title: 'Passe técnico',
    state: 'Por tratar',
    due: iso(-1),
  });
  await create('rfq', { id: 'auto_rfq', fairId: f.id, service: 'Camião', status: 'Aberto', dueDate: iso(3) });
  await create('invoice', {
    id: 'auto_inv',
    fairId: f.id,
    number: 'FT-AUTO',
    status: 'Aguardando',
    amount: 500,
    dueDate: iso(5),
  });
  await create('budget', { id: 'auto_b', fairId: f.id, category: 'Geral', amount: 1000 });
  await create('cost', { id: 'auto_c', fairId: f.id, category: 'Geral', amount: 950, costStage: 'Gasto' });
  const run = await call('/automations/evaluate', { method: 'POST' }),
    events = (await call('/automations/events?status=all')).items,
    types = new Set(events.filter((x) => x.status !== 'resolved').map((x) => x.type));
  const expected = ['document', 'travel', 'accommodation', 'task', 'requirement', 'rfq', 'invoice', 'budget'];
  for (const x of expected)
    if (!types.has(x)) throw new Error('missing automation type ' + x + ' got ' + [...types]);
  const task = events.find((x) => x.entityId === 'auto_task');
  if (!task) throw new Error('task event missing');
  await call('/automations/events/' + encodeURIComponent(task.id) + '/action', {
    method: 'POST',
    json: { action: 'snooze', until: new Date(Date.now() + 864e5).toISOString() },
  });
  let after = (await call('/automations/events?status=all')).items.find((x) => x.id === task.id);
  if (after.status !== 'snoozed') throw new Error('snooze failed');
  await call('/automations/events/' + encodeURIComponent(task.id) + '/action', {
    method: 'POST',
    json: { action: 'resolve' },
  });
  after = (await call('/automations/events?status=all')).items.find((x) => x.id === task.id);
  if (after.status !== 'resolved') throw new Error('resolve failed');
  const status = await call('/automations/status');
  if (status.smtp.configured !== false) throw new Error('SMTP unexpectedly configured');
  console.log(
    'PASS',
    JSON.stringify({
      types: [...types].sort(),
      created: run.created,
      open: status.summary.open,
      snooze: true,
      resolve: true,
      smtpOptional: true,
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
