import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-import-amounts-ui'),
  port = 4499,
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
const report = { passed: false, cases: [] },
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
  await nav('fairs');
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('Amount validation fair');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  await nav('data');
  await page.locator('[data-data-tab=import]').click();
  const preview = async (entity, text) => {
    await page.locator('#bulkEntity').selectOption(entity);
    await page
      .locator('#bulkFile')
      .setInputFiles({ name: entity + '.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
    const response = page.waitForResponse((r) => r.url().endsWith('/api/bulk/preview'));
    await page.locator('#bulkPreview').click();
    const data = await (await response).json();
    await page.locator('#bulkDoImport').waitFor();
    return data;
  };
  const importRows = async () => {
    const response = page.waitForResponse((r) => r.url().endsWith('/api/bulk/import'));
    await page.locator('#bulkDoImport').click();
    const data = await (await response).json();
    await page.getByText('Importação concluída', { exact: true }).waitFor();
    return data;
  };
  for (const entity of ['budget', 'cost']) {
    const csv =
      'Feira;Categoria;Valor\n' +
      [
        ['text', 'not-a-number'],
        ['empty', ''],
        ['overflow', '1e999'],
        ['malformed', '12,3,4'],
        ['integer', '2500'],
        ['pt', '1.234,56'],
        ['space', '1 234,56'],
        ['decimal', '125.50'],
        ['zero', '0'],
      ]
        .map(([label, value]) => `Amount validation fair;${entity}-${label};${value}`)
        .join('\n') +
      '\n';
    const observed = await preview(entity, csv);
    report.cases.push({ entity, preview: observed });
    if (process.env.STAND_REPRO_ONLY === '1') {
      report.cases.at(-1).import = await importRows();
      report.cases.at(-1).persisted = (await call('/records/' + entity)).items;
      continue;
    }
    assert.equal(observed.errors, 4, 'invalid amounts must be refused');
    assert.equal(observed.valid, 5);
    assert((await page.locator('#bulkResult').innerText()).includes('valor inválido'));
    const imported = await importRows();
    assert.equal(imported.imported, 5);
    assert.equal(imported.errors.length, 4);
    const records = (await call('/records/' + entity)).items;
    assert.equal(records.length, 5);
    for (const [label, amount] of [
      ['integer', 2500],
      ['pt', 1234.56],
      ['space', 1234.56],
      ['decimal', 125.5],
      ['zero', 0],
    ])
      assert.equal(records.find((x) => x.category === entity + '-' + label).amount, amount);
    const invalidUpdate = `Feira;Categoria;Valor\nAmount validation fair;${entity}-integer;broken\n`;
    await page.locator('#bulkMode').selectOption('update');
    const rejected = await preview(entity, invalidUpdate);
    assert.equal(rejected.valid, 0);
    assert(await page.locator('#bulkDoImport').isDisabled());
    const direct = await call('/bulk/import', {
      entity,
      fileName: entity + '.csv',
      dataBase64: Buffer.from(invalidUpdate).toString('base64'),
      mode: 'update',
    });
    assert.equal(direct.imported, 0);
    assert.equal(direct.updated, 0);
    assert.equal(direct.errors.length, 1);
    assert.equal(
      (await call('/records/' + entity)).items.find((x) => x.category === entity + '-integer').amount,
      2500,
    );
    await page.locator('#bulkMode').selectOption('skip');
  }
  if (process.env.STAND_REPRO_ONLY !== '1') {
    await nav('finance');
    await page.reload();
    await page.locator('#app').waitFor();
    for (const entity of ['budget', 'cost']) {
      const records = (await call('/records/' + entity)).items;
      assert.equal(records.length, 5);
      assert.equal(
        records.reduce((sum, x) => sum + x.amount, 0),
        5094.62,
      );
    }
    assert.deepEqual(errors, []);
    report.passed = true;
    Object.assign(report, {
      invalidAmountsRefused: true,
      zeroAndDecimalFormatsPreserved: true,
      invalidUpdatesPreserveExistingAmounts: true,
      reloadPersistsValidRows: true,
      errors,
    });
  }
  console.log(JSON.stringify(report));
} catch (e) {
  report.error = e.stack;
  console.error(e);
  process.exitCode = 1;
  if (page) await page.screenshot({ path: path.join(tmp, 'failure.png'), fullPage: true });
} finally {
  fs.writeFileSync(path.join(tmp, 'result.json'), JSON.stringify(report, null, 2));
  await browser?.close();
  child.kill();
}
