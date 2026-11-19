import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-desktop-local-auth'),
  port = 3192;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const data = path.join(tmp, 'data'),
  backups = path.join(tmp, 'backups'),
  login = path.join(tmp, 'PRIMEIRO-LOGIN.txt');
const env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_DESKTOP: '1',
  STAND_DATA_DIR: data,
  STAND_BACKUP_DIR: backups,
  STAND_LOGIN_FILE: login,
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
  const h = { ...(opt.headers || {}) };
  if (opt.token) h.Authorization = `Bearer ${opt.token}`;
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
  const health = await wait();
  if (health.authMode !== 'desktop-local' || health.bootstrapRequired !== true)
    throw new Error('desktop local health mode missing');
  if (fs.existsSync(login)) throw new Error('login file created unexpectedly');
  let x = await raw('/dashboard');
  if (x.r.status !== 401) throw new Error('API became anonymous');
  x = await raw('/auth/desktop', { method: 'POST', json: {} });
  if (
    !x.r.ok ||
    !x.b.token ||
    x.b.user?.displayName !== 'Utilizador local' ||
    x.b.user?.role !== 'admin' ||
    x.b.user?.localMode !== true
  )
    throw new Error('local auth failed ' + JSON.stringify(x.b));
  const token = x.b.token;
  x = await raw('/dashboard', { token });
  if (!x.r.ok) throw new Error('local token cannot access dashboard');
  x = await raw('/records/app_config', {
    method: 'POST',
    token,
    json: {
      id: 'main',
      companyName: 'Empresa Local',
      country: 'Portugal',
      currency: 'EUR',
      onboardingCompleted: false,
    },
  });
  if (!x.r.ok) throw new Error('local token cannot write');
  const st = await raw('/bootstrap/status');
  if (!st.r.ok || st.b.requiresSetup !== false || st.b.authMode !== 'desktop-local')
    throw new Error('company setup status incorrect');
  if (fs.existsSync(login)) throw new Error('desktop local mode wrote PRIMEIRO-LOGIN.txt');
  console.log(
    'PASS',
    JSON.stringify({
      noLogin: true,
      apiStillProtected: true,
      loopbackSession: true,
      adminCapabilities: true,
      onboardingCompany: true,
      noHiddenPasswordFile: true,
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
