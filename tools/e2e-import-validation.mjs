import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-import-validation-ui'),
  port = 4399,
  base = 'http://127.0.0.1:' + port;
assert(tmp.startsWith(path.join(root, 'tests') + path.sep));
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
  { chromium } = require('playwright');
const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env: {
    ...process.env,
    STAND_HOST: '127.0.0.1',
    STAND_PORT: String(port),
    STAND_DESKTOP: '1',
    STAND_DATA_DIR: path.join(tmp, 'data'),
    STAND_BACKUP_DIR: path.join(tmp, 'backups'),
    STAND_UPDATE_DIR: path.join(tmp, 'updates'),
    STAND_DISABLE_EXTERNAL_BACKUP: '1',
  },
  stdio: 'ignore',
});
let browser, page;
const report = { passed: false },
  errors = [];
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.locator('#app').waitFor();
  const nav = async (n) => {
    await page.locator(`button[data-page="${n}"]`).click();
    await page.waitForFunction(() => document.querySelector('#view')?.getAttribute('aria-busy') === 'false');
  };
  const call = async (url, json) =>
    page.evaluate(
      async ({ url, json }) => {
        const r = await fetch('/api' + url, {
          method: json ? 'POST' : 'GET',
          headers: {
            Authorization: 'Bearer ' + localStorage.getItem('slLiteToken'),
            'Content-Type': 'application/json',
          },
          body: json ? JSON.stringify(json) : undefined,
        });
        return r.json();
      },
      { url, json },
    );
  await nav('data');
  await page.locator('[data-data-tab=import]').click();
  await page.locator('#bulkFile').waitFor();
  async function preview(entity, text) {
    await page.locator('#bulkEntity').selectOption(entity);
    await page
      .locator('#bulkFile')
      .setInputFiles({ name: entity + '.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
    const response = page.waitForResponse((r) => r.url().endsWith('/api/bulk/preview'));
    await page.locator('#bulkPreview').click();
    const r = await (await response).json();
    await page.locator('#bulkDoImport').waitFor();
    return r;
  }
  let r = await preview(
    'fair',
    'Feira;Início Feira;Fim Feira\nInvalid date;31/02/2028;03/03/2028\nValid fair;28/02/2028;01/03/2028\n',
  );
  assert.equal(r.errors, 1);
  assert.equal(r.valid, 1);
  assert((await page.locator('#bulkResult').innerText()).includes('data inválida'));
  await page.locator('#bulkDoImport').click();
  await page.getByText('Importação concluída', { exact: true }).waitFor();
  let fairs = (await call('/records/fair')).items;
  assert.equal(fairs.length, 1);
  assert.equal(fairs[0].eventStart, '2028-02-28');
  r = await preview('project', 'Projeto;Feira\nUnknown stand;Missing fair\nValid stand;Valid fair\n');
  assert.equal(r.errors, 1);
  assert.equal(r.valid, 1);
  let attempts = 0;
  await page.route('**/api/bulk/import', async (route) => {
    attempts++;
    if (attempts === 1) {
      await new Promise((r) => setTimeout(r, 300));
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Importação temporariamente indisponível' }),
      });
    } else await route.continue();
  });
  await page.locator('#bulkDoImport').click();
  assert(await page.locator('#bulkDoImport').isDisabled());
  await page.locator('#bulkDoImport').evaluate((b) => b.click());
  await page.waitForFunction(() => !document.querySelector('#bulkDoImport')?.disabled);
  assert.equal(attempts, 1);
  assert.equal((await call('/records/project')).items.length, 0);
  await page.locator('#bulkDoImport').click();
  await page.getByText('Importação concluída', { exact: true }).waitFor();
  assert.equal(attempts, 2);
  await page.unroute('**/api/bulk/import');
  const projects = (await call('/records/project')).items;
  assert.equal(projects.length, 1);
  assert.equal(projects[0].fairId, fairs[0].id);
  report.failedImportRetry = true;
  report.doubleClickSingleRequest = true;
  r = await preview('fair', 'Feira;Início Feira;Fim Feira\nValid fair;28/02/2028;01/03/2028\n');
  assert.equal(r.duplicates, 1);
  await page.locator('#bulkDoImport').click();
  await page.getByText('Importação concluída', { exact: true }).waitFor();
  assert.equal((await call('/records/fair')).items.length, 1);
  const worker = (await call('/records/worker', { name: 'Unique worker' })).item;
  await call('/records/worker', { name: 'Ambiguous worker' });
  await call('/records/worker', { name: 'Ambiguous worker' });
  r = await preview(
    'travel',
    'Feira;Tipo;Data;Trabalhadores\nValid fair;Voo Ida;28/02/2028;Missing worker\nValid fair;Voo Ida;28/02/2028;Ambiguous worker\nValid fair;Voo Ida;28/02/2028;Unique worker\n',
  );
  assert.equal(r.errors, 2);
  assert.equal(r.valid, 1);
  await page.locator('#bulkDoImport').click();
  await page.getByText('Importação concluída', { exact: true }).waitFor();
  const travel = (await call('/records/travel')).items;
  assert.equal(travel.length, 1);
  assert.deepEqual(travel[0].workerIds, [worker.id]);
  report.passengerReferencesValidated = true;
  await call('/records/fair', { name: 'Valid fair', eventStart: '2029-02-28' });
  r = await preview('project', 'Projeto;Feira\nAmbiguous stand;Valid fair\n');
  assert.equal(r.errors, 1);
  assert.equal(r.valid, 0);
  assert((await page.locator('#bulkResult').innerText()).includes('referência ambígua'));
  assert(await page.locator('#bulkDoImport').isDisabled());
  await nav('fairs');
  await page.reload();
  await page.locator('#app').waitFor();
  assert.equal((await call('/records/project')).items.length, 1);
  assert.deepEqual(errors, []);
  Object.assign(report, {
    passed: true,
    invalidDatesRefused: true,
    unknownReferencesRefused: true,
    ambiguousReferencesRefused: true,
    duplicateSkip: true,
    validRowsPersistAfterReload: true,
    errors,
  });
  console.log('PASS', JSON.stringify(report));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
  if (page) await page.screenshot({ path: path.join(tmp, 'failure.png'), fullPage: true });
} finally {
  fs.writeFileSync(path.join(tmp, 'result.json'), JSON.stringify(report, null, 2));
  await browser?.close();
  child.kill();
}
