import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
  { chromium } = require('playwright');
const release = path.resolve(process.env.STAND_RELEASE_WORK),
  work = path.resolve(process.env.STAND_INSTALL_TEST),
  runtime = path.resolve(process.env.STAND_RUNTIME_CACHE),
  baseline = path.resolve(process.env.STAND_BASELINE),
  install = path.join(work, 'installed'),
  data = path.join(work, 'userdata'),
  profile = path.join(work, 'profile'),
  appData = path.join(work, 'appdata');
for (const d of [work, path.join(profile, 'Desktop'), appData]) fs.mkdirSync(d, { recursive: true });
const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\StandLogistics',
  regBackup = path.join(work, 'previous-uninstall.reg'),
  existing = spawnSync('reg.exe', ['export', key, regBackup, '/y'], { encoding: 'utf8' }).status === 0;
const server = http.createServer((req, res) => {
  const file = path.join(runtime, path.basename(req.url));
  if (!fs.existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'Content-Length': fs.statSync(file).size });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const env = {
  ...process.env,
  STAND_INSTALL_DIR: install,
  STAND_DESKTOP_DATA_ROOT: data,
  STAND_INSTALLER_SILENT: '1',
  STAND_ELECTRON_BASE_URL: 'http://127.0.0.1:' + server.address().port,
  USERPROFILE: profile,
  APPDATA: appData,
  PSModulePath: path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'Modules'),
  STAND_DISABLE_EXTERNAL_BACKUP: '1',
};
delete env.STAND_INSTALLER_NO_START;
delete env.ELECTRON_RUN_AS_NODE;
const manifest = JSON.parse(fs.readFileSync(path.join(release, 'manifest.json'))),
  version = manifest.version,
  setup = path.join(release, `StandLogistics_v${version}_Setup.exe`),
  report = { version };
const hash = (b) => createHash('sha256').update(b).digest('hex'),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function run(file, args = []) {
  const p = spawn(file, args, { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  p.stdout.on('data', (d) => (log += d));
  p.stderr.on('data', (d) => (log += d));
  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      p.kill();
      reject(Error('process timeout: ' + log));
    }, 180000);
    p.on('exit', (code) => {
      clearTimeout(timer);
      resolve(code);
    });
    p.on('error', reject);
  });
  assert.equal(code, 0, log);
}
function compare() {
  for (const f of manifest.files)
    assert.equal(hash(fs.readFileSync(path.join(install, 'resources', 'app', f.path))), f.sha256, f.path);
  assert.deepEqual(
    snapshot(path.join(install, 'resources', 'app')),
    Object.fromEntries(manifest.files.map((f) => [f.path, f.sha256])),
  );
  report.completeApplicationFileSet = true;
}
function snapshot(dir, prefix = '') {
  const rows = {};
  if (!fs.existsSync(dir)) return rows;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name),
      rel = prefix + e.name;
    if (e.isDirectory()) Object.assign(rows, snapshot(file, rel + '/'));
    else rows[rel] = hash(fs.readFileSync(file));
  }
  return rows;
}
async function ready(expected = version) {
  for (let i = 0; i < 100; i++) {
    try {
      const r = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json')));
      if (r.version === expected && (await fetch('http://127.0.0.1:' + r.port + '/api/health')).ok) return r;
    } catch {}
    await sleep(500);
  }
  throw Error('automatic start not healthy');
}
async function stop() {
  const exe = path.join(install, 'Stand Logistics.exe').replaceAll("'", "''");
  const stopped = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-WindowStyle',
      'Hidden',
      '-Command',
      "$ErrorActionPreference='Stop';Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '" +
        exe +
        "' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
    ],
    { env, windowsHide: true, encoding: 'utf8' },
  );
  assert.equal(stopped.status, 0, stopped.stderr);
  await sleep(1200);
}

