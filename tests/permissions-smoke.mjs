import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-permissions'),
  port = 3172;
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
async function wait() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/health')).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('timeout');
}
async function raw(tok, p, opt = {}) {
  const h = {};
  if (tok) h.Authorization = `Bearer ${tok}`;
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
async function login(email, password) {
  const { r, b } = await raw('', '/auth/login', { method: 'POST', json: { email, password } });
  if (!r.ok) throw new Error('login failed ' + email);
  return b.token;
}
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    adminEmail = txt.match(/Email: (.+)/)[1].trim(),
    adminPass = txt.match(/Password: (.+)/)[1].trim(),
    admin = await login(adminEmail, adminPass);
  let x = await raw(admin, '/users', {
    method: 'POST',
    json: { displayName: 'Consulta', email: 'viewer@test.local', role: 'viewer', password: 'ViewerPass123!' },
  });
  if (!x.r.ok) throw new Error('create viewer failed');
  x = await raw(admin, '/users', {
    method: 'POST',
    json: { displayName: 'Editor', email: 'editor@test.local', role: 'editor', password: 'EditorPass123!' },
  });
  if (!x.r.ok) throw new Error('create editor failed');
  const viewer = await login('viewer@test.local', 'ViewerPass123!'),
    editor = await login('editor@test.local', 'EditorPass123!');
  x = await raw(viewer, '/records/fair');
  if (!x.r.ok) throw new Error('viewer cannot read');
  x = await raw(viewer, '/records/fair', { method: 'POST', json: { name: 'Nope' } });
  if (x.r.status !== 403) throw new Error('viewer write should 403');
  x = await raw(viewer, '/backup', { method: 'POST' });
  if (x.r.status !== 403) throw new Error('viewer backup should 403');
  x = await raw(editor, '/records/fair', {
    method: 'POST',
    json: { name: 'Editor Fair', state: 'Em preparação' },
  });
  if (!x.r.ok) throw new Error('editor write failed');
  x = await raw(editor, '/users');
  if (x.r.status !== 403) throw new Error('editor users should 403');
  x = await raw(editor, '/backup', { method: 'POST' });
  if (x.r.status !== 403) throw new Error('editor backup should 403');
  x = await raw(admin, '/users');
  if (!x.r.ok || x.b.items.length !== 3) throw new Error('admin user list failed');
  console.log(
    'PASS',
    JSON.stringify({
      admin: true,
      editorWrite: true,
      viewerRead: true,
      viewerReadOnly: true,
      userAdmin: true,
      backupAdminOnly: true,
    }),
  );
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 350);
}
