import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-permissions-ui'),
  port = 4699,
  base = 'http://127.0.0.1:' + port;
assert(tmp.startsWith(path.join(root, 'tests') + path.sep));
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
const env = {
  ...process.env,
  STAND_DESKTOP: '0',
  STAND_TEST_AUTOCREATE_ADMIN: '1',
  STAND_HOST: '127.0.0.1',
  STAND_PORT: String(port),
  STAND_LOGIN_FILE: path.join(tmp, 'login.txt'),
  STAND_DATA_DIR: path.join(tmp, 'data'),
  STAND_BACKUP_DIR: path.join(tmp, 'backups'),
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
};
const child = spawn(process.execPath, ['app/server.mjs'], { cwd: root, env, stdio: 'ignore' }),
  require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
  { chromium } = require('playwright');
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
  await page.goto(base);
  const login = async (email, password) => {
    await page.locator('#loginEmail').fill(email);
    await page.locator('#loginPassword').fill(password);
    await page.locator('#loginForm button').click();
    await page.locator('#app').waitFor({ state: 'visible' });
  };
  const nav = async (n) => {
    await page.locator(`button[data-page="${n}"]`).click();
    await page.waitForFunction(() => document.querySelector('#view')?.getAttribute('aria-busy') === 'false');
  };
  const credentials = fs.readFileSync(env.STAND_LOGIN_FILE, 'utf8');
  await login(credentials.match(/Email: (.+)/)[1].trim(), credentials.match(/Password: (.+)/)[1].trim());
  await nav('settings');
  for (const role of ['editor', 'viewer']) {
    await page.locator('#newUser').click();
    await page.locator('#suName').fill(role);
    await page.locator('#suEmail').fill(role + '@test.local');
    await page.locator('#suRole').selectOption(role);
    await page.locator('#suPassword').fill('RolePassword123!');
    await page.locator('#systemUserForm .primary').click();
    await page.locator('#systemUserForm').waitFor({ state: 'hidden' });
    await page.locator('#newUser').waitFor();
  }
  await page.locator('#logoutBtn').click();
  await login('editor@test.local', 'RolePassword123!');
  await nav('fairs');
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('Editor created fair');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  await nav('settings');
  for (const id of ['newUser', 'backupNow', 'configureSmtp', 'selectUpdate'])
    assert.equal(await page.locator('#' + id).count(), 0, id);
  await page.locator('#logoutBtn').click();
  await login('viewer@test.local', 'RolePassword123!');
  await nav('fairs');
  assert.equal(await page.locator('#newFair').count(), 0);
  await page.locator('[data-open-fair]').first().click();
  await page.locator('#fairEdit').click();
  await page.locator('#fName').fill('Forbidden edit');
  const denied = page.waitForResponse(
    (r) => r.url().includes('/api/records/fair/') && r.request().method() === 'PATCH',
  );
  await page.locator('#fairForm .primary').click();
  assert.equal((await denied).status(), 403);
  await page.waitForFunction(() =>
    document.querySelector('#toast')?.textContent.includes('Não foi possível guardar'),
  );
  assert.equal(await page.locator('#fName').inputValue(), 'Forbidden edit');
  await page.locator('#fairForm [data-close]').click();
  await page.reload();
  await page.locator('#app').waitFor({ state: 'visible' });
  await nav('fairs');
  await page.getByText('Editor created fair', { exact: true }).first().waitFor();
  assert.equal(await page.getByText('Forbidden edit', { exact: true }).count(), 0);
  await nav('settings');
  for (const id of ['newUser', 'backupNow', 'configureSmtp', 'selectUpdate'])
    assert.equal(await page.locator('#' + id).count(), 0, id);
  assert.deepEqual(errors, []);
  Object.assign(report, {
    passed: true,
    usersCreatedThroughUI: true,
    editorWrites: true,
    viewerReads: true,
    viewerWriteDenied: true,
    deniedFormPreserved: true,
    adminActionsHidden: true,
    reloadPreservesOriginal: true,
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
