import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-first-run'),
  port = 3188;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_DATA_DIR: path.join(tmp, 'data'),
  STAND_BACKUP_DIR: path.join(tmp, 'backups'),
  STAND_LOGIN_FILE: path.join(tmp, 'PRIMEIRO-LOGIN.txt'),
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
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(base + '/health');
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('timeout');
}
async function raw(p, opt = {}) {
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
try {
  const h = await wait();
  if (!h.bootstrapRequired) throw new Error('health should require bootstrap');
  if (fs.existsSync(env.STAND_LOGIN_FILE)) throw new Error('login file should not be generated');
  let x = await raw('/bootstrap/status');
  if (!x.r.ok || !x.b.requiresSetup) throw new Error('bootstrap status incorrect');
  x = await raw('/bootstrap/complete', {
    method: 'POST',
    json: {
      companyName: 'Empresa Teste LDA',
      country: 'Portugal',
      currency: 'EUR',
      displayName: 'Admin Teste',
      email: 'admin@empresa.test',
      password: 'Password123!',
    },
  });
  if (!x.r.ok || !x.b.token || x.b.user?.email !== 'admin@empresa.test')
    throw new Error('bootstrap failed ' + JSON.stringify(x.b));
  token = x.b.token;
  x = await raw('/bootstrap/status');
  if (!x.r.ok || x.b.requiresSetup) throw new Error('bootstrap still required');
  x = await raw('/auth/me');
  if (!x.r.ok || x.b.user?.role !== 'admin') throw new Error('admin session failed');
  x = await raw('/records/app_config/main');
  if (!x.r.ok || x.b.item?.companyName !== 'Empresa Teste LDA' || x.b.item?.onboardingCompleted !== false)
    throw new Error('bootstrap config missing');
  const duplicate = await raw('/bootstrap/complete', {
    method: 'POST',
    json: { companyName: 'X', displayName: 'X', email: 'x@y.pt', password: 'Password123!' },
  });
  if (duplicate.r.status !== 409) throw new Error('duplicate bootstrap should be blocked');
  console.log(
    'PASS',
    JSON.stringify({
      noHiddenPassword: true,
      explicitAdmin: true,
      companyCreated: true,
      autoLogin: true,
      bootstrapLocked: true,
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
  }, 350);
}
