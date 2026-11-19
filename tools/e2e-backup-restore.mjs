import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-restore-ui'),
  port = 4299,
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
    STAND_PORT: String(port),
    STAND_HOST: '127.0.0.1',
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
let cancel = false;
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
  page.on('dialog', (d) => (cancel ? d.dismiss() : d.accept()));
  await page.goto(base);
  await page.locator('#app').waitFor();
  const nav = async (n) => {
    await page.locator(`button[data-page="${n}"]`).click();
    await page.waitForFunction(() => document.querySelector('#view')?.getAttribute('aria-busy') === 'false');
  };
  await nav('fairs');
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('Restorable UI Fair');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  const call = async (url, method = 'GET', json) =>
    page.evaluate(
      async ({ url, method, json }) => {
        const r = await fetch('/api' + url, {
          method,
          headers: {
            Authorization: 'Bearer ' + localStorage.getItem('slLiteToken'),
            'Content-Type': 'application/json',
          },
          body: json ? JSON.stringify(json) : undefined,
        });
        return r.json();
      },
      { url, method, json },
    );
  const fair = (await call('/records/fair')).items[0];
  const attachment = await call('/attachments', 'POST', {
    entityType: 'fair',
    entityId: fair.id,
    fairId: fair.id,
    fileName: 'restore.txt',
    mimeType: 'text/plain',
    dataBase64: Buffer.from('original attachment').toString('base64'),
  });
  assert(attachment.ok);
  await nav('settings');
  const backupResponse = page.waitForResponse(
    (r) => r.url().endsWith('/api/backup') && r.request().method() === 'POST',
  );
  await page.locator('#backupNow').click();
  const backup = await (await backupResponse).json();
  const name = path.basename(backup.folder);
  await page.locator(`[data-restore-backup="${name}"]`).waitFor();
  await nav('fairs');
  await page.locator('[data-open-fair]').first().click();
  await page.locator('#fairEdit').click();
  await page.locator('#fName').fill('Current UI Fair');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  await nav('settings');
  cancel = true;
  await page.locator(`[data-restore-backup="${name}"]`).click();
  assert.equal((await call('/records/fair')).items[0].name, 'Current UI Fair');
  cancel = false;
  const rows = (await call('/attachments')).items,
    saved = path.join(tmp, 'backups', name, 'files', rows[0].relative_path);
  fs.writeFileSync(saved, 'corrupt attachment!');
  const restoreResponse = page.waitForResponse((r) => r.url().endsWith('/api/backup/restore'));
  await page.locator(`[data-restore-backup="${name}"]`).click();
  assert.equal((await restoreResponse).status(), 400);
  await page.waitForFunction(() =>
    document.querySelector('#toast').textContent.includes('Falha no restauro'),
  );
  assert.equal((await call('/records/fair')).items[0].name, 'Current UI Fair');
  assert.equal(
    fs.readFileSync(path.join(tmp, 'data/files', rows[0].relative_path), 'utf8'),
    'original attachment',
  );
  fs.writeFileSync(saved, 'original attachment');
  fs.rmSync(path.join(tmp, 'data/files'), { recursive: true, force: true });
  await page.locator(`[data-restore-backup="${name}"]`).waitFor();
  const goodResponse = page.waitForResponse((r) => r.url().endsWith('/api/backup/restore'));
  await page.locator(`[data-restore-backup="${name}"]`).click();
  assert.equal((await goodResponse).status(), 200);
  await page.waitForTimeout(1400);
  await page.locator('#app').waitFor();
  assert.equal((await call('/records/fair')).items[0].name, 'Restorable UI Fair');
  assert.equal(
    fs.readFileSync(path.join(tmp, 'data/files', rows[0].relative_path), 'utf8'),
    'original attachment',
  );
  assert(!fs.existsSync(path.join(tmp, 'data/restore-transaction.json')));
  await nav('settings');
  fs.writeFileSync(path.join(tmp, 'data/files', rows[0].relative_path), 'corrupt current file');
  const damagedResponse = page.waitForResponse((r) => r.url().endsWith('/api/backup/restore'));
  await page.locator(`[data-restore-backup="${name}"]`).click();
  assert.equal((await damagedResponse).status(), 200);
  await page.waitForTimeout(1400);
  await page.locator('#app').waitFor();
  assert.equal(
    fs.readFileSync(path.join(tmp, 'data/files', rows[0].relative_path), 'utf8'),
    'original attachment',
  );
  const safety = fs
    .readdirSync(path.join(tmp, 'backups'))
    .filter((n) => !n.startsWith('.'))
    .map((n) => JSON.parse(fs.readFileSync(path.join(tmp, 'backups', n, 'backup.json'), 'utf8')));
  assert(
    safety.some(
      (b) =>
        b.reason === 'pre-restore' &&
        b.verification.ok === false &&
        b.verification.issues.some((i) => i.kind === 'missing_file'),
    ),
  );
  assert(
    safety.some(
      (b) =>
        b.reason === 'pre-restore' &&
        b.verification.ok === false &&
        b.verification.issues.some((i) => i.kind === 'hash_mismatch'),
    ),
  );
  assert.deepEqual(errors, []);
  Object.assign(report, {
    passed: true,
    backupThroughUI: true,
    cancelPreservesState: true,
    corruptBackupRefusedThroughUI: true,
    retryRestoresRecordsAndAttachment: true,
    missingCurrentFilesRecovered: true,
    corruptCurrentFileRecovered: true,
    incompleteSafetyCopiesMarkedUnhealthy: true,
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
