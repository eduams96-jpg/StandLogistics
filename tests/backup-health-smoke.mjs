import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-backup-health'),
  port = 3162;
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
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  await call('/records/fair', { method: 'POST', json: { id: 'f1', name: 'Backup Fair' } });
  const data = Buffer.from('backup hash test');
  await call('/attachments', {
    method: 'POST',
    json: {
      entityType: 'fair',
      entityId: 'f1',
      fairId: 'f1',
      fileName: 'test.txt',
      mimeType: 'text/plain',
      dataBase64: data.toString('base64'),
    },
  });
  await call('/backup', { method: 'POST', json: {} });
  let list = await call('/backups');
  const latest = list.items[0],
    v = await call('/backup/verify', { method: 'POST', json: { name: latest.name, hashFiles: true } });
  if (!v.ok) throw new Error('healthy backup failed');
  const attDir = path.join(tmp, 'backups', latest.name, 'files', 'fair', 'f1'),
    file = fs.readdirSync(attDir)[0];
  fs.writeFileSync(path.join(attDir, file), Buffer.from('backup hash TEST'));
  const broken = await call('/backup/verify', {
    method: 'POST',
    json: { name: latest.name, hashFiles: true },
  });
  if (broken.ok || !broken.issues.some((x) => x.kind === 'hash_mismatch' || x.kind === 'size_mismatch'))
    throw new Error('corruption not detected');
  console.log(
    'PASS',
    JSON.stringify({ healthy: true, corruptionDetected: true, issues: broken.issues.map((x) => x.kind) }),
  );
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 300);
}
