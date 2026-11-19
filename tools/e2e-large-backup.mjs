import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-large-backup-ui'),
  port = 4799,
  base = 'http://127.0.0.1:' + port;
assert(tmp.startsWith(path.join(root, 'tests') + path.sep));
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const payload = Buffer.alloc(20 * 1024 * 1024, 17),
  digest = (b) => createHash('sha256').update(b).digest('hex'),
  expected = digest(payload),
  require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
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
const errors = [],
  report = { passed: false };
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
  page.on('dialog', (d) => d.accept());
  await page.goto(base);
  await page.locator('#app').waitFor();
  const nav = async (n) => {
    await page.locator(`button[data-page="${n}"]`).click();
    await page.waitForFunction(() => document.querySelector('#view')?.getAttribute('aria-busy') === 'false');
  };
  await nav('fairs');
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('Large attachment recovery');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  await page.locator('[data-open-fair]').first().click();
  await page.locator('[data-fair-tab="tudo"]').click();
  await page.locator('#fairAddFile').click();
  await page
    .locator('#efFile')
    .setInputFiles({ name: 'large-evidence.bin', mimeType: 'application/octet-stream', buffer: payload });
  const uploadResponse = page.waitForResponse(
    (r) => r.url().includes('/api/attachments/raw') && r.request().method() === 'POST',
  );
  await page.locator('#entityUpload .primary').click();
  assert.equal((await uploadResponse).status(), 201);
  await page.locator('#entityUpload').waitFor({ state: 'hidden' });
  const rows = await page.evaluate(async () => {
    const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return (await (await fetch('/api/attachments', { headers: h })).json()).items;
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].size, payload.length);
  assert.equal(rows[0].sha256, expected);
  const live = path.join(tmp, 'data', 'files', rows[0].relative_path);
  assert.equal(digest(fs.readFileSync(live)), expected);
  await nav('settings');
  const backupResponse = page.waitForResponse(
    (r) => r.url().endsWith('/api/backup') && r.request().method() === 'POST',
  );
  const started = Date.now();
  await page.locator('#backupNow').click();
  const backup = await (await backupResponse).json();
  assert(backup.ok);
  const name = path.basename(backup.folder);
  await page.locator(`[data-restore-backup="${name}"]`).waitFor();
  assert.equal(digest(fs.readFileSync(path.join(backup.folder, 'files', rows[0].relative_path))), expected);
  const fd = fs.openSync(live, 'r+');
  try {
    fs.writeSync(fd, Buffer.from([99]), 0, 1, 0);
  } finally {
    fs.closeSync(fd);
  }
  const restored = page.waitForResponse((r) => r.url().endsWith('/api/backup/restore'));
  await page.locator(`[data-restore-backup="${name}"]`).click();
  assert.equal((await restored).status(), 200);
  await page.waitForTimeout(1400);
  await page.locator('#app').waitFor();
  assert.equal(digest(fs.readFileSync(live)), expected);
  assert(!fs.existsSync(path.join(tmp, 'data', 'restore-transaction.json')));
  assert.deepEqual(errors, []);
  Object.assign(report, {
    passed: true,
    bytes: payload.length,
    rawUploadThroughUI: true,
    backupThroughUI: true,
    corruptCurrentAttachmentRestored: true,
    sha256: expected,
    byteExact: true,
    durationMs: Date.now() - started,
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
