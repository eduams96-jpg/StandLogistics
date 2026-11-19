import { APP_VERSION, APP_VERSION_TAG } from '../app/version.mjs';
const NEXT_VERSION = APP_VERSION.split('.')
  .map((n, i) => (i === 2 ? Number(n) + 1 : Number(n)))
  .join('.');
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-update-api'),
  port = 3168;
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
  return { r, b };
}
const sha = (b) => createHash('sha256').update(b).digest('hex');
function pkg(version = NEXT_VERSION, tamper = false) {
  const data = Buffer.from('future update fixture');
  return {
    format: 'stand-logistics-update-v1',
    product: 'Stand Logistics',
    version,
    versionTag: version + '-desktop',
    channel: 'stable',
    schemaVersion: 3,
    minVersion: APP_VERSION,
    publishedAt: new Date().toISOString(),
    rollbackSafe: true,
    releaseNotes: ['Teste de pacote'],
    files: [
      {
        path: 'docs/FUTURE-UPDATE.txt',
        size: data.length,
        sha256: tamper ? '0'.repeat(64) : sha(data),
        dataBase64: data.toString('base64'),
      },
    ],
    remove: [],
  };
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  let x = await call('/auth/login', { method: 'POST', json: { email, password } });
  token = x.b.token;
  x = await call('/update/status');
  if (!x.r.ok || x.b.currentVersion !== APP_VERSION) throw new Error('update status/version failed');
  x = await call('/update/stage', {
    method: 'POST',
    json: { fileName: 'StandLogistics_v0.40.3.slupdate', dataBase64: b64(pkg()) },
  });
  if (!x.r.ok || x.b.summary?.version !== NEXT_VERSION)
    throw new Error('valid package stage failed ' + JSON.stringify(x.b));
  x = await call('/update/status');
  if (!x.b.staged || x.b.staged.summary.version !== NEXT_VERSION)
    throw new Error('staged package not visible');
  x = await call('/update/clear', { method: 'POST' });
  if (!x.r.ok) throw new Error('clear failed');
  x = await call('/update/stage', {
    method: 'POST',
    json: { fileName: 'bad.slupdate', dataBase64: b64(pkg(APP_VERSION, true)) },
  });
  if (x.r.ok || x.r.status !== 400) throw new Error('tampered package accepted');
  x = await call('/update/stage', {
    method: 'POST',
    json: { fileName: 'same.slupdate', dataBase64: b64(pkg(APP_VERSION)) },
  });
  if (x.r.ok || x.r.status !== 400) throw new Error('same version accepted');
  x = await call('/users', {
    method: 'POST',
    json: {
      email: 'viewer@update.test',
      displayName: 'Viewer',
      role: 'viewer',
      password: 'ViewerPassword123!',
    },
  });
  if (!x.r.ok) throw new Error('viewer create failed');
  x = await call('/auth/login', {
    method: 'POST',
    json: { email: 'viewer@update.test', password: 'ViewerPassword123!' },
  });
  token = x.b.token;
  x = await call('/update/stage', {
    method: 'POST',
    json: { fileName: 'future.slupdate', dataBase64: b64(pkg()) },
  });
  if (x.r.status !== 403) throw new Error('viewer could stage update');
  console.log(
    'PASS',
    JSON.stringify({
      status: true,
      stage: true,
      hashValidation: true,
      versionValidation: true,
      adminOnly: true,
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
