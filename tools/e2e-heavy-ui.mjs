import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-heavy-ui'),
  port = 3699,
  base = 'http://127.0.0.1:' + port;
const seeded = spawnSync(process.execPath, ['tests/real-life-stress.mjs'], {
  cwd: root,
  env: { ...process.env, STAND_STRESS_RETAIN: '1' },
  encoding: 'utf8',
  timeout: 180000,
});
assert.equal(seeded.status, 0, seeded.stderr);
console.log(seeded.stdout.trim());
const require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
  { chromium } = require('playwright');
const server = spawn(process.execPath, ['app/server.mjs'], {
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
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));
let browser, page;
const errors = [],
  report = {
    passed: false,
    pages: [],
    seed: JSON.parse(fs.readFileSync(path.join(root, 'tests', 'STRESS-3-YEARS-v0.31.7-Lite.json'))),
  };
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
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    return Object.fromEntries(
      (await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]),
    );
  };
  const before = await metrics();
  const nav = async (name) => {
    const started = Date.now();
    await page.locator(`button[data-page="${name}"]`).click();
    await page.waitForFunction(() => document.querySelector('#view')?.getAttribute('aria-busy') === 'false');
    const text = await page.locator('#view').innerText();
    assert(!text.includes('Não foi possível abrir esta página'), name);
    const timeMs = Date.now() - started;
    assert(timeMs < 20000, name + ' took ' + timeMs + 'ms');
    report.pages.push({ name, timeMs, tableRows: await page.locator('#view tbody tr').count() });
  };
  const links = await page.locator('button[data-page]').evaluateAll((xs) => xs.map((x) => x.dataset.page));
  for (let cycle = 0; cycle < 3; cycle++) for (const name of links) await nav(name);
  await nav('fairs');
  await page.locator('#fairState').selectOption('all');
  await page.locator('#fairQ').fill('Feira 2028-36');
  await page.locator('[data-open-fair="f0108"]').click();
  await page.locator('#fairDossier').waitFor();
  await page.locator('#fairEdit').click();
  assert.equal(await page.locator('#fName').inputValue(), 'Feira 2028-36');
  await page.locator('#fNotes').fill('Saved with a three-year dataset');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  await page.reload();
  await page.locator('#app').waitFor();
  await page.keyboard.press('Control+k');
  await page.locator('#globalQ').fill('Feira 2028-36');
  await page.locator('[data-search-index]').first().click();
  await page.locator('#fairDossier').waitFor();
  const saved = await page.evaluate(async () => {
    const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return (await (await fetch('/api/records/fair/f0108', { headers: h })).json()).item;
  });
  assert.equal(saved.notes, 'Saved with a three-year dataset');
  const after = await metrics();
  assert(after.JSHeapUsedSize - before.JSHeapUsedSize < 64 * 1024 * 1024);
  assert.deepEqual(errors, []);
  Object.assign(report, {
    passed: true,
    heavyDossier: true,
    uiSaveAndReload: true,
    commandPalette: true,
    errors,
    heapBefore: before.JSHeapUsedSize,
    heapAfter: after.JSHeapUsedSize,
    maxPageMs: Math.max(...report.pages.map((x) => x.timeMs)),
    navigations: report.pages.length,
  });
  console.log(
    'PASS',
    JSON.stringify({
      passed: report.passed,
      navigations: report.navigations,
      maxPageMs: report.maxPageMs,
      heapAfter: report.heapAfter,
    }),
  );
} catch (e) {
  console.error(e, log);
  if (page) {
    await page.screenshot({ path: path.join(tmp, 'failure.png'), fullPage: true });
    fs.writeFileSync(path.join(tmp, 'failure.html'), await page.content());
  }
  process.exitCode = 1;
} finally {
  fs.writeFileSync(path.join(tmp, 'result.json'), JSON.stringify(report, null, 2));
  await browser?.close();
  server.kill();
}
