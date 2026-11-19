import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-v03930-workspaces'),
  port = 3230;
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
  const fair = await create('fair', {
      id: 'w30_f1',
      name: 'Workspace Fair',
      state: 'Em curso',
      eventStart: '2027-06-10',
      eventEnd: '2027-06-12',
    }),
    worker = await create('worker', { id: 'w30_w1', name: 'Workspace Worker', archived: false }),
    supplier = await create('supplier', { id: 'w30_s1', name: 'Workspace Supplier', archived: false });
  await create('fair_team', { id: 'w30_t1', fairId: fair.id, workerId: worker.id });
  await create('project', { id: 'w30_p1', fairId: fair.id, projectName: 'Stand A' });
  await create('travel', {
    id: 'w30_tr1',
    fairId: fair.id,
    workerIds: [worker.id],
    supplierId: supplier.id,
    date: '2027-06-09',
  });
  await create('cost', {
    id: 'w30_c1',
    fairId: fair.id,
    supplierId: supplier.id,
    amount: 123,
    costStage: 'Gasto',
  });
  await create('document', { id: 'w30_d1', workerId: worker.id, type: 'Formação', expiry: '2028-01-01' });
  await create('message_template', { id: 'w30_mt1', name: 'Modelo', audience: 'worker' });
  await create('communication_log', { id: 'w30_l1', channel: 'copy', recipientName: 'Teste' });
  await create('template', { id: 'w30_tpl1', name: 'Base', kind: 'fair' });
  await create('app_config', { id: 'main', companyName: 'Workspace Co', country: 'Portugal' });
  const endpoints = [
    'workers',
    'suppliers',
    'capacity',
    'finance',
    'travel',
    'communications',
    'setup',
    'documents',
    'templates',
  ];
  for (const name of endpoints) {
    const r = await call('/ui/workspace/' + name);
    assert.equal(r.ok, true, name);
  }
  const wl = await call('/ui/workspace/workers');
  const wrow = wl.workers.find((x) => x.id === worker.id);
  assert.equal(wrow.nextFair?.id, fair.id, 'lista de Trabalhadores sem nextFair');
  assert.equal('team' in wl, false);
  assert.equal('fairs' in wl, false);
  const cc = await call('/operations/command-center');
  assert.equal(typeof cc.summary.setupFairs, 'number', 'Command Center sem Feiras por configurar');
  const wp = await call('/ui/workspace/workers/' + worker.id);
  assert.equal(wp.worker.id, worker.id);
  assert.equal(wp.team.length, 1);
  assert.equal(wp.travels.length, 1);
  assert.equal(wp.documents.length, 1);
  const sp = await call('/ui/workspace/suppliers/' + supplier.id);
  assert.equal(sp.supplier.id, supplier.id);
  assert.equal(sp.recentCosts.length, 1);
  assert.equal(sp.summary.operationCount, 1);
  assert.equal(sp.summary.spent, 123);
  assert.ok(Array.isArray(sp.quoteHistory));
  const setup = await call('/ui/workspace/setup');
  assert.equal(setup.config.companyName, 'Workspace Co');
  assert.ok(setup.counts.workers >= 1 && setup.counts.suppliers >= 1 && setup.counts.templates >= 1);
  // Arranque do servidor: mostra a base de dados real e, ligado só a 127.0.0.1, não lista endereços de rede (review-round2-v049).
  assert.ok(logs.includes(path.join('data', 'stand-logistics.db')), 'registo sem a base de dados');
  assert.ok(!/Rede:/.test(logs), 'registo lista endereços de rede em 127.0.0.1');
  console.log(
    'PASS',
    JSON.stringify({
      workspaces: endpoints.length,
      workerProfile: true,
      supplierProfile: true,
      setupCompact: true,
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
