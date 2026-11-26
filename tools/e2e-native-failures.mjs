import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
  { chromium } = require('playwright'),
  source = path.resolve(import.meta.dirname, '..'),
  runtime = path.resolve(process.env.STAND_E2E_RUNTIME),
  data = path.resolve(process.env.STAND_E2E_DATA),
  appRoot = path.join(runtime, 'resources', 'app'),
  version = JSON.parse(fs.readFileSync(path.join(source, 'package.json'))).version;
fs.mkdirSync(data, { recursive: true });
fs.mkdirSync(appRoot, { recursive: true });
const entries = [
  'app',
  'public',
  'assets',
  'desktop/main.cjs',
  'desktop/preload.cjs',
  'desktop/pdf-export.cjs',
  'desktop/data-dir.cjs',
  'desktop/bin',
  'package.json',
  'VERSION.txt',
];
for (const name of entries) fs.cpSync(path.join(source, name), path.join(appRoot, name), { recursive: true });
fs.rmSync(path.join(runtime, 'resources', 'default_app.asar'), { force: true });
const env = {
    ...process.env,
    STAND_DESKTOP_DATA_ROOT: data,
    STAND_DISABLE_EXTERNAL_BACKUP: '1',
    STAND_UPDATER_READY_TIMEOUT_MS: '5000',
  },
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
delete env.ELECTRON_RUN_AS_NODE;
const browser = await chromium.launch({ headless: true }),
  report = {};
let initial;
function start() {
  fs.rmSync(path.join(data, 'desktop-ready.json'), { force: true });
  initial = spawn(path.join(runtime, 'Stand Logistics.exe'), [], { env, windowsHide: true, stdio: 'ignore' });
}
async function ready() {
  for (let i = 0; i < 140; i++) {
    try {
      const r = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json')));
      if (r.version === version && (await fetch('http://127.0.0.1:' + r.port + '/api/health')).ok) return r;
    } catch {}
    await sleep(250);
  }
  throw Error('not healthy');
}
const digest = (b) => createHash('sha256').update(b).digest('hex');
function snapshot(dir, prefix = '') {
  const rows = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name),
      rel = prefix + e.name;
    if (e.isDirectory()) Object.assign(rows, snapshot(file, rel + '/'));
    else rows[rel] = digest(fs.readFileSync(file));
  }
  return rows;
}
async function settings() {
  const r = await ready(),
    page = await browser.newPage();
  page.on('dialog', (d) => d.accept());
  await page.goto('http://127.0.0.1:' + r.port);
  await page.locator('#app').waitFor();
  await page.locator('button[data-page="settings"]').click();
  return page;
}
const mk = (file, content) => ({
  path: file,
  size: content.length,
  sha256: digest(content),
  dataBase64: content.toString('base64'),
});
async function stage(page, broken = false) {
  const target = '9.0.0',
    files = [
      mk('app/version.mjs', Buffer.from(`export const APP_VERSION='${target}';\n`)),
      mk(
        'package.json',
        Buffer.from(
          JSON.stringify({
            ...JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'))),
            version: target,
          }),
        ),
      ),
    ];
  if (broken)
    files.push(
      mk(
        'desktop/main.cjs',
        Buffer.from("require('electron').app.whenReady().then(()=>require('electron').app.exit(55));\n"),
      ),
    );
  const pkg = {
    format: 'stand-logistics-update-v1',
    product: 'Stand Logistics',
    version: target,
    schemaVersion: 3,
    rollbackSafe: true,
    files,
    remove: [],
  };
  await page.locator('#updatePackageFile').setInputFiles({
    name: 'failure.slupdate',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(pkg)),
  });
  await page.locator('#installUpdate').waitFor();
  await page.locator('#installUpdate').click();
}
try {
  start();
  let page = await settings();
  const original = snapshot(appRoot);
  fs.writeFileSync(path.join(data, 'data', 'personal-sentinel.txt'), 'Preserve user bytes');
  const began = Date.now();
  await stage(page, true);
  for (let i = 0; i < 240; i++) {
    await sleep(250);
    try {
      const r = JSON.parse(fs.readFileSync(path.join(data, 'data', 'update-result.json')));
      if (Date.parse(r.at) >= began && r.message.includes('revertida automaticamente')) {
        report.autoRollbackResult = r;
        break;
      }
    } catch {}
  }
  assert(report.autoRollbackResult, 'automatic rollback must finish');
  assert.equal(report.autoRollbackResult.ok, false);
  await ready();
  assert.deepEqual(snapshot(appRoot), original);
  assert.equal(
    fs.readFileSync(path.join(data, 'data', 'personal-sentinel.txt'), 'utf8'),
    'Preserve user bytes',
  );
  assert(!fs.existsSync(path.join(data, 'desktop-update-in-progress.json')));
  assert(!fs.existsSync(path.join(data, 'updates', 'update-transaction.jsonl')));
  report.failedHealthPriorBoot = true;
  report.autoRollbackProgramByteExact = true;
  await page.close();
  page = await settings();
  await stage(page, false);
  const journal = path.join(data, 'updates', 'update-transaction.jsonl');
  let tx;
  for (let i = 0; i < 400; i++) {
    try {
      const lines = fs.readFileSync(journal, 'utf8').trim().split('\n');
      tx = JSON.parse(lines.at(-1));
      if (tx.phase === 'prepared') break;
    } catch {}
    await sleep(5);
  }
  assert.equal(tx?.phase, 'prepared', 'must interrupt actual helper after payload validation');
  assert.equal(
    spawnSync('taskkill.exe', ['/PID', String(tx.helperPid), '/F'], { windowsHide: true }).status,
    0,
  );
  report.realHelperKilled = true;
  await sleep(1500);
  await page.close();
  const oldDesktop = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json'))).pid;
  try {
    process.kill(oldDesktop, 0);
    assert.equal(
      spawnSync('taskkill.exe', ['/PID', String(oldDesktop), '/T', '/F'], { windowsHide: true }).status,
      0,
    );
  } catch (e) {
    if (e.code !== 'ESRCH') throw e;
  }
  await sleep(1000);
  report.applicationStoppedAfterHelperCrash = true;
  start();
  await ready();
  assert.deepEqual(snapshot(appRoot), original);
  assert(!fs.existsSync(journal));
  assert(!fs.existsSync(path.join(data, 'desktop-update-in-progress.json')));
  page = await settings();
  const status = await page.evaluate(async () => {
    const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
    return await (await fetch('/api/update/status', { headers: h })).json();
  });
  assert.equal(status.busy, false);
  report.interruptedPreparedRecovery = true;
  report.noStaleUpdateLock = true;
  report.userDataPreserved = true;
  await page.close();
  console.log('PASS', JSON.stringify(report));
} finally {
  fs.writeFileSync(path.join(data, 'native-failures-result.json'), JSON.stringify(report, null, 2));
  await browser.close();
  const exe = path.join(runtime, 'Stand Logistics.exe').replaceAll("'", "''");
  spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-WindowStyle',
      'Hidden',
      '-Command',
      `Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '${exe}' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
    ],
    { env, windowsHide: true },
  );
  initial?.kill();
}
