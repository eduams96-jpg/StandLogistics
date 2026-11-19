import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-security-v040'),
  port = 3240;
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
const base = `http://127.0.0.1:${port}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wait() {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) return;
    } catch {}
    await sleep(75);
  }
  throw new Error('server timeout');
}
function raw(pathname) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: pathname, method: 'GET' }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}
try {
  await wait();
  const home = await raw('/');
  assert.equal(home.status, 200);
  for (const h of [
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
    'permissions-policy',
    'content-security-policy',
  ])
    assert.ok(home.headers[h], `missing header ${h}`);
  assert.equal(home.headers['x-frame-options'], 'DENY');
  assert.ok(String(home.headers['content-security-policy']).includes("frame-ancestors 'none'"));
  const traversal = await raw('/%2e%2e%2fpackage.json');
  assert.equal(traversal.status, 404, 'encoded path traversal must be rejected');
  assert.ok(!traversal.body.includes('stand-logistics-desktop'), 'path traversal exposed package.json');
  let status = 0,
    retry = '';
  for (let i = 0; i < 11; i++) {
    const r = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.invalid', password: 'wrong-password' }),
    });
    status = r.status;
    retry = r.headers.get('retry-after') || '';
  }
  assert.equal(status, 429, 'login throttle did not engage after repeated failures');
  assert.ok(Number(retry) >= 1, 'Retry-After missing on throttled login');
  console.log(
    'PASS',
    JSON.stringify({
      headers: true,
      pathTraversalBlocked: true,
      loginThrottle: true,
      retryAfter: Number(retry),
    }),
  );
} catch (e) {
  console.error('FAIL', e);
  console.error(logs.slice(-5000));
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 250);
}
