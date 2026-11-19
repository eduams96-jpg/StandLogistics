import { APP_VERSION, APP_VERSION_TAG } from '../app/version.mjs';
const NEXT_VERSION = APP_VERSION.split('.')
  .map((n, i) => (i === 2 ? Number(n) + 1 : Number(n)))
  .join('.');
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-desktop-backend'),
  port = 3182;
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const userRoot = path.join(tmp, 'user-data'),
  data = path.join(userRoot, 'data'),
  backups = path.join(userRoot, 'backups'),
  updates = path.join(userRoot, 'updates'),
  login = path.join(userRoot, 'PRIMEIRO-LOGIN.txt'),
  programRoot = path.join(tmp, 'Program Files', 'Stand Logistics');
fs.mkdirSync(programRoot, { recursive: true });
const env = {
  ...process.env,
  STAND_PORT: String(port),
  STAND_HOST: '127.0.0.1',
  NODE_NO_WARNINGS: '1',
  STAND_DESKTOP: '1',
  STAND_DATA_DIR: data,
  STAND_BACKUP_DIR: backups,
  STAND_UPDATE_DIR: updates,
  STAND_CONFIG_DIR: userRoot,
  STAND_LOGIN_FILE: login,
  STAND_DESKTOP_ROOT: programRoot,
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
      const r = await fetch(base + '/health');
      if (r.ok) return await r.json();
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
  if (!r.ok) throw new Error(`${p} ${r.status} ${JSON.stringify(b)}`);
  return b;
}
try {
  const health = await wait();
  if (!health.desktop || health.version !== APP_VERSION_TAG || health.authMode !== 'desktop-local')
    throw new Error('desktop health/version failed');
  if (fs.existsSync(login)) throw new Error('desktop mode must not create a login file');
  const local = await call('/auth/desktop', { method: 'POST', json: {} });
  if (local.authMode !== 'desktop-local' || local.user?.role !== 'admin' || !local.user?.localMode)
    throw new Error('desktop local session failed');
  token = local.token;
  const st = await call('/system/status');
  if (!st.desktop) throw new Error('desktop status missing');
  if (path.resolve(st.dataDir) !== path.resolve(data)) throw new Error('data dir not external');
  if (path.resolve(st.programRoot) !== path.resolve(programRoot)) throw new Error('program root wrong');
  const smtp = await call('/email/config', {
    method: 'PUT',
    json: {
      host: 'smtp.example.test',
      port: 587,
      user: 'robot@example.test',
      from: 'robot@example.test',
      secure: false,
      password: 'AppPassword123!',
    },
  });
  if (!smtp.configured || !smtp.passwordSet) throw new Error('smtp desktop config failed');
  if (!fs.existsSync(path.join(data, 'smtp-config.json'))) throw new Error('smtp config not in data dir');
  const bytes = Buffer.from('desktop update fixture'),
    pkg = {
      format: 'stand-logistics-update-v1',
      product: 'Stand Logistics',
      version: NEXT_VERSION,
      versionTag: NEXT_VERSION + '-desktop',
      schemaVersion: 3,
      minVersion: APP_VERSION,
      rollbackSafe: true,
      files: [
        {
          path: 'docs/DESKTOP.txt',
          size: bytes.length,
          sha256: createHash('sha256').update(bytes).digest('hex'),
          dataBase64: bytes.toString('base64'),
        },
      ],
      remove: [],
    };
  await call('/update/stage', {
    method: 'POST',
    json: {
      fileName: 'desktop-test.slupdate',
      dataBase64: Buffer.from(JSON.stringify(pkg)).toString('base64'),
    },
  });
  if (!fs.existsSync(path.join(updates, 'staged-update.json'))) throw new Error('update dir not external');
  console.log(
    'PASS',
    JSON.stringify({
      electronBackend: true,
      externalData: true,
      externalUpdates: true,
      smtpInApp: true,
      desktopHealth: true,
      noLogin: true,
      localAdminSession: true,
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
