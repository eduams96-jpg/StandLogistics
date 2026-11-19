import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-archived-ui'),
  port = 3799,
  base = 'http://127.0.0.1:' + port;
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
    STAND_DISABLE_EXTERNAL_BACKUP: '1',
  },
  stdio: 'ignore',
});
let browser, page;
const errors = [],
  report = { passed: false };
try {
  for (let i = 0; i < 120; i++) {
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
  await page.evaluate(async () => {
    const h = {
      Authorization: 'Bearer ' + localStorage.getItem('slLiteToken'),
      'Content-Type': 'application/json',
    };
    const records = [
      ['fair', { id: 'active', name: 'Active operation', state: 'Em preparação' }],
      ['fair', { id: 'archived', name: 'Archived operation', archived: true, state: 'Em preparação' }],
      ['fair', { id: 'cancelled', name: 'Cancelled operation', state: 'Cancelada' }],
      ['supplier', { id: 'supplier', name: 'Test supplier', categories: ['Hotel'] }],
      ['budget', { id: 'budget-live', fairId: 'active', category: 'Hotel', amount: 100 }],
      [
        'budget',
        { id: 'budget-old', fairId: 'active', category: 'Archived budget', amount: 99999, archived: true },
      ],
      [
        'cost',
        {
          id: 'cost-live',
          fairId: 'active',
          supplierId: 'supplier',
          category: 'Hotel',
          description: 'Current hotel',
          amount: 10,
          costStage: 'Gasto',
        },
      ],
      [
        'cost',
        {
          id: 'cost-old',
          fairId: 'active',
          supplierId: 'supplier',
          category: 'Hotel',
          description: 'Archived expense',
          amount: 99999,
          archived: true,
          costStage: 'Gasto',
        },
      ],
      [
        'invoice',
        {
          id: 'invoice-live',
          fairId: 'active',
          supplierId: 'supplier',
          number: 'INV-LIVE',
          amount: 7,
          status: 'Paga',
        },
      ],
      [
        'invoice',
        {
          id: 'invoice-old',
          fairId: 'active',
          supplierId: 'supplier',
          number: 'INV-ARCHIVED',
          amount: 99999,
          status: 'Paga',
          archived: true,
        },
      ],
      [
        'travel',
        {
          id: 'travel-old',
          fairId: 'active',
          supplierId: 'supplier',
          type: 'Archived travel',
          date: '2027-01-01',
          archived: true,
        },
      ],
      [
        'rfq',
        {
          id: 'rfq-old',
          fairId: 'active',
          service: 'Archived quote',
          supplierIds: ['supplier'],
          quotes: { supplier: { amount: 99999 } },
          archived: true,
        },
      ],
    ];
    for (const [type, row] of records) {
      const r = await fetch('/api/records/' + type, {
        method: 'POST',
        headers: h,
        body: JSON.stringify(row),
      });
      if (!r.ok) throw Error(type + ' ' + (await r.text()));
    }
  });
  const nav = async (name) => {
    await page.locator(`button[data-page="${name}"]`).click();
    await page.waitForFunction(() => document.querySelector('#view')?.getAttribute('aria-busy') === 'false');
  };
  await nav('fairs');
  assert.equal(await page.locator('[data-open-fair="active"]').count(), 1);
  assert.equal(await page.locator('[data-open-fair="archived"]').count(), 0);
  assert.equal(await page.locator('[data-open-fair="cancelled"]').count(), 0);
  await page.locator('#fairState').selectOption('all');
  assert.equal(await page.locator('[data-open-fair="archived"]').count(), 1);
  await nav('finance');
  assert((await page.locator('#finKpiSpent').innerText()).includes('10'));
  assert(!(await page.locator('#costTable').innerText()).includes('Archived expense'));
  await nav('procurement');
  const totals = await page.locator('#view .kpis .kpi b').allTextContents();
  assert(totals[0].includes('100'));
  assert(totals[2].includes('7'));
  await page.locator('[data-proc-tab="inv"]').click();
  assert(!(await page.locator('#procHost').innerText()).includes('INV-ARCHIVED'));
  await page.locator('[data-proc-tab="history"]').click();
  assert(!(await page.locator('#procHost').innerText()).includes('Archived quote'));
  await nav('suppliers');
  const state = await page.evaluate(async () => {
    const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return await (await fetch('/api/ui/workspace/suppliers', { headers: h })).json();
  });
  assert.equal(state.stats.supplier.spent, 10);
  assert.equal(state.stats.supplier.uses, 1);
  await page.locator('[data-sup-profile="supplier"]').first().click();
  await page.locator('#modal').waitFor();
  assert((await page.locator('#modal .kpi b').first().innerText()).includes('10'));
  assert(!(await page.locator('#modal').innerText()).includes('Archived expense'));
  assert(!(await page.locator('#modal').innerText()).includes('Archived quote'));
  await page.locator('#modal [data-close]').first().click();
  const retryCreate = async ({ area, button, form, type, fields, selects = {} }) => {
    await nav(area);
    await page.locator(button).click();
    for (const [id, value] of Object.entries(selects)) await page.locator('#' + id).selectOption(value);
    for (const [id, value] of Object.entries(fields)) await page.locator('#' + id).fill(value);
    let writes = 0;
    const endpoint = '**/api/records/' + type;
    await page.route(endpoint, async (route) => {
      if (route.request().method() === 'POST' && writes++ === 0) {
        await new Promise((r) => setTimeout(r, 300));
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'temporary_write_failure' }),
        });
      }
      return route.continue();
    });
    await page.locator(form + ' .primary').dblclick();
    await page.waitForFunction(() =>
      document.querySelector('#toast')?.textContent.includes('Não foi possível guardar'),
    );
    assert.equal(writes, 1, 'double click must not create overlapping records');
    assert(await page.locator(form).isVisible());
    for (const [id, value] of Object.entries(fields))
      assert.equal(await page.locator('#' + id).inputValue(), value);
    assert(await page.locator(form + ' .primary').isEnabled());
    await page.locator(form + ' .primary').click();
    await page.locator(form).waitFor({ state: 'hidden' });
    assert.equal(writes, 2);
    await page.unroute(endpoint);
  };
  await retryCreate({
    area: 'workers',
    button: '#newWorker',
    form: '#workerForm',
    type: 'worker',
    fields: { wName: 'Retry worker', wRole: 'Montagem' },
  });
  await retryCreate({
    area: 'suppliers',
    button: '#newSupplier',
    form: '#supplierForm',
    type: 'supplier',
    fields: { sName: 'Retry supplier', sCats: 'Hotel' },
  });
  await retryCreate({
    area: 'finance',
    button: '#newCost',
    form: '#costForm',
    type: 'cost',
    fields: { cAmount: '15', cDesc: 'Retry cost' },
    selects: { cFair: 'active', cCat: 'Hotel', cSupplier: 'supplier' },
  });
  await nav('finance');
  assert((await page.locator('#finKpiSpent').innerText()).includes('25'));
  report.saveFailureRetryForWorkerSupplierCost = true;
  assert.deepEqual(errors, []);
  Object.assign(report, {
    passed: true,
    inactiveFairsExcluded: true,
    archivedRowsPreserved: true,
    financeTotals: true,
    procurementTotals: true,
    supplierTotals: true,
    errors,
  });
  console.log('PASS', JSON.stringify(report));
} catch (e) {
  console.error(e);
  if (page) {
    fs.writeFileSync(path.join(tmp, 'failure.html'), await page.content());
    await page.screenshot({ path: path.join(tmp, 'failure.png'), fullPage: true });
  }
  process.exitCode = 1;
} finally {
  fs.writeFileSync(path.join(tmp, 'result.json'), JSON.stringify(report, null, 2));
  await browser?.close();
  child.kill();
}
