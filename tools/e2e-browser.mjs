import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json');
const { chromium } = require('playwright');
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(
    root,
    'tests',
    process.env.STAND_E2E_SUFFIX
      ? '.tmp-browser-' + process.env.STAND_E2E_SUFFIX.replace(/[^a-z0-9-]/gi, '')
      : '.tmp-browser',
  );
const port = Number(process.env.STAND_E2E_PORT) || 3299,
  baseURL = 'http://127.0.0.1:' + port;
assert(tmp.startsWith(path.join(root, 'tests') + path.sep));
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
fs.writeFileSync(path.join(tmp, 'invalid-helper.exe'), 'not an executable');
const smtpMock = net.createServer((socket) => socket.on('error', () => {}));
await new Promise((r) => smtpMock.listen(0, '127.0.0.1', r));
const server = spawn(process.execPath, ['app/server.mjs'], {
  cwd: root,
  env: {
    ...process.env,
    STAND_PORT: String(port),
    STAND_HOST: '127.0.0.1',
    STAND_DESKTOP: '1',
    STAND_DESKTOP_UPDATE_MARKER: path.join(tmp, 'desktop-update-in-progress.json'),
    STAND_UPDATE_HELPER: path.join(tmp, 'invalid-helper.exe'),
    STAND_DATA_DIR: path.join(tmp, 'data'),
    STAND_BACKUP_DIR: path.join(tmp, 'backups'),
    STAND_UPDATE_DIR: path.join(tmp, 'updates'),
    STAND_DISABLE_EXTERNAL_BACKUP: '1',
    STAND_SMTP_TIMEOUT_MS: '1000',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));
let browser, page;
const errors = [],
  pages = [];
let soak = null,
  flowPassed = false;
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(baseURL + '/api/health')).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const deleteRequests = [];
  page.on('request', (r) => {
    if (r.method() === 'DELETE') deleteRequests.push(r.url());
  });
  let dialogAnswers = [],
    confirmAnswers = [];
  page.on('dialog', (d) =>
    d.type() === 'confirm' && confirmAnswers.shift() === false
      ? d.dismiss()
      : d.accept(d.type() === 'prompt' ? dialogAnswers.shift() : undefined),
  );
  await page.goto(baseURL);
  await page.waitForTimeout(1500);
  fs.writeFileSync(path.join(tmp, 'initial.html'), await page.content());
  const links = await page.locator('button[data-page]').evaluateAll((xs) => xs.map((x) => x.dataset.page));
  for (const name of links) {
    await page.locator(`button[data-page="${name}"]`).click();
    await page.waitForTimeout(300);
    const text = await page.locator('#view').innerText();
    pages.push({ name, text: text.slice(0, 400) });
    assert(!text.includes('Não foi possível abrir esta página'), name);
  }
  const nav = async (name) => {
    await page.locator(`button[data-page="${name}"]`).click();
    await page.waitForTimeout(250);
  };
  const save = async (form) => {
    await page.locator(form + ' .primary').click();
    await page.locator(form).waitFor({ state: 'hidden' });
  };
  await nav('fairs');
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('E2E Feira Lisboa');
  await page.locator('#fCity').fill('Lisboa');
  for (const [id, value] of Object.entries({
    fBuildStartDate: '2027-04-01',
    fBuildStartTime: '09:30',
    fBuildEndDate: '2027-04-02',
    fBuildEndTime: '18:00',
    fEventStartDate: '2027-04-03',
    fEventStartTime: '10:00',
    fEventEndDate: '2027-04-05',
    fEventEndTime: '19:00',
  }))
    await page.locator('#' + id).fill(value);
  await save('#fairForm');
  await page.locator('[data-open-fair]').first().click();
  await page.locator('#fairDossier').waitFor();
  assert((await page.locator('#view').textContent()).includes('09:30'));
  await page.locator('#fairPreparationEdit').click();
  await page.locator('[data-preparation-key="travel"]').selectOption('no');
  await page.locator('[data-preparation-key="accommodation"]').selectOption('no');
  await save('#preparationCriteriaForm');
  await page.locator('#fairPreparationExplanation').waitFor();
  await page.locator('#fairPreparationExplanation summary').click();
  assert((await page.locator('#fairPreparationExplanation').textContent()).includes('Não aplicável'));
  await page.locator('#fairPreparationEdit').click();
  await page.locator('[data-preparation-key="team"]').selectOption('no');
  await page.locator('#preparationCriteriaForm [data-close]').click();
  await nav('workers');
  await page.locator('#newWorker').click();
  await page.locator('#wName').fill('E2E Trabalhador');
  await page.locator('#wRole').fill('Montagem');
  await page.locator('#wEmail').fill('worker@local.invalid');
  await save('#workerForm');
  await page.locator('[data-profile-worker], [data-worker-profile], [data-open-worker]').first().click();
  await page.locator('#workerAddFile').waitFor();
  await page.locator('[data-close]').first().click();
  await nav('fairs');
  await page.locator('[data-open-fair]').first().click();
  await page.locator('[data-fair-tab="tudo"]').click();
  await page.locator('#fairTeamBulk').click();
  await page.locator('#bulkTeamList input[type="checkbox"]').first().check();
  await save('#bulkTeamForm');
  await page.locator('[data-fair-tab="tudo"]').first().click();
  await page.locator('#fairAddPoint').click();
  await page.locator('#qpTitle').fill('E2E Confirmar acessos');
  await save('#quickPoint');
  await page.locator('#fairAddPoint').click();
  await page.locator('#qpTitle').fill('E2E cancelado');
  await page.locator('#quickPoint [data-close]').click();
  await page.locator('#fairAddPoint').click();
  await page.locator('#qpTitle').fill('E2E temporaria');
  await save('#quickPoint');
  const transient = await page.evaluate(async () => {
    const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return (await (await fetch('/api/records/task', { headers: h })).json()).items.find(
      (x) => x.title === 'E2E temporaria',
    );
  });
  assert(transient);
  await page.locator(`[data-fair-point="task|${transient.id}"]`).click();
  await page.locator('#eptTitle').fill('E2E editada');
  await save('#editPointForm');
  await page.locator(`[data-inline-point-state="task|${transient.id}"]`).selectOption('Concluído');
  await page.waitForTimeout(300);
  await page.locator(`[data-fair-delete="task|${transient.id}|Tarefa"]`).click();
  await page.waitForTimeout(400);
  const transientCheck = await page.evaluate(async () => {
    const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return (await (await fetch('/api/records/task', { headers: h })).json()).items;
  });
  assert(!transientCheck.some((x) => ['E2E cancelado', 'E2E editada'].includes(x.title)));
  assert.equal(
    deleteRequests.filter((x) => x.endsWith('/task/' + transient.id)).length,
    1,
    're-rendered detail must not accumulate delete handlers',
  );
  await page.locator('[data-fair-tab="tudo"]').first().click();
  await page.locator('#fairAddFile').click();
  await page.locator('#efFile').setInputFiles({
    name: 'e2e.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('E2E preserved attachment'),
  });
  await save('#entityUpload');
  await page.waitForTimeout(300);
  const popupPromise = page.waitForEvent('popup');
  await page.locator('#fairDossier').click();
  const dossier = await popupPromise;
  await dossier.waitForLoadState();
  await dossier.waitForTimeout(300);
  assert((await dossier.locator('body').innerText()).includes('09:30'));
  await dossier.close();
  await nav('finance');
  await page.locator('#newBudget').click();
  await page.locator('#bFair').selectOption({ label: 'E2E Feira Lisboa' });
  await page.locator('#bCat').fill('Hotel');
  await page.locator('#bAmount').fill('1500');
  await save('#budgetForm');
  await page.locator('#newCost').click();
  await page.locator('#cFair').selectOption({ label: 'E2E Feira Lisboa' });
  await page.locator('#cCat').selectOption({ label: 'Hotel' });
  await page.locator('#cAmount').fill('1200');
  await page.locator('#cDesc').fill('E2E alojamento');
  await save('#costForm');
  await nav('planning');
  await page.locator('[data-plan-view="list"]').click();
  await page.waitForTimeout(250);
  await page.keyboard.press('Control+k');
  await page.locator('#globalQ').fill('E2E Feira');
  await page.locator('[data-search-index]').first().waitFor();
  await page.locator('[data-search-index]').first().click();
  await page.locator('#fairDossier').waitFor();
  const verified = await page.evaluate(async () => {
    const headers = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    const fairs = await (await fetch('/api/records/fair', { headers })).json();
    const fair = fairs.items.find((x) => x.name === 'E2E Feira Lisboa');
    const d = await (await fetch('/api/fairs/' + fair.id + '/workspace', { headers })).json();
    const center = await (await fetch('/api/operations/command-center', { headers })).json();
    return { fair, d, center };
  });
  assert.equal(verified.fair.buildStart, '2027-04-01T09:30');
  assert.equal(verified.d.fair_team.length, 1);
  assert.equal(verified.d.files.length, 1);
  assert.equal(verified.d.cost[0].category, 'Hotel');
  assert.equal(verified.fair.preparationApplicability.travel, false);
  assert.equal(verified.fair.preparationApplicability.accommodation, false);
  assert.equal(verified.fair.preparationApplicability.team, true);
  const fairPreparation = verified.center.fairs.find((f) => f.fairId === verified.fair.id).preparation;
  assert.equal(fairPreparation.applicableWeight, 80);
  assert.equal(fairPreparation.criteria.find((c) => c.key === 'travel').applicable, false);
  await page.locator('#fairEdit').click();
  await page.locator('#fNotes').fill('Retry after failed save');
  let failures = 0;
  await page.route('**/api/records/fair/' + verified.fair.id, async (route) => {
    if (route.request().method() === 'PATCH' && failures++ === 0)
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'temporarily_unavailable' }),
      });
    return route.continue();
  });
  await page.locator('#fairForm .primary').click();
  await page.waitForFunction(() =>
    document.querySelector('#toast')?.textContent.includes('Não foi possível guardar'),
  );
  assert(await page.locator('#fairForm').isVisible());
  assert.equal(await page.locator('#fNotes').inputValue(), 'Retry after failed save');
  assert(await page.locator('#fairForm .primary').isEnabled());
  await save('#fairForm');
  await page.unroute('**/api/records/fair/' + verified.fair.id);
  await page.reload();
  await nav('fairs');
  await page.locator('[data-open-fair]').first().click();
  await page.locator('#fairDossier').waitFor();
  assert((await page.locator('#view').textContent()).includes('E2E Confirmar acessos'));
  await nav('fairs');
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('E2E Operacao Hoje');
  const date = new Date().toLocaleDateString('sv-SE');
  await page.locator('#fEventStartDate').fill(date);
  await page.locator('#fEventStartTime').fill('10:00');
  await page.locator('#fEventEndDate').fill(date);
  await page.locator('#fEventEndTime').fill('18:00');
  await save('#fairForm');
  await nav('today');
  const today = await page.evaluate(async () => {
    const headers = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return (await (await fetch('/api/operations/today', { headers })).json()).activeToday;
  });
  assert(
    today.some((x) => x.name === 'E2E Operacao Hoje'),
    'same-day phases with hours must appear in Today',
  );
  await nav('alerts');
  await page.locator('#automationRun').click();
  await page.waitForTimeout(500);
  await nav('settings');
  const content = Buffer.from('E2E update fixture'),
    version = '9.0.0';
  const pkg = {
    format: 'stand-logistics-update-v1',
    product: 'Stand Logistics',
    version,
    schemaVersion: 3,
    files: [
      {
        path: 'docs/e2e-update.txt',
        size: content.length,
        sha256: createHash('sha256').update(content).digest('hex'),
        dataBase64: content.toString('base64'),
      },
    ],
    remove: [],
  };
  await page.locator('#updatePackageFile').setInputFiles({
    name: 'e2e.slupdate',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(pkg)),
  });
  await page.locator('#installUpdate').waitFor();
  const goodMeta = fs.readFileSync(path.join(tmp, 'updates', 'staged-update.json')),
    goodPath = JSON.parse(goodMeta).packagePath,
    goodBytes = fs.readFileSync(goodPath);
  for (const encoded of [pkg.files[0].dataBase64 + 'ignored', pkg.files[0].dataBase64 + '\n']) {
    const bad = structuredClone(pkg);
    bad.files[0].dataBase64 = encoded;
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/api/update/stage') && r.request().method() === 'POST',
    );
    await page.locator('#updatePackageFile').setInputFiles({
      name: 'invalid.slupdate',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(bad)),
    });
    assert.equal((await response).status(), 400);
    await page.waitForFunction(() =>
      document.querySelector('#toast').textContent.includes('O pacote contém um ficheiro inválido'),
    );
    assert.deepEqual(fs.readFileSync(path.join(tmp, 'updates', 'staged-update.json')), goodMeta);
    assert.deepEqual(fs.readFileSync(goodPath), goodBytes);
    assert(await page.locator('#installUpdate').isVisible());
    assert((await fetch(baseURL + '/api/health')).ok);
  }
  const meta = JSON.parse(fs.readFileSync(path.join(tmp, 'updates', 'staged-update.json')));
  fs.appendFileSync(meta.packagePath, ' ');
  await page.locator('#installUpdate').click();
  await page.waitForTimeout(700);
  assert((await page.locator('#toast').textContent()).includes('update_staged_package_changed'));
  assert((await fetch(baseURL + '/api/health')).ok);
  await page.locator('#updatePackageFile').setInputFiles({
    name: 'e2e.slupdate',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(pkg)),
  });
  await page.locator('#installUpdate').waitFor();
  await page.locator('#installUpdate').click();
  await page.waitForTimeout(1200);
  assert((await fetch(baseURL + '/api/health')).ok, 'helper failure must leave backend alive');
  assert(
    (await page.locator('#toast').textContent()).includes('update_helper_start_failed'),
    'UI must report helper failure',
  );
  assert(
    !fs.existsSync(path.join(tmp, 'desktop-update-in-progress.json')),
    'failed launch must clear update marker',
  );
  const soakStarted = Date.now(),
    cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.collectGarbage');
  const metric = async () => {
    const m = await cdp.send('Performance.getMetrics');
    return Object.fromEntries(m.metrics.map((x) => [x.name, x.value]));
  };
  const beforeMetrics = await metric();
  let cycles = 0,
    navigations = 0,
    writes = 0,
    peakHeap = beforeMetrics.JSHeapUsedSize;
  const duration = Number(process.env.STAND_SOAK_DURATION_MS) || 0,
    reloadEvery = Math.max(1, Number(process.env.STAND_SOAK_RELOAD_EVERY) || 1);
  do {
    for (const name of links) {
      await nav(name);
      navigations++;
    }
    cycles++;
    if (duration) {
      await nav('fairs');
      await page.locator(`[data-open-fair="${verified.fair.id}"]`).first().click();
      await page.locator('#fairEdit').click();
      await page.locator('#fNotes').fill('Soak cycle ' + cycles);
      assert.equal(
        await page.locator('#fName').inputValue(),
        'E2E Feira Lisboa',
        'modal focus must not steal typing',
      );
      await save('#fairForm');
      writes++;
      const notes = await page.evaluate(async (id) => {
        const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
        return (await (await fetch('/api/records/fair/' + id, { headers: h })).json()).item.notes;
      }, verified.fair.id);
      assert.equal(notes, 'Soak cycle ' + cycles);
      if (cycles % reloadEvery === 0) {
        await page.reload();
        await page.locator('#app').waitFor();
      }
    }
    if (cycles % 5 === 0) {
      await cdp.send('HeapProfiler.collectGarbage');
      const m = await metric();
      peakHeap = Math.max(peakHeap, m.JSHeapUsedSize);
      console.log(
        'SOAK',
        JSON.stringify({
          elapsedMs: Date.now() - soakStarted,
          cycles,
          navigations,
          writes,
          heap: m.JSHeapUsedSize,
        }),
      );
    }
  } while (duration ? Date.now() - soakStarted < duration : cycles < 4);
  await cdp.send('HeapProfiler.collectGarbage');
  const afterMetrics = await metric();
  soak = {
    navigations,
    cycles,
    writes,
    reloadEvery,
    durationMs: Date.now() - soakStarted,
    heapBefore: beforeMetrics.JSHeapUsedSize,
    heapAfter: afterMetrics.JSHeapUsedSize,
    heapGrowth: afterMetrics.JSHeapUsedSize - beforeMetrics.JSHeapUsedSize,
    peakRetainedHeap: peakHeap,
    measurement: 'CDP Performance after explicit GC',
  };
  assert(soak.heapGrowth < 64 * 1024 * 1024, 'browser heap grew beyond soak budget');
  assert.deepEqual(errors, []);
  flowPassed = true;
  console.log(
    'PASS',
    JSON.stringify({
      pages: pages.length,
      fair: true,
      timeline: true,
      worker: true,
      team: true,
      task: true,
      upload: true,
      dossier: true,
      budget: true,
      cost: true,
      preparationApplicability: true,
      crudAndCancel: true,
      saveFailureAndRetry: true,
      smtpTimeoutThroughUI: true,
      planning: true,
      search: true,
      reloadPersistence: true,
      automations: true,
      digestRetryAndCancel: true,
      updateStage: true,
      invalidPackagePreservesValidStage: true,
      helperFailureKeepsApp: true,
      errors,
    }),
  );
} catch (e) {
  if (page) {
    fs.writeFileSync(path.join(tmp, 'failure.html'), await page.content());
    await page.screenshot({ path: path.join(tmp, 'failure.png'), fullPage: true });
  }
  console.error(e, log, errors);
  process.exitCode = 1;
} finally {
  fs.writeFileSync(
    path.join(tmp, 'result.json'),
    JSON.stringify({ flowPassed, errors, pages, soak }, null, 2),
  );
  await browser?.close();
  server.kill();
  smtpMock.close();
}
