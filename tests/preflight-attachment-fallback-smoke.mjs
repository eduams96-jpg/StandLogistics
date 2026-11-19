import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-preflight-attachments'),
  port = 4563;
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
let child,
  token = '';
function start() {
  child = spawn(process.execPath, ['app/server.mjs'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
}
async function wait() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) return;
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
  const r = await fetch(`http://127.0.0.1:${port}/api` + p, { ...opt, headers: h });
  const b = await r.json();
  if (!r.ok) throw new Error(`${p} ${r.status}`);
  return b;
}
async function waitExit(proc, ms = 7000) {
  if (proc.exitCode !== null) return proc.exitCode;
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not exit cleanly')), ms);
    proc.once('exit', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}
async function gracefulStop() {
  if (!child || child.exitCode !== null) return;
  const controlFile = path.join(tmp, 'data', 'server-control.json');
  if (fs.existsSync(controlFile)) {
    const c = JSON.parse(fs.readFileSync(controlFile, 'utf8'));
    const r = await fetch(`http://127.0.0.1:${port}/api/system/shutdown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ controlToken: c.controlToken }),
    });
    if (!r.ok) throw new Error(`shutdown endpoint ${r.status}`);
    await waitExit(child);
  } else {
    child.kill('SIGTERM');
    await waitExit(child);
  }
}
try {
  start();
  await wait();
  let txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    email = txt.match(/Email: (.+)/)[1].trim(),
    password = txt.match(/Password: (.+)/)[1].trim();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  await call('/records/fair', { method: 'POST', json: { id: 'recover-fair', name: 'Recover Me' } });
  await call('/attachments', {
    method: 'POST',
    json: {
      entityType: 'fair',
      entityId: 'recover-fair',
      fairId: 'recover-fair',
      fileName: 'fallback.txt',
      dataBase64: Buffer.from('preserved').toString('base64'),
    },
  });
  const healthy = await call('/backup', { method: 'POST', json: {} }),
    broken = await call('/backup', { method: 'POST', json: {} }),
    attachment = (await call('/attachments')).items[0];
  fs.writeFileSync(path.join(broken.folder, 'files', attachment.relative_path), 'corrupted');
  // Windows needs the server to be fully stopped before simulating physical DB corruption.
  await gracefulStop();
  const dbFile = path.join(tmp, 'data', 'stand-logistics.db');
  // Remove SQLite sidecars so the test really exercises backup recovery rather than WAL recovery.
  for (const suffix of ['-wal', '-shm']) fs.rmSync(dbFile + suffix, { force: true });
  fs.writeFileSync(dbFile, Buffer.from('CORRUPTED DATABASE'));
  const pf = spawnSync(process.execPath, ['app/preflight.mjs'], { cwd: root, env, encoding: 'utf8' });
  if (pf.status !== 0) throw new Error('preflight failed ' + pf.stdout + pf.stderr);
  if (!pf.stdout.includes(path.basename(healthy.folder)))
    throw Error('did not choose the older complete backup');
  if (fs.readFileSync(path.join(tmp, 'data', 'files', attachment.relative_path), 'utf8') !== 'preserved')
    throw Error('attachment lost');
  const recDir = path.join(tmp, 'data', 'recovery');
  if (!fs.existsSync(recDir) || !fs.readdirSync(recDir).length) throw new Error('recovery snapshot missing');
  start();
  await wait();
  token = (await call('/auth/login', { method: 'POST', json: { email, password } })).token;
  const fair = await call('/records/fair/recover-fair');
  if (fair.item.name !== 'Recover Me') throw new Error('record not recovered');
  console.log(
    'PASS',
    JSON.stringify({
      autoRecovery: true,
      recordRestored: true,
      recoveryCopy: true,
      windowsSafeShutdown: true,
      corruptNewerBackupSkipped: true,
      attachmentPreserved: true,
    }),
  );
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  try {
    await gracefulStop();
  } catch {
    try {
      child?.kill('SIGTERM');
    } catch {}
  }
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 250);
}
