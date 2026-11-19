import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-mig-audit'),
  port = 3161;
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
async function wait() {
  for (let i = 0; i < 80; i++) {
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
  const b = await r.json();
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}
const pkg = {
  kind: 'migration-package',
  sourceVersion: '0.20.65-real-audit-test',
  integrity: { errors: 0, warnings: 0 },
  fileManifest: [],
  data: {
    standFairs: [{ id: 'f1', name: 'Fair' }],
    standProjects: [{ id: 'p1', fairId: 'f1', projectName: 'Stand' }],
    standWorkers: [{ id: 'w1', name: 'Ana' }],
    standFairTeam: [{ id: 't1', fairId: 'f1', workerId: 'w1' }],
    standTravel20: [],
    standFairAccommodation: [],
    standFairLogistics: [],
    standFairRequirementsV2: [],
    standFairTasks: [],
    standFairBudgets: [{ id: 'b1', fairId: 'f1', amount: 1000 }],
    standCosts: [{ id: 'c1', fairId: 'f1', amount: 900, costStage: 'Gasto' }],
    standFairContacts: [],
    standFairOccurrences: [],
    standSuppliersV43: [],
    standDocuments: [],
    standFairArchivesV38: [],
    standRFQsV60: [],
    standInvoicesV61: [],
  },
};
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const imp = await call('/migration/import', { method: 'POST', json: pkg });
  if (!imp.audit?.ok) throw new Error('audit should pass');
  await call('/records/worker/w1', { method: 'PATCH', json: { name: 'Ana ALTERADA' } });
  const audit = await call('/migration/audit', { method: 'POST', json: pkg });
  if (audit.ok || audit.mismatched.length !== 1) throw new Error('audit should detect mismatch');
  console.log(
    'PASS',
    JSON.stringify({
      initial: true,
      detectedMismatch: audit.mismatched.length,
      finance: audit.finance.difference,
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
  }, 300);
}
