import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  port = 3138,
  testRoot = path.join(root, 'tests', '.tmp-migration-smoke'),
  env = {
    ...process.env,
    STAND_PORT: String(port),
    STAND_HOST: '127.0.0.1',
    NODE_NO_WARNINGS: '1',
    STAND_TEST_AUTOCREATE_ADMIN: '1',
    STAND_DATA_DIR: path.join(testRoot, 'data'),
    STAND_BACKUP_DIR: path.join(testRoot, 'backups'),
    STAND_LOGIN_FILE: path.join(testRoot, 'PRIMEIRO-LOGIN.txt'),
    STAND_DISABLE_EXTERNAL_BACKUP: '1',
  };
fs.rmSync(testRoot, { recursive: true, force: true });
fs.mkdirSync(testRoot, { recursive: true });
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
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) return;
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
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}
const suffix = Date.now();
const f = `mf_${suffix}`,
  p = `mp_${suffix}`,
  w = `mw_${suffix}`,
  s = `ms_${suffix}`,
  c = `mc_${suffix}`,
  rfq = `mr_${suffix}`,
  inv = `mi_${suffix}`;
const pkg = {
  kind: 'migration-package',
  sourceVersion: '0.20.65',
  exportedAt: new Date().toISOString(),
  integrity: { errors: 0, warnings: 0 },
  fileManifest: [{ id: 'legacy-file' }],
  data: {
    standFairs: [
      {
        id: f,
        name: 'Migration Fair',
        city: 'Madrid',
        state: 'Adjudicado',
        eventStart: '2027-02-01',
        eventEnd: '2027-02-03',
      },
    ],
    standProjects: [{ id: p, fairId: f, projectName: 'Migration Stand', client: 'Client' }],
    standWorkers: [{ id: w, name: 'Migration Worker', company: 'Quality Impact LDA', workerType: 'Interno' }],
    standSuppliersV43: [{ id: s, name: 'Migration Hotel', categories: ['Hotel'] }],
    standFairTeam: [{ id: `team_${suffix}`, fairId: f, workerId: w }],
    standTravel20: [
      {
        id: `tr_${suffix}`,
        fairId: f,
        projectId: p,
        supplierId: s,
        workerIds: [w],
        passengerStatus: { [w]: 'Confirmada / Emitida' },
        type: 'Voo Ida',
        date: '2027-01-31',
      },
    ],
    standFairAccommodation: [
      {
        id: `stay_${suffix}`,
        fairId: f,
        supplierId: s,
        hotel: 'Migration Hotel',
        workerIds: [w],
        checkin: '2027-01-31',
        checkout: '2027-02-04',
      },
    ],
    standFairLogistics: [{ id: `truck_${suffix}`, fairId: f, company: 'Transport' }],
    standFairRequirementsV2: [{ id: `req_${suffix}`, fairId: f, title: 'Credenciais', state: 'Por tratar' }],
    standFairTasks: [{ id: `task_${suffix}`, fairId: f, title: 'Enviar plantas', state: 'Por fazer' }],
    standFairBudgets: [{ id: `bud_${suffix}`, fairId: f, projectId: p, category: 'Hotel', amount: 1000 }],
    standCosts: [
      {
        id: c,
        fairId: f,
        projectId: p,
        supplierId: s,
        category: 'Hotel',
        amount: 900,
        costStage: 'Adjudicado',
      },
    ],
    standFairContacts: [{ id: `ct_${suffix}`, fairId: f, name: 'Organização' }],
    standFairOccurrences: [{ id: `oc_${suffix}`, fairId: f, description: 'Teste' }],
    standDocuments: [{ id: `doc_${suffix}`, workerId: w, type: 'Certificado' }],
    standFairArchivesV38: [],
    standRFQsV60: [
      {
        id: rfq,
        fairId: f,
        projectId: p,
        service: 'Hotel',
        supplierIds: [s],
        quotes: { [s]: { amount: 900 } },
        awardedSupplierId: s,
        costId: c,
        status: 'Adjudicado',
      },
    ],
    standInvoicesV61: [
      {
        id: inv,
        costId: c,
        fairId: f,
        projectId: p,
        supplierId: s,
        number: 'FT-MIG',
        amount: 900,
        status: 'Recebida',
      },
    ],
  },
};
try {
  await wait();
  const lf = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = lf.match(/Email: (.+)/)[1].trim(),
    password = lf.match(/Password: (.+)/)[1].trim();
  const l = await call('/auth/login', { method: 'POST', json: { email, password } });
  token = l.token;
  const prev = await call('/migration/preview', { method: 'POST', json: pkg });
  if (prev.total < 15) throw new Error('preview count too low');
  const imp = await call('/migration/import', { method: 'POST', json: pkg });
  if (!imp.ok) throw new Error('import failed');
  for (const [type, id] of [
    ['fair', f],
    ['project', p],
    ['worker', w],
    ['supplier', s],
    ['cost', c],
    ['rfq', rfq],
    ['invoice', inv],
  ]) {
    const r = await call(`/records/${type}/${id}`);
    if (!r.item) throw new Error(`${type} missing`);
  }
  console.log('PASS', JSON.stringify({ preview: prev.total, imported: imp.imported }));
} catch (e) {
  console.error('FAIL', e);
  console.error(logs);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => process.exit(process.exitCode || 0), 200);
}
