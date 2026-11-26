import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchChromium } from './helpers/session.mjs';
import { createWorkbook } from '../../app/edition-xlsx.mjs';
import { readControlWorkbook } from '../../app/control-xlsx.mjs';

const root = path.resolve(import.meta.dirname, '..', '..');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-e2e-legacy-'));
const port = 44210 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${port}`;
let browser;

const child = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env: {
    ...process.env,
    STAND_PORT: String(port),
    STAND_HOST: '127.0.0.1',
    STAND_DESKTOP: '1',
    STAND_DATA_DIR: path.join(tmpDir, 'data'),
    STAND_BACKUP_DIR: path.join(tmpDir, 'backups'),
    STAND_LOGIN_FILE: path.join(tmpDir, 'PRIMEIRO-LOGIN.txt'),
    STAND_CONFIG_DIR: tmpDir,
    STAND_UPDATE_DIR: path.join(tmpDir, 'updates'),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) {
        ready = true;
        break;
      }
    } catch (error) {
      if (error.cause?.code === 'EACCES') throw error;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  assert.equal(ready, true, 'server should start');

  for (const route of ['/', '/classic.html', '/field.html']) {
    const response = await fetch(base + route);
    assert.equal(response.status, 200, route);
    assert.match(response.headers.get('cache-control') || '', /\bno-store\b/, route);
    await response.body.cancel();
  }

  for (const route of ['/v2', '/v2/', '/v2/index.html']) {
    const response = await fetch(base + route, { redirect: 'manual' });
    assert.equal(response.status, 302, route);
    assert.equal(response.headers.get('location'), '/', route);
    assert.match(response.headers.get('cache-control') || '', /\bno-store\b/, route);
    await response.body.cancel();
  }
  const qRedir = await fetch(base + '/v2/index.html?fieldReturn=1&fairId=f1', { redirect: 'manual' });
  assert.equal(qRedir.status, 302);
  assert.equal(qRedir.headers.get('location'), '/?fieldReturn=1&fairId=f1');
  await qRedir.body.cancel();

  const v2Asset = await fetch(base + '/v2/assets/index.js', { redirect: 'manual' });
  assert.equal(v2Asset.status, 404);
  assert.match(v2Asset.headers.get('cache-control') || '', /\bno-store\b/);
  await v2Asset.body.cancel();

  browser = await launchChromium();
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('dialog', (d) => d.accept());

  await page.goto(`${base}/v2/index.html`, { waitUntil: 'networkidle' });
  assert.equal(new URL(page.url()).pathname, '/');
  await page.locator('#nav').waitFor({ state: 'visible' });

  await page.goto(`${base}/field.html`, { waitUntil: 'networkidle' });
  const fieldLoginHref = await page.locator('#fieldLogin').getAttribute('href');
  assert.equal(fieldLoginHref, '/?fieldReturn=1');
  await page.goto(`${base}/?fieldReturn=1`, { waitUntil: 'networkidle' });
  assert.equal(new URL(page.url()).pathname, '/field.html');

  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.locator('#nav').waitFor({ state: 'visible' });

  const token = await page.evaluate(() => localStorage.getItem('slLiteToken'));
  assert.ok(token, 'desktop token should be stored');
  const apiPost = async (urlPath, json) => {
    const res = await fetch(`${base}/api${urlPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(json),
    });
    assert.ok(res.ok, `${urlPath} failed: ${res.status}`);
    return res.json();
  };
  const apiGet = async (urlPath) => {
    const res = await fetch(`${base}/api${urlPath}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.ok(res.ok, `${urlPath} failed: ${res.status}`);
    return res.json();
  };

  await apiPost('/records/fair', {
    id: 'ed-2025',
    name: 'Feira Ref 2025',
    eventStart: '2025-02-10',
    eventEnd: '2025-02-13',
    isClosed: true,
    state: 'Concluída',
  });
  await apiPost('/records/budget', { fairId: 'ed-2025', category: 'Camiões', amount: 1100 });
  await apiPost('/records/cost', {
    fairId: 'ed-2025',
    category: 'Camiões',
    description: 'Frete 2025',
    vendor: 'Trans2025',
    amount: 700,
    quantity: 1,
    unit: 'FTL',
    costStage: 'Gasto',
  });
  await apiPost('/records/fair_archive', {
    id: 'arch-2025',
    fairId: 'ed-2025',
    closedAt: '2025-02-20T12:00:00.000Z',
    finalSummary: { projects: 0, workers: 0, budget: 1100, spent: 700, committed: 700 },
    snapshot: {
      fair: { id: 'ed-2025', name: 'Feira Ref 2025', eventStart: '2025-02-10' },
      budgets: [{ id: 'b25', fairId: 'ed-2025', category: 'Camiões', amount: 1100 }],
      costs: [
        {
          id: 'c25',
          fairId: 'ed-2025',
          category: 'Camiões',
          description: 'Frete 2025',
          vendor: 'Trans2025',
          amount: 700,
          quantity: 1,
          unit: 'FTL',
          costStage: 'Gasto',
        },
      ],
    },
  });

  await apiPost('/records/fair', {
    id: 'ed-2026',
    name: 'Feira Ref 2026',
    eventStart: '2026-02-10',
    eventEnd: '2026-02-13',
    copiedFromFairId: 'ed-2025',
    state: 'Em preparação',
  });
  await apiPost('/records/budget', {
    fairId: 'ed-2026',
    category: 'Camiões',
    description: 'Verba Camiões 2026',
    amount: 1500,
  });
  await apiPost('/records/cost', {
    id: 'cost-2026',
    fairId: 'ed-2026',
    category: 'Camiões',
    description: 'Frete Ida 2026',
    vendor: 'TransOld',
    amount: 900,
    quantity: 2,
    unit: 'FTL',
    costStage: 'Gasto',
  });
  await apiPost('/records/invoice', {
    fairId: 'ed-2026',
    costId: 'cost-2026',
    number: 'FT-2026',
    amount: 900,
    state: 'Paga',
  });
  await apiPost('/records/fair_transport_doc', {
    fairId: 'ed-2026',
    docType: 'freight_quote',
    carrier: 'FreteRef',
    vehicleType: 'Mega',
    ldm: 13.6,
    exportPrice: 850,
    status: 'Adjudicada',
  });

  await apiPost('/records/fair', {
    id: 'ed-2027',
    name: 'Feira Atual 2027',
    eventStart: '2027-02-10',
    eventEnd: '2027-02-13',
    state: 'Em Orçamentação',
  });
  await apiPost('/records/budget', {
    id: 'bud-2027',
    fairId: 'ed-2027',
    category: 'Camiões',
    description: 'Orçamento Atual',
    amount: 1800,
  });

  await page.locator('#nav [data-page="fairs"]').click();
  await page.locator('#view [data-open-fair="ed-2026"]').click();
  await page.locator('.fair-tabs').waitFor();
  await page.getByTitle('Mais ações da Feira').click();
  await page.locator('#fairClose').click();
  await page.locator('#archiveGrid').waitFor();

  await page.locator('#nav [data-page="fairs"]').click();
  await page.locator('#view [data-open-fair="ed-2027"]').click();
  await page.locator('.fair-tabs').waitFor();
  await page.locator('.fair-tabs [data-fair-tab="orcamentar"]').click();
  await page.locator('[data-phase-click="fairCompareEditions"]').click();
  await page.locator('#modal').waitFor();
  await page.locator('#edLinkSelect').selectOption('ed-2026');
  await page.locator('#edLinkSubmit').click();
  await page.locator('#edRefSelect').waitFor();
  assert.equal(await page.locator('#edRefSelect').inputValue(), 'ed-2026');

  await page.locator('#edRefSelect').selectOption('ed-2025');
  await page.locator('#edCompareBody .ed-cards').getByText('Feira Ref 2025', { exact: true }).waitFor();
  await page.locator('#edRefSelect').selectOption('ed-2026');
  await page.locator('#edCompareBody .ed-cards').getByText('Feira Ref 2026', { exact: true }).waitFor();
  const modalText = await page.locator('#edCompareBody').innerText();
  assert.ok(modalText.includes('900,00'), 'expected 900,00 in comparison');

  await page.locator('#edToggleBudgetRef').click();
  await page.locator('#edDetailsHost').getByText('Frete Ida 2026').waitFor();
  await page.locator('#edDetailsHost').getByText('FreteRef').waitFor();

  const dlPromise = page.waitForEvent('download');
  await page.locator('#edDownloadBudgetXlsx').click();
  const dl = await dlPromise;
  assert.equal(dl.suggestedFilename(), 'base-para-orcamento.xlsx');
  const xlsxBytes = fs.readFileSync(await dl.path());
  const parsedBudget = readControlWorkbook(xlsxBytes.toString('base64'));
  assert.deepEqual([...parsedBudget.sheets.keys()], ['Referência', 'Rubricas', 'Cotações de frete']);
  const rubricsText = parsedBudget.sheets
    .get('Rubricas')
    .map((r) => r.cells.B?.value)
    .filter(Boolean);
  assert.ok(rubricsText.includes('Frete Ida 2026'), 'exported xlsx missing reference line');
  const freightCarriers = parsedBudget.sheets
    .get('Cotações de frete')
    .map((r) => r.cells.A?.value)
    .filter(Boolean);
  assert.ok(freightCarriers.includes('FreteRef'), 'exported xlsx missing freight quote');

  const budgetsAfter = (await apiGet('/records/budget?fairId=ed-2027')).items;
  assert.equal(budgetsAfter.length, 1);
  assert.equal(budgetsAfter[0].id, 'bud-2027');
  assert.equal(budgetsAfter[0].amount, 1800);

  await page.locator('#modal [data-close]').first().click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  await page.locator('#nav [data-page="archive"]').click();
  await page.locator('[data-archive-compare="ed-2026"]').click();
  await page.locator('#modal #edRefSelect').waitFor();
  await page.locator('#modal [data-close]').first().click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  await apiPost('/records/worker', { id: 'w-ana', name: 'Ana Montadora', role: 'Montadora' });
  await apiPost('/records/travel', {
    fairId: 'ed-2027',
    type: 'Voo Ida',
    date: '2027-02-09',
    time: '09:00',
    arrivalTime: '12:35',
    flightNumber: 'TP824',
    origin: 'OPO',
    destination: 'MXP',
    workerIds: ['w-ana'],
    passengerBaggage: { 'w-ana': '20kg' },
    passengerStatus: { 'w-ana': 'Emitida' },
  });
  await apiPost('/records/truck', {
    fairId: 'ed-2027',
    company: 'TransTest',
    plate: '22-BB-33',
    driver: 'Carlos Motorista',
    date: '2027-02-08',
    loadingDate: '2027-02-08',
    loadTime: '08:30',
    loadPlace: 'Armazém Porto',
    arrivalDate: '2027-02-10',
    arrivalTime: '14:00',
    unloadPlace: 'Pavilhão 2',
  });
  await apiPost('/records/invoice', {
    fairId: 'ed-2027',
    vendor: 'Hotel Equipa',
    number: 'FT-2027-01',
    amount: 320,
    dueDate: '2027-02-05',
    status: 'Recebida',
  });
  await apiPost('/records/fair_transport_doc', {
    fairId: 'ed-2027',
    docType: 'freight_quote',
    carrier: 'TransTest',
    priceBase: 950,
    status: 'Recebida',
  });

  await page.locator('#nav [data-page="control"]').click();
  await page.locator('h3:has-text("Controlo de feiras")').waitFor();
  assert.equal(await page.locator('#controlFileInput').count(), 0);
  await page.locator('#controlTableHost').getByText('📤 Carga Camião').waitFor();
  await page.locator('#controlTableHost').getByText('📥 Descarga Camião').waitFor();
  await page.locator('#controlTableHost').getByText('Ana Montadora').waitFor();
  await page.locator('#controlTableHost').getByText('09:00 → 12:35').waitFor();

  await page.locator('[data-ctrl-tab="payments"]').click();
  // v0.92: por defeito só os pagamentos inseridos à mão; as faturas da app aparecem com a caixa ligada.
  await page.locator('#controlTableHost').getByText('Hotel Equipa').waitFor({ state: 'detached' });
  await page.locator('#controlAppPayments').check();
  await page.locator('#controlTableHost').getByText('Hotel Equipa').waitFor();
  const patch1 = page.waitForResponse((r) => r.url().includes('/api/control/payments/') && r.ok());
  await page.locator('[data-ctrl-pay]').first().selectOption('Pago');
  await patch1;
  assert.equal(await page.locator('[data-ctrl-pay]').first().inputValue(), 'Pago');
  const patch2 = page.waitForResponse((r) => r.url().includes('/api/control/payments/') && r.ok());
  await page.locator('[data-ctrl-pay]').first().selectOption('Pendente');
  await patch2;
  await page.locator('[data-ctrl-tab="quotes"]').click();
  await page.locator('#controlTableHost').getByText('TransTest').first().waitFor();
  await page.locator('#controlTableHost').getByText('950,00').first().waitFor();

  const csvPromise = page.waitForEvent('download');
  await page.locator('#controlExportCsv').click();
  const csvDl = await csvPromise;
  assert.equal(csvDl.suggestedFilename(), 'controlo-quotes.csv');
  assert.ok(fs.readFileSync(await csvDl.path(), 'utf8').includes('TransTest'));

  await page.locator('[data-ctrl-tab="payments"]').click();
  assert.equal(await page.locator('[data-ctrl-pay]').first().inputValue(), 'Pendente');

  const layoutChecks = await page.evaluate(() => {
    const logo = document.querySelector('.aside-brand-logo');
    const view = document.querySelector('#view');
    return {
      logoOk: Boolean(logo && logo.complete && logo.naturalWidth > 0),
      viewMaxWidth: view ? getComputedStyle(view).maxWidth : '',
    };
  });
  assert.equal(layoutChecks.logoOk, true, 'Quality Impact logo should load');
  assert.equal(layoutChecks.viewMaxWidth, 'none', '#view should not cap width at 1500px');

  await page.locator('#themeBtn').click();
  await page.waitForFunction(() => document.body.classList.contains('theme-dark'));
  assert.equal(
    await page.evaluate(() => document.body.classList.contains('theme-dark')),
    true,
    'theme-dark should activate',
  );
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#nav').waitFor({ state: 'visible' });
  assert.equal(
    await page.evaluate(() => document.body.classList.contains('theme-dark')),
    true,
    'theme-dark should persist after reload',
  );
  await page.locator('#themeBtn').click();
  await page.waitForFunction(() => !document.body.classList.contains('theme-dark'));
  assert.equal(
    await page.evaluate(() => document.body.classList.contains('theme-dark')),
    false,
    'theme-dark should turn off',
  );

  await page.locator('#nav [data-page="control"]').click();
  await page.locator('h3:has-text("Controlo de feiras")').waitFor();
  await page.locator('#nav [data-page="fairs"]').click();
  await page.locator('#view [data-open-fair="ed-2027"]').click();
  await page.locator('.fair-tabs').waitFor();
  await page.locator('#headerBackBtn').click();
  await page.locator('#view [data-open-fair="ed-2027"]').waitFor();
  await page.locator('#headerBackBtn').click();
  await page.locator('h3:has-text("Controlo de feiras")').waitFor();

  assert.deepEqual(errors, [], `unexpected browser errors: ${errors.join('; ')}`);
  console.log('PASS ui-v2-default.e2e.mjs');
} finally {
  await browser?.close();
  child.kill();
  await new Promise((r) => setTimeout(r, 300));
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
