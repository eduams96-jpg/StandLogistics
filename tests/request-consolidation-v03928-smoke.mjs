import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createOperationalRuntime } from '../public/modules/operational-runtime.js';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-v03928-requests'),
  port = 3228;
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
      id: 'rq_f1',
      name: 'Feira Request Test',
      state: 'Em preparação',
      eventStart: '2027-06-01',
      eventEnd: '2027-06-03',
    }),
    worker = await create('worker', { id: 'rq_w1', name: 'Pessoa Teste', archived: false }),
    supplier = await create('supplier', { id: 'rq_s1', name: 'Fornecedor Teste', archived: false });
  await create('fair_team', { id: 'rq_tm1', fairId: fair.id, workerId: worker.id });
  await create('project', { id: 'rq_p1', fairId: fair.id, projectName: 'Stand 1' });
  await create('budget', { id: 'rq_b1', fairId: fair.id, category: 'Transporte', amount: 1000 });
  await create('cost', {
    id: 'rq_c1',
    fairId: fair.id,
    supplierId: supplier.id,
    category: 'Transporte',
    amount: 600,
    costStage: 'Adjudicado',
  });
  await create('rfq', {
    id: 'rq_r1',
    fairId: fair.id,
    service: 'Transporte',
    supplierIds: [supplier.id],
    quotes: { [supplier.id]: { amount: 600, receivedAt: '2027-05-01' } },
    awardedSupplierId: supplier.id,
    awardedAmount: 600,
    status: 'Adjudicado',
  });
  await create('invoice', {
    id: 'rq_i1',
    fairId: fair.id,
    costId: 'rq_c1',
    supplierId: supplier.id,
    amount: 600,
    status: 'Recebida',
  });
  await call('/attachments', {
    method: 'POST',
    json: {
      entityType: 'fair',
      entityId: fair.id,
      fairId: fair.id,
      fileName: 'workspace.txt',
      mimeType: 'text/plain',
      dataBase64: Buffer.from('workspace').toString('base64'),
    },
  });
  const snap = await call('/operations/snapshot');
  assert.equal(
    snap.fairs.some((x) => x.id === fair.id),
    true,
  );
  assert.equal(
    snap.team.some((x) => x.workerId === worker.id),
    true,
  );
  assert.ok(Array.isArray(snap.availability));
  const full = await call(`/fairs/${fair.id}/workspace`);
  assert.equal(full.mode, 'full');
  assert.equal(full.fair.id, fair.id);
  assert.equal(full.project.length, 1);
  assert.equal(full.fair_team.length, 1);
  assert.equal(full.files.length, 1);
  assert.ok(Array.isArray(full.allFairs) && Array.isArray(full.allTeam) && Array.isArray(full.availability));
  const aux = await call(`/fairs/${fair.id}/workspace?base=ops`);
  assert.equal(aux.mode, 'ops');
  assert.equal(aux.fair.id, fair.id);
  assert.equal(aux.files.length, 1);
  assert.equal('workers' in aux, false);
  assert.equal('allTeam' in aux, false);
  const procurement = await call('/procurement/workspace');
  assert.equal(procurement.rfqs.length, 1);
  assert.equal(procurement.invoices.length, 1);
  assert.equal(procurement.overview.totals.planned, 1000);
  assert.equal(procurement.overview.totals.awarded, 600);
  assert.equal(procurement.overview.totals.invoiced, 600);
  let apiCalls = 0,
    recordCalls = 0;
  const runtime = createOperationalRuntime({
    api: async (path) => {
      apiCalls++;
      assert.equal(path, '/operations/snapshot');
      return snap;
    },
    records: async () => {
      recordCalls++;
      return [];
    },
  });
  await runtime.loadOpsData();
  await runtime.loadOpsData();
  assert.equal(apiCalls, 1);
  assert.equal(recordCalls, 0);
  runtime.invalidate();
  await runtime.loadOpsData();
  assert.equal(apiCalls, 2);
  // A ficha pede ?base=ops com o retrato quente: ui-domain-lazy-v03923. O Dinheiro pede /procurement/workspace: e2e page-requests.
  console.log(
    'PASS',
    JSON.stringify({
      operationalHttpRequests: 1,
      procurementInitialRequests: 1,
      fairWorkspaceRequests: 1,
      hotFairWorkspace: 'aux',
      dataPreserved: true,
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
