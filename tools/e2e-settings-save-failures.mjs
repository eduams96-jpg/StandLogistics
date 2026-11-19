import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-settings-retry'),
  port = 4199,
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
    STAND_TEST_AUTOCREATE_ADMIN: '1',
    STAND_DATA_DIR: path.join(tmp, 'data'),
    STAND_BACKUP_DIR: path.join(tmp, 'backups'),
    STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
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
  const login = fs.readFileSync(path.join(tmp, 'login.txt'), 'utf8');
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.locator('#loginEmail').fill(login.match(/Email: (.+)/)[1].trim());
  await page.locator('#loginPassword').fill(login.match(/Password: (.+)/)[1].trim());
  await page.locator('#loginForm button').click();
  await page.locator('button[data-page="settings"]').click();
  await page.locator('#configureSmtp').click();
  async function failThenRetry({ form, url, method, fields }) {
    for (const [id, value] of Object.entries(fields)) await page.locator('#' + id).fill(value);
    let requests = 0;
    await page.route('**' + url, async (route) => {
      if (route.request().method() !== method) return route.continue();
      requests++;
      if (requests === 1) {
        await new Promise((r) => setTimeout(r, 300));
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'test_service_unavailable' }),
        });
      }
      return route.continue();
    });
    const button = page.locator(form + ' .primary');
    await button.dblclick();
    await page.waitForFunction(() =>
      document.querySelector('#toast').textContent.includes('Não foi possível guardar'),
    );
    assert.equal(requests, 1);
    for (const [id, value] of Object.entries(fields))
      assert.equal(await page.locator('#' + id).inputValue(), value);
    assert(await button.isEnabled());
    await button.click();
    await page.locator(form).waitFor({ state: 'hidden' });
    assert.equal(requests, 2);
    await page.unroute('**' + url);
  }
  await failThenRetry({
    form: '#smtpForm',
    url: '/api/email/config',
    method: 'PUT',
    fields: {
      smtpHost: 'smtp.invalid',
      smtpPort: '587',
      smtpUser: 'fixture@example.invalid',
      smtpFrom: 'fixture@example.invalid',
      smtpPassword: 'FixturePassword123!',
    },
  });
  const status = await page.evaluate(async () => {
    const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return (await fetch('/api/email/status', { headers: h })).json();
  });
  assert.equal(status.host, 'smtp.invalid');
  assert(status.passwordSet);
  assert(
    !fs.readFileSync(path.join(tmp, 'data', 'smtp-config.json'), 'utf8').includes('FixturePassword123!'),
  );
  await page.locator('#newUser').click();
  await failThenRetry({
    form: '#systemUserForm',
    url: '/api/users',
    method: 'POST',
    fields: { suName: 'Retry account', suEmail: 'retry@example.invalid', suPassword: 'AccountPassword123!' },
  });
  await page.getByText('retry@example.invalid', { exact: true }).waitFor();
  const users = await page.evaluate(async () => {
    const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return (await fetch('/api/users', { headers: h })).json();
  });
  assert.equal(users.items.filter((u) => u.email === 'retry@example.invalid').length, 1);
  assert.deepEqual(errors, []);
  Object.assign(report, {
    passed: true,
    smtpSaveFailureRetry: true,
    smtpSecretProtected: true,
    userSaveFailureRetry: true,
    noDuplicateWrites: true,
    externalEmailSent: false,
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
