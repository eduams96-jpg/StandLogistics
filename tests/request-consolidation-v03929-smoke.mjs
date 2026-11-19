import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-v03929-requests'),
  port = 3229;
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
  throw new Error('server timeout');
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
async function create(type, item) {
  return (await call('/records/' + type, { method: 'POST', json: item })).item;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const now = new Date(),
    iso = (d) => d.toISOString().slice(0, 10),
    fair = await create('fair', {
      id: 'b29_f1',
      name: 'Batch 29',
      state: 'Em curso',
      eventStart: iso(new Date(now.getTime() - 864e5)),
      eventEnd: iso(new Date(now.getTime() + 864e5)),
    }),
    worker = await create('worker', { id: 'b29_w1', name: 'Worker 29', archived: false });
  await create('fair_team', { id: 'b29_t1', fairId: fair.id, workerId: worker.id });
  await create('task', {
    id: 'b29_task',
    fairId: fair.id,
    title: 'Ponto aberto',
    due: iso(now),
    state: 'Por fazer',
  });
  const today = await call('/operations/today?limit=50&days=7');
  assert.ok(
    today.command &&
      today.automation &&
      Array.isArray(today.agenda) &&
      Array.isArray(today.activeToday) &&
      today.stats,
  );
  assert.ok(today.activeToday.some((x) => String(x.fairId) === fair.id));
  assert.ok(today.stats.openPoints >= 1);
  const tf = today.activeToday.find((x) => String(x.fairId) === fair.id);
  assert.equal(typeof tf.capaDone, 'number', 'Hoje sem progresso da Capa');
  assert.equal(typeof tf.capaTotal, 'number');
  const inbox = await call('/data/inbox');
  assert.ok(inbox.health && Array.isArray(inbox.files) && Array.isArray(inbox.migrations));
  const free = await create('project', { id: 'b29_free', fairId: fair.id, projectName: 'Sem dependências' }),
    blocked = await create('project', { id: 'b29_block', fairId: fair.id, projectName: 'Com custo' });
  await create('cost', {
    id: 'b29_cost',
    fairId: fair.id,
    projectId: blocked.id,
    amount: 20,
    category: 'Teste',
  });
  const del = await call('/projects/bulk-delete-safe', {
    method: 'POST',
    json: { ids: [free.id, blocked.id] },
  });
  assert.deepEqual(del.deleted, [free.id]);
  assert.equal(del.blocked.length, 1);
  assert.equal(del.blocked[0].id, blocked.id);
  assert.equal(del.blocked[0].dependencies, 1);
  const remaining = (await call('/records/project?archived=all')).items;
  assert.ok(!remaining.some((x) => x.id === free.id));
  assert.ok(remaining.some((x) => x.id === blocked.id));
  console.log(
    'PASS',
    JSON.stringify({
      todayWorkspace: true,
      dataInbox: true,
      safeDelete: true,
      deleted: del.deleted.length,
      blocked: del.blocked.length,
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
