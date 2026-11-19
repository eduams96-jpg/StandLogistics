import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  port = 3137,
  testRoot = path.join(root, 'tests', '.tmp-smoke'),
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
let out = '';
child.stdout.on('data', (d) => (out += d));
child.stderr.on('data', (d) => (out += d));
const base = `http://127.0.0.1:${port}`;
let token = '';
async function wait() {
  for (let i = 0; i < 60; i++) {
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
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}
try {
  await wait();
  const loginFile = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8');
  const email = loginFile.match(/Email: (.+)/)[1].trim(),
    password = loginFile.match(/Password: (.+)/)[1].trim();
  const l = await call('/auth/login', { method: 'POST', json: { email, password } });
  token = l.token;
  await call('/auth/me');
  const id = 'smoke_fair_' + Date.now();
  await call('/records/fair', {
    method: 'POST',
    json: {
      id,
      name: 'Smoke Fair',
      city: 'Porto',
      state: 'Adjudicado',
      eventStart: '2027-05-01',
      eventEnd: '2027-05-03',
    },
  });
  const f = await call('/records/fair/' + id);
  if (f.item.name !== 'Smoke Fair') throw new Error('fair mismatch');
  await call('/records/project', {
    method: 'POST',
    json: { id: 'smoke_project_' + Date.now(), fairId: id, projectName: 'Stand Teste', client: 'Cliente' },
  });
  const dash = await call('/dashboard');
  if (dash.activeFairs < 1) throw new Error('dashboard failed');
  const data = Buffer.from('hello lite').toString('base64');
  const att = await call('/attachments', {
    method: 'POST',
    json: {
      entityType: 'fair',
      entityId: id,
      fairId: id,
      fileName: 'smoke.txt',
      mimeType: 'text/plain',
      dataBase64: data,
    },
  });
  if (!att.item?.id) throw new Error('attachment failed');
  const pkg = {
    kind: 'migration-package',
    sourceVersion: '0.20.65',
    integrity: { errors: 0, warnings: 0 },
    fileManifest: [],
    data: {
      standFairs: [],
      standProjects: [],
      standWorkers: [],
      standFairTeam: [],
      standTravel20: [],
      standFairAccommodation: [],
      standFairLogistics: [],
      standFairRequirementsV2: [],
      standFairTasks: [],
      standFairBudgets: [],
      standCosts: [],
      standFairContacts: [],
      standFairOccurrences: [],
      standSuppliersV43: [],
      standDocuments: [],
      standFairArchivesV38: [],
      standRFQsV60: [],
      standInvoicesV61: [],
    },
  };
  const prev = await call('/migration/preview', { method: 'POST', json: pkg });
  if (!prev.ok) throw new Error('migration preview failed');
  await call('/backup', { method: 'POST' });
  console.log(
    'PASS',
    JSON.stringify({
      health: true,
      login: true,
      fair: true,
      project: true,
      dashboard: true,
      attachment: true,
      migrationPreview: true,
      backup: true,
    }),
  );
} catch (e) {
  console.error('FAIL', e);
  console.error(out);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => process.exit(process.exitCode || 0), 200);
}
