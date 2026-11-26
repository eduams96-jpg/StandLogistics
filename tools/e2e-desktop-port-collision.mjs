import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  runtime = path.resolve(process.env.STAND_E2E_RUNTIME),
  data = path.resolve(process.env.STAND_E2E_DATA),
  appRoot = path.join(runtime, 'resources', 'app'),
  require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
  { _electron } = require('playwright');
for (const name of [
  'app',
  'public',
  'assets',
  'desktop/main.cjs',
  'desktop/preload.cjs',
  'desktop/pdf-export.cjs',
  'desktop/data-dir.cjs',
  'desktop/bin',
  'package.json',
  'VERSION.txt',
])
  fs.cpSync(path.join(root, name), path.join(appRoot, name), { recursive: true });
fs.mkdirSync(data, { recursive: true });
const main = path.join(appRoot, 'desktop', 'main.cjs'),
  original = fs.readFileSync(main, 'utf8'),
  needle = 'const child=spawn(process.execPath,[server]';
assert(original.includes(needle));
// Occupy the selected port after its availability check, exercising the actual Electron startup race.
const injection =
  'if(!global.__collision){global.__collision=net.createServer();' +
  "await new Promise((resolve,reject)=>global.__collision.once('error',reject).listen(backendPort,'0.0.0.0',resolve));" +
  "fs.writeFileSync(path.join(p.root,'collision.json'),JSON.stringify({port:backendPort}))}\n    ";
fs.writeFileSync(main, original.replace(needle, injection + needle));
let app;
const report = { passed: false },
  errors = [];
try {
  app = await _electron.launch({
    executablePath: path.join(runtime, 'Stand Logistics.exe'),
    args: [],
    env: { ...process.env, STAND_DESKTOP_DATA_ROOT: data, STAND_DISABLE_EXTERNAL_BACKUP: '1' },
    timeout: 60000,
  });
  const page = await app.firstWindow();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.locator('#app').waitFor();
  const collision = JSON.parse(fs.readFileSync(path.join(data, 'collision.json'))),
    ready = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json')));
  assert.notEqual(ready.port, collision.port);
  const logs = fs.readFileSync(path.join(data, 'logs', 'desktop.log'), 'utf8');
  assert(logs.includes('Porta ocupada durante o arranque'));
  const identity = await page.evaluate(async () => {
    const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return {
      health: await (await fetch('/api/health')).json(),
      status: await (await fetch('/api/system/status', { headers: h })).json(),
    };
  });
  assert.equal(identity.health.pid, identity.status.pid);
  await page.locator('button[data-page="fairs"]').click();
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('Port collision recovered');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  await page.reload();
  await page.locator('#app').waitFor();
  await page.locator('button[data-page="fairs"]').click();
  await page.getByText('Port collision recovered', { exact: true }).first().waitFor();
  assert.deepEqual(errors, []);
  Object.assign(report, {
    passed: true,
    realPortCollision: true,
    automaticPortRetry: true,
    correctBackendIdentity: true,
    uiWriteAndReload: true,
    blockedPort: collision.port,
    healthyPort: ready.port,
    errors,
  });
  console.log('PASS', JSON.stringify(report));
} finally {
  await app?.close();
  fs.writeFileSync(main, original);
  fs.writeFileSync(path.join(data, 'port-collision-result.json'), JSON.stringify(report, null, 2));
}
