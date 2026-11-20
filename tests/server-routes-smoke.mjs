import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
// Fixa o comportamento HTTP das rotas /api do servidor: estados sem sessão, com utilizador só de leitura e com admin.
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-server-routes'),
  port = 3260,
  RECORD = process.env.RECORD_ROUTES === '1';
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
const GET = 'GET',
  POST = 'POST';
// [método, caminho]; os ids são inventados (só interessa o estado HTTP).
const ROUTES = [
  [GET, '/api/health'],
  [POST, '/api/auth/desktop'],
  [GET, '/api/search?q=ab'],
  [GET, '/api/bootstrap/status'],
  [POST, '/api/bootstrap/complete'],
  [POST, '/api/auth/login'],
  [GET, '/api/auth/me'],
  [POST, '/api/auth/logout'],
  [POST, '/api/auth/password'],
  [GET, '/api/users'],
  [POST, '/api/users'],
  ['PATCH', '/api/users/x'],
  [GET, '/api/dashboard'],
  [GET, '/api/network'],
  [GET, '/api/system/status'],
  [POST, '/api/system/open-data'],
  [POST, '/api/system/open-root'],
  [GET, '/api/update/status'],
  [POST, '/api/update/stage'],
  [POST, '/api/update/clear'],
  [POST, '/api/update/recover'],
  [POST, '/api/update/install'],
  [POST, '/api/update/rollback'],
  [POST, '/api/system/shutdown'],
  [POST, '/api/backup'],
  [GET, '/api/backups'],
  [POST, '/api/backup/verify'],
  [POST, '/api/backup/verify-latest'],
  [POST, '/api/backup/restore'],
  [GET, '/api/diagnostics'],
  [GET, '/api/data-health'],
  [GET, '/api/data/inbox'],
  [GET, '/api/analytics'],
  [GET, '/api/audit'],
  [POST, '/api/automations/digest-retry'],
  [GET, '/api/automations/weekly-preview'],
  [POST, '/api/automations/weekly-send'],
  [GET, '/api/automations/status'],
  [GET, '/api/automations/events'],
  [POST, '/api/automations/evaluate'],
  [GET, '/api/automations/rules'],
  ['PUT', '/api/automations/rules'],
  [POST, '/api/automations/events/x/action'],
  [GET, '/api/email/status'],
  ['PUT', '/api/email/config'],
  [POST, '/api/email/send'],
  [POST, '/api/migration/preview'],
  [POST, '/api/migration/audit'],
  [POST, '/api/migration/import'],
  [GET, '/api/migration/runs'],
  [GET, '/api/ui/workspace/workers'],
  [GET, '/api/ui/workspace/workers/x'],
  [GET, '/api/ui/workspace/suppliers'],
  [GET, '/api/ui/workspace/suppliers/x'],
  [GET, '/api/ui/workspace/capacity'],
  [GET, '/api/ui/workspace/finance'],
  [GET, '/api/ui/workspace/travel'],
  [GET, '/api/ui/workspace/communications'],
  [GET, '/api/ui/workspace/setup'],
  [GET, '/api/ui/workspace/documents'],
  [GET, '/api/ui/workspace/templates'],
  [GET, '/api/ui/workspace/settings'],
  [GET, '/api/operations/snapshot'],
  [GET, '/api/operations/today'],
  [GET, '/api/operations/command-center'],
  [POST, '/api/operations/action'],
  [POST, '/api/projects/bulk-delete-safe'],
  [GET, '/api/procurement/workspace'],
  [GET, '/api/money/overview'],
  [GET, '/api/areas/overview'],
  [GET, '/api/procurement/overview'],
  [GET, '/api/editions/compare'],
  [POST, '/api/bulk/preview'],
  [POST, '/api/bulk/import'],
  [GET, '/api/fairs/x/workspace'],
  [POST, '/api/attachments/raw'],
  [GET, '/api/attachments'],
  [POST, '/api/attachments'],
  [POST, '/api/attachments/bundle'],
  [POST, '/api/attachments/bundle-ticket'],
  [GET, '/api/attachments/bundle-download'],
  [POST, '/api/attachments/x/download-ticket'],
  [GET, '/api/attachments/download'],
  [GET, '/api/attachments/x/download'],
  ['DELETE', '/api/attachments/x'],
  [GET, '/api/records/fair'],
  [POST, '/api/records/fair'],
  ['PATCH', '/api/records/fair/x'],
  ['DELETE', '/api/records/fair/x'],
  [GET, '/api/nao-existe'],
];
const WRITE_METHODS = ['POST', 'PATCH', 'PUT', 'DELETE'];
const SKIP_VIEWER = [
  '/api/auth/desktop',
  '/api/bootstrap/complete',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/password',
  '/api/system/shutdown',
  '/api/system/open-data',
  '/api/system/open-root',
];
const SKIP_ADMIN_WRITE = [
  '/api/auth/logout',
  '/api/auth/password',
  '/api/system/shutdown',
  '/api/system/open-data',
  '/api/system/open-root',
  '/api/update/install',
  '/api/update/rollback',
  '/api/backup/restore',
];
const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
const base = `http://127.0.0.1:${port}`;
async function wait() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('timeout');
}
async function call(tok, method, p) {
  const h = {};
  if (tok) h.Authorization = `Bearer ${tok}`;
  const opt = { method, headers: h };
  if (method !== 'GET') {
    h['Content-Type'] = 'application/json';
    opt.body = '{}';
  }
  const r = await fetch(base + p, opt);
  await r.arrayBuffer();
  return r.status;
}
async function login(email, password) {
  const r = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) throw new Error('login failed ' + email);
  return (await r.json()).token;
}
const got = { anon: {}, viewer: {}, admin: {} };
try {
  await wait();
  const txt = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8'),
    admin = await login(txt.match(/Email: (.+)/)[1].trim(), txt.match(/Password: (.+)/)[1].trim());
  const mk = await fetch(base + '/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin}` },
    body: JSON.stringify({
      displayName: 'Consulta',
      email: 'viewer@test.local',
      role: 'viewer',
      password: 'ViewerPass123!',
    }),
  });
  if (!mk.ok) throw new Error('create viewer failed');
  const viewer = await login('viewer@test.local', 'ViewerPass123!');
  for (const [m, p] of ROUTES) {
    const k = `${m} ${p}`;
    got.anon[k] = await call('', m, p);
    if (WRITE_METHODS.includes(m) && !SKIP_VIEWER.includes(p.split('?')[0]))
      got.viewer[k] = await call(viewer, m, p);
    if (m === GET || !SKIP_ADMIN_WRITE.includes(p.split('?')[0])) got.admin[k] = await call(admin, m, p);
  }
  if (RECORD)
    fs.writeFileSync(
      path.join(import.meta.dirname, 'server-routes-expected.json'),
      JSON.stringify(got, null, 1) + '\n',
    );
  else {
    const exp = JSON.parse(
      fs.readFileSync(path.join(import.meta.dirname, 'server-routes-expected.json'), 'utf8'),
    );
    const diffs = [];
    for (const who of Object.keys(exp))
      for (const k of Object.keys(exp[who]))
        if (got[who][k] !== exp[who][k])
          diffs.push(`${who} ${k}: esperado ${exp[who][k]}, obtido ${got[who][k]}`);
    for (const who of Object.keys(got))
      for (const k of Object.keys(got[who]))
        if (!(k in (exp[who] || {}))) diffs.push(`${who} ${k}: sem valor esperado`);
    if (diffs.length) throw new Error('rotas diferentes:\n' + diffs.join('\n'));
    if (got.viewer['POST /api/records/fair'] !== 403 || got.admin['GET /api/users'] !== 200)
      throw new Error('permissões inesperadas');
    console.log('server-routes smoke OK');
  }
} finally {
  child.kill();
  await new Promise((r) => setTimeout(r, 200));
  fs.rmSync(tmp, { recursive: true, force: true });
}
