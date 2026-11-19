import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-legacy-login-recovery'),
  port = 3189;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const data = path.join(tmp, 'data'),
  backup = path.join(tmp, 'backups'),
  login = path.join(tmp, 'PRIMEIRO-LOGIN.txt');
// Create the exact v0.36.0 virgin-admin shape using the compatibility test mode, then remove the login file.
let env = {
  ...process.env,
  STAND_PORT: '3190',
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_TEST_AUTOCREATE_ADMIN: '1',
  STAND_DATA_DIR: data,
  STAND_BACKUP_DIR: backup,
  STAND_LOGIN_FILE: login,
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
};
let c = spawn(process.execPath, ['app/server.mjs'], { cwd: root, env, stdio: 'ignore' });
for (let i = 0; i < 50 && !fs.existsSync(login); i++) await new Promise((r) => setTimeout(r, 100));
c.kill('SIGTERM');
await new Promise((r) => setTimeout(r, 300));
if (!fs.existsSync(login)) throw new Error('fixture login missing');
fs.rmSync(login, { force: true });
env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_DATA_DIR: data,
  STAND_BACKUP_DIR: backup,
  STAND_LOGIN_FILE: login,
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
};
c = spawn(process.execPath, ['app/server.mjs'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let logs = '';
c.stdout.on('data', (d) => (logs += d));
c.stderr.on('data', (d) => (logs += d));
const base = `http://127.0.0.1:${port}/api`;
async function wait() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(base + '/bootstrap/status');
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('timeout');
}
try {
  const st = await wait();
  if (!st.requiresSetup) throw new Error('legacy generated admin was not reset');
  const r = await fetch(base + '/bootstrap/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      companyName: 'Recuperada LDA',
      displayName: 'Novo Admin',
      email: 'novo@empresa.pt',
      password: 'Password123!',
    }),
  });
  if (!r.ok) throw new Error('bootstrap after recovery failed ' + (await r.text()));
  console.log('PASS', JSON.stringify({ legacyVirginAdminReset: true, missingLoginRecovered: true }));
} catch (e) {
  console.error('FAIL', e);
  console.error(logs);
  process.exitCode = 1;
} finally {
  c.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 350);
}
