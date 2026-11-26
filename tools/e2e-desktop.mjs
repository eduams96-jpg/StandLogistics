import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
  { _electron } = require('playwright');
const root = path.resolve(import.meta.dirname, '..'),
  runtime = path.resolve(process.env.STAND_E2E_RUNTIME),
  appRoot = path.join(runtime, 'resources', 'app'),
  data = path.resolve(process.env.STAND_E2E_DATA);
fs.mkdirSync(appRoot, { recursive: true });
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
const app = await _electron.launch({
  executablePath: path.join(runtime, 'Stand Logistics.exe'),
  args: [],
  env: { ...process.env, STAND_DESKTOP_DATA_ROOT: data, STAND_DISABLE_EXTERNAL_BACKUP: '1' },
  timeout: 60000,
});
const errors = [],
  report = { passed: false };
try {
  const page = await app.firstWindow();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.locator('#app').waitFor();
  await page.locator('button[data-page="fairs"]').click();
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('Desktop dossier E2E');
  await page.locator('#fEventStartDate').fill('2027-05-01');
  await page.locator('#fEventStartTime').fill('10:30');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  await page.locator('[data-open-fair]').first().click();
  await page.locator('#fairDossier').waitFor();
  const popup = app.waitForEvent('window');
  await page.locator('#fairDossier').click();
  const dossier = await popup;
  await dossier.locator('#dossierPrint').waitFor();
  assert((await dossier.locator('body').textContent()).includes('10:30'));
  assert(
    (await dossier.locator('body').textContent()).includes(
      'Os critérios não aplicáveis são excluídos do cálculo',
    ),
  );
  const bytes = await app.evaluate(async ({ BrowserWindow }) => {
    const child = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL() === 'about:blank');
    if (!child) throw Error('dossier not found');
    return Array.from(await child.webContents.printToPDF({ printBackground: true }));
  });
  const pdf = Buffer.from(bytes);
  assert(pdf.subarray(0, 4).toString() === '%PDF');
  fs.writeFileSync(path.join(data, 'dossier-proof.pdf'), pdf);
  assert.deepEqual(errors, []);
  Object.assign(report, {
    passed: true,
    electron: true,
    localBackend: true,
    noLogin: true,
    fair: true,
    popup: true,
    timeline: true,
    pdfBytes: pdf.length,
    errors,
  });
  console.log('PASS', JSON.stringify(report));
} finally {
  fs.writeFileSync(path.join(data, 'desktop-result.json'), JSON.stringify(report, null, 2));
  await app.close();
}
