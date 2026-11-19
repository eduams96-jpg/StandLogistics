import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-control'),
  port = 3164;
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
async function wait() {
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('timeout');
}
try {
  await wait();
  const control = JSON.parse(fs.readFileSync(path.join(tmp, 'data', 'server-control.json'), 'utf8'));
  const r = await fetch(`http://127.0.0.1:${port}/api/system/shutdown`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ controlToken: control.controlToken }),
  });
  if (!r.ok) throw new Error('shutdown endpoint failed');
  const code = await new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('process did not exit')), 5000);
    child.once('exit', (c) => {
      clearTimeout(timer);
      res(c);
    });
  });
  if (code !== 0) throw new Error('exit code ' + code);
  console.log(
    'PASS',
    JSON.stringify({
      gracefulShutdown: true,
      controlFileRemoved: !fs.existsSync(path.join(tmp, 'data', 'server-control.json')),
    }),
  );
} catch (e) {
  console.error('FAIL', e);
  try {
    child.kill('SIGKILL');
  } catch {}
  process.exitCode = 1;
} finally {
  setTimeout(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
    process.exit(process.exitCode || 0);
  }, 200);
}
