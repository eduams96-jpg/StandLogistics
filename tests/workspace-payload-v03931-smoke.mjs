import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-v03931-payload'),
  port = 3231;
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
const bytes = (x) => Buffer.byteLength(JSON.stringify(x));
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const blob = 'X'.repeat(6000),
    fair = await create('fair', {
      id: 'p31_f',
      name: 'Payload Fair',
      city: 'Porto',
      eventStart: '2027-07-10',
      eventEnd: '2027-07-12',
      notes: blob,
      internalMemo: blob,
    }),
    worker = await create('worker', {
      id: 'p31_w',
      name: 'Payload Worker',
      role: 'Montador',
      phone: '910000000',
      email: 'w@test.local',
      notes: blob,
      privateMemo: blob,
      skills: ['Montagem'],
      certifications: [{ name: 'Alturas', expiry: '2028-01-01' }],
    }),
    supplier = await create('supplier', {
      id: 'p31_s',
      name: 'Payload Supplier',
      categories: ['Hotel'],
      contact: 'Ana',
      phone: '920000000',
      email: 's@test.local',
      notes: blob,
      commercialHistory: blob,
    });
  await create('fair_team', { id: 'p31_t', fairId: fair.id, workerId: worker.id, notes: blob });
  await create('travel', {
    id: 'p31_tr',
    fairId: fair.id,
    workerIds: [worker.id],
    supplierId: supplier.id,
    date: '2027-07-09',
    company: 'Air',
    notes: blob,
  });
  await create('cost', {
    id: 'p31_c',
    fairId: fair.id,
    supplierId: supplier.id,
    amount: 400,
    costStage: 'Gasto',
    notes: blob,
  });
  await create('budget', { id: 'p31_b', fairId: fair.id, category: 'Stand', amount: 999, notes: blob });
  await create('communication_log', {
    id: 'p31_l',
    channel: 'copy',
    recipientName: 'Teste',
    subject: 'Olá',
    createdAt: '2027-01-01',
    notes: blob,
  });
  await create('accommodation', { id: 'p31_a', fairId: fair.id, supplierId: supplier.id, notes: blob });
  await create('truck', { id: 'p31_k', fairId: fair.id, supplierId: supplier.id, notes: blob });
  await create('document', {
    id: 'p31_d',
    workerId: worker.id,
    type: 'Formação',
    expiry: '2028-02-02',
    notes: blob,
  });
  const [workersRaw, teamRaw, fairsRaw, suppliersRaw, costsRaw, travelRaw, staysRaw, trucksRaw] =
    await Promise.all(
      ['worker', 'fair_team', 'fair', 'supplier', 'cost', 'travel', 'accommodation', 'truck'].map((t) =>
        call('/records/' + t + '?archived=all'),
      ),
    );
  const workersWs = await call('/ui/workspace/workers'),
    suppliersWs = await call('/ui/workspace/suppliers'),
    financeWs = await call('/ui/workspace/finance'),
    travelWs = await call('/ui/workspace/travel'),
    commWs = await call('/ui/workspace/communications'),
    templatesWs = await call('/ui/workspace/templates'),
    wp = await call('/ui/workspace/workers/' + worker.id),
    sp = await call('/ui/workspace/suppliers/' + supplier.id);
  const workerLegacy = bytes({ workers: workersRaw.items, team: teamRaw.items, fairs: fairsRaw.items }),
    supplierLegacy = bytes({
      suppliers: suppliersRaw.items,
      costs: costsRaw.items,
      travel: travelRaw.items,
      stays: staysRaw.items,
      trucks: trucksRaw.items,
    }),
    workerCompact = bytes(workersWs),
    supplierCompact = bytes(suppliersWs);
  assert.ok(
    workerCompact < workerLegacy * 0.45,
    `worker workspace not compact enough ${workerCompact}/${workerLegacy}`,
  );
  assert.ok(
    supplierCompact < supplierLegacy * 0.3,
    `supplier workspace not compact enough ${supplierCompact}/${supplierLegacy}`,
  );
  assert.equal(workersWs.workers[0].notes, undefined);
  assert.equal(workersWs.fairs, undefined);
  assert.equal(workersWs.team, undefined);
  assert.equal(workersWs.workers[0].nextFair?.id, fair.id);
  assert.equal(suppliersWs.suppliers[0].notes, undefined);
  assert.ok(suppliersWs.stats[supplier.id]);
  assert.equal(suppliersWs.costs, undefined);
  assert.equal(financeWs.costs[0].notes, undefined);
  assert.equal(financeWs.budgets[0].notes, undefined);
  assert.equal(travelWs.travel[0].notes, undefined);
  assert.equal(commWs.logs[0].notes, undefined);
  assert.equal(templatesWs.workers, undefined);
  assert.equal(wp.worker.notes, blob);
  assert.equal(wp.travels[0].notes, undefined);
  assert.equal(wp.documents[0].notes, undefined);
  assert.equal(sp.supplier.notes, blob);
  assert.equal(sp.recentCosts[0].notes, undefined);
  assert.equal(sp.summary.operationCount, 3);
  assert.equal(sp.summary.spent, 400);
  console.log(
    'PASS',
    JSON.stringify({
      workerLegacy,
      workerCompact,
      workerReduction: Math.round((1 - workerCompact / workerLegacy) * 1000) / 10,
      supplierLegacy,
      supplierCompact,
      supplierReduction: Math.round((1 - supplierCompact / supplierLegacy) * 1000) / 10,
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
