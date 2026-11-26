import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
  { _electron } = require('playwright'),
  root = path.resolve(import.meta.dirname, '..'),
  runtime = path.resolve(process.env.STAND_E2E_RUNTIME),
  appRoot = path.join(runtime, 'resources', 'app'),
  data = path.resolve(process.env.STAND_E2E_DATA);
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
fs.rmSync(path.join(runtime, 'resources', 'default_app.asar'), { force: true });
fs.mkdirSync(data, { recursive: true });
const apps = [],
  errors = [],
  report = {};
try {
  for (const n of [1, 2]) {
    const d = path.join(data, 'instance-' + n),
      app = await _electron.launch({
        executablePath: path.join(runtime, 'Stand Logistics.exe'),
        args: [],
        env: { ...process.env, STAND_DESKTOP_DATA_ROOT: d, STAND_DISABLE_EXTERNAL_BACKUP: '1' },
        timeout: 60000,
      });
    apps.push(app);
    const page = await app.firstWindow();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.locator('#app').waitFor();
    await page.locator('button[data-page="fairs"]').click();
    await page.locator('#newFair').click();
    await page.locator('#fName').fill('Isolated instance ' + n);
    await page.locator('#fairForm .primary').click();
    await page.locator('#fairForm').waitFor({ state: 'hidden' });
  }
  const ready = [1, 2].map((n) =>
    JSON.parse(fs.readFileSync(path.join(data, 'instance-' + n, 'desktop-ready.json'))),
  );
  assert.notEqual(ready[0].port, ready[1].port);
  for (let i = 0; i < apps.length; i++) {
    const page = await apps[i].firstWindow(),
      state = await page.evaluate(async () => {
        const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
        return {
          health: await (await fetch('/api/health')).json(),
          system: await (await fetch('/api/system/status', { headers: h })).json(),
          fairs: (await (await fetch('/api/records/fair', { headers: h })).json()).items,
        };
      });
    assert.equal(state.health.pid, state.system.pid);
    assert.equal(state.fairs.length, 1);
    assert.equal(state.fairs[0].name, 'Isolated instance ' + (i + 1));
  }
  assert.deepEqual(errors, []);
  Object.assign(report, {
    concurrentInstances: true,
    distinctPorts: true,
    healthProcessIdentity: true,
    uiDataIsolation: true,
    errors,
    ports: ready.map((r) => r.port),
  });
  console.log('PASS', JSON.stringify(report));
} finally {
  for (const app of apps.reverse()) await app.close();
  fs.writeFileSync(path.join(data, 'isolation-result.json'), JSON.stringify(report, null, 2));
}
