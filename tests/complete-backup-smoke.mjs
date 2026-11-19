import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  port = 3139,
  testRoot = path.join(root, 'tests', '.tmp-complete-backup-smoke'),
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
try {
  await wait();
  const lf = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = lf.match(/Email: (.+)/)[1].trim(),
    password = lf.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const suffix = Date.now(),
    wid = `backup_worker_${suffix}`,
    fid = `backup_fair_${suffix}`;
  const backup = {
    app: 'Stand Logistics Manager',
    version: '0.20.65',
    kind: 'complete-backup',
    exportedAt: new Date().toISOString(),
    localStorage: {
      standWorkers: [{ id: wid, name: 'Backup Worker' }],
      standFairs: [{ id: fid, name: 'Backup Fair' }],
      standProjects: [],
      standSuppliersV43: [],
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
      standDocuments: [],
      standFairArchivesV38: [],
      standRFQsV60: [],
      standInvoicesV61: [],
    },
    workerFiles: [
      {
        id: `wf_${suffix}`,
        workerId: wid,
        entityType: 'worker',
        entityId: wid,
        name: 'identificacao.txt',
        type: 'text/plain',
        size: 5,
        data: Buffer.from('hello').toString('base64'),
      },
    ],
    fairFiles: [
      {
        id: `ff_${suffix}`,
        fairId: fid,
        name: 'planta.txt',
        type: 'text/plain',
        size: 5,
        data: Buffer.from('world').toString('base64'),
      },
    ],
  };
  const prev = await call('/migration/preview', { method: 'POST', json: backup });
  if (prev.binaryFiles !== 2) throw new Error(`expected 2 binary files, got ${prev.binaryFiles}`);
  const imp = await call('/migration/import', { method: 'POST', json: backup });
  if (imp.imported.attachments !== 2) throw new Error('attachments not imported');
  const files = await call('/attachments');
  const ids = new Set(files.items.map((x) => x.id));
  if (!ids.has(`wf_${suffix}`) || !ids.has(`ff_${suffix}`)) throw new Error('attachment metadata missing');
  console.log(
    'PASS',
    JSON.stringify({ binaryFiles: prev.binaryFiles, attachments: imp.imported.attachments }),
  );
} catch (e) {
  console.error('FAIL', e);
  console.error(logs);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => process.exit(process.exitCode || 0), 200);
}