report.setupSha256 = hash(fs.readFileSync(setup));
const browser = await chromium.launch({ headless: true });
try {
  await run(setup);
  compare();
  report.cleanSetup = true;
  report.cleanByteExact = true;
  const r = await ready();
  report.cleanAutomaticBoot = true;
  assert(fs.existsSync(path.join(profile, 'Desktop', 'Stand Logistics.lnk')));
  assert(
    fs.existsSync(
      path.join(
        appData,
        'Microsoft',
        'Windows',
        'Start Menu',
        'Programs',
        'Stand Logistics',
        'Stand Logistics.lnk',
      ),
    ),
  );
  assert(
    spawnSync('reg.exe', ['query', key, '/v', 'DisplayVersion'], { encoding: 'utf8' }).stdout.includes(
      version,
    ),
  );
  report.shortcutsAndRegistry = true;
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + r.port);
  await page.locator('#app').waitFor();
  await page.locator('button[data-page="fairs"]').click();
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('Installer preservation E2E');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  await page.close();
  await stop();
  let before = snapshot(path.join(data, 'data'));
  for (const name of [
    'app',
    'public',
    'assets',
    'desktop/main.cjs',
    'desktop/preload.cjs',
    'desktop/bin',
    'package.json',
    'VERSION.txt',
  ])
    fs.cpSync(path.join(baseline, name), path.join(install, 'resources', 'app', name), { recursive: true });
  if (process.env.STAND_TEST_BOOT_BASELINE === '1') {
    const oldVersion = JSON.parse(fs.readFileSync(path.join(baseline, 'package.json'))).version;
    await run(path.join(install, 'Uninstall Stand Logistics.exe'), ['/start']);
    const oldReady = await ready(oldVersion);
    const oldPage = await browser.newPage();
    await oldPage.goto('http://127.0.0.1:' + oldReady.port);
    await oldPage.locator('#app').waitFor();
    await oldPage.locator('button[data-page="fairs"]').click();
    await oldPage.locator('#newFair').click();
    await oldPage.locator('#fName').fill('Created in original v' + oldVersion);
    await oldPage.locator('#fairForm .primary').click();
    await oldPage.locator('#fairForm').waitFor({ state: 'hidden' });
    await oldPage.close();
    await stop();
    before = snapshot(path.join(data, 'data'));
    report.originalBaselineBoot = oldVersion;
  }
  env.STAND_INSTALLER_NO_START = '1';
  await run(setup);
  compare();
  assert.deepEqual(snapshot(path.join(data, 'data')), before);
  report.installationWhileStoppedDataByteExact = true;
  delete env.STAND_INSTALLER_NO_START;
  await run(setup);
  compare();
  report.overInstallFrom = JSON.parse(fs.readFileSync(path.join(baseline, 'package.json'))).version;
  report.overInstallByteExact = true;
  const r2 = await ready();
  report.overInstallAutomaticBoot = true;
  const next = await browser.newPage();
  await next.goto('http://127.0.0.1:' + r2.port);
  await next.locator('#app').waitFor();
  await next.locator('button[data-page="fairs"]').click();
  await next.getByText('Installer preservation E2E', { exact: true }).first().waitFor();
  if (report.originalBaselineBoot)
    await next
      .getByText('Created in original v' + report.originalBaselineBoot, { exact: true })
      .first()
      .waitFor();
  await next.close();
  await stop();
  report.userRecordsPreserved = true;
  if (process.env.STAND_SETUP_FAULT) {
    const beforeProgram = snapshot(install),
      oldReady = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json')));
    fs.rmSync(path.join(data, 'desktop-ready.json'), { force: true });
    const failed = spawn(process.env.STAND_SETUP_FAULT, [], { env, windowsHide: true, stdio: 'ignore' }),
      code = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          failed.kill();
          reject(Error('fault Setup timeout'));
        }, 120000);
        failed.once('exit', (c) => {
          clearTimeout(timer);
          resolve(c);
        });
        failed.once('error', reject);
      });
    assert.notEqual(code, 0);
    await ready();
    assert.deepEqual(snapshot(install), beforeProgram);
    const restoredPage = await browser.newPage();
    const recovered = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json')));
    await restoredPage.goto('http://127.0.0.1:' + recovered.port);
    await restoredPage.locator('#app').waitFor();
    await restoredPage.locator('button[data-page="fairs"]').click();
    await restoredPage.getByText('Installer preservation E2E', { exact: true }).first().waitFor();
    await restoredPage.close();
    await stop();
    report.failedSetupProgramByteExact = true;
    report.failedSetupPriorBoot = true;
    report.failedSetupUserRecordsPreserved = true;
  }
  // Exercise the installed bootstrap with a missing application directory and durable recovery journal.
  const appRoot = path.join(install, 'resources', 'app'),
    updates = path.join(data, 'updates'),
    saved = appRoot + '.update.previous',
    snap = path.join(updates, 'rollback', 'bootstrap-proof');
  fs.mkdirSync(path.dirname(snap), { recursive: true });
  fs.cpSync(appRoot, snap, { recursive: true });
  fs.renameSync(appRoot, saved);
  fs.writeFileSync(
    path.join(updates, 'update-transaction.jsonl'),
    JSON.stringify({
      root: appRoot,
      snapshot: snap,
      stage: appRoot + '.update.tmp',
      previous: saved,
      from: version,
      to: '0.41.2',
      phase: 'swapping',
      helperPid: 2147483647,
      helperPath: path.join(data, 'updates', 'recovery-helper.exe'),
    }) + '\n',
  );
  fs.copyFileSync(
    path.join(snap, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe'),
    path.join(updates, 'recovery-helper.exe'),
  );
  fs.writeFileSync(path.join(data, 'desktop-update-in-progress.json'), '{}');
  await run(path.join(install, 'Uninstall Stand Logistics.exe'), ['/start']);
  await ready();
  compare();
  assert(!fs.existsSync(path.join(updates, 'update-transaction.jsonl')));
  report.bootstrapMissingRootRecovery = true;
  await stop();
  const personal = snapshot(path.join(data, 'data'));
  await run(path.join(install, 'Uninstall Stand Logistics.exe'), ['/uninstall']);
  for (let i = 0; i < 100 && fs.existsSync(install); i++) await sleep(200);
  assert(!fs.existsSync(install), 'installation must be removed');
  assert.deepEqual(snapshot(path.join(data, 'data')), personal);
  assert(!fs.existsSync(path.join(profile, 'Desktop', 'Stand Logistics.lnk')));
  assert(spawnSync('reg.exe', ['query', key], { encoding: 'utf8' }).status !== 0);
  report.nativeUninstall = true;
  report.uninstallPreservesDataByteExact = true;
  report.uninstallRemovesRegistration = true;
  console.log('PASS', JSON.stringify(report));
} finally {
  await stop();
  fs.writeFileSync(path.join(work, 'installer-result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  server.close();
  spawnSync('reg.exe', ['delete', key, '/f']);
  if (existing) assert.equal(spawnSync('reg.exe', ['import', regBackup]).status, 0);
}
