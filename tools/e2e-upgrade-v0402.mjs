import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const require = createRequire(process.env.STAND_NODE_PACKAGES + '/package.json'),
  { chromium } = require('playwright');
const source = path.resolve(import.meta.dirname, '..'),
  baseline = path.resolve(process.env.STAND_BASELINE),
  runtime = path.resolve(process.env.STAND_E2E_RUNTIME),
  data = path.resolve(process.env.STAND_E2E_DATA),
  appRoot = path.join(runtime, 'resources', 'app');
function runtimeTree(dir, prefix = '') {
  const out = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, e.name),
      rel = prefix + e.name;
    if (e.isDirectory()) Object.assign(out, runtimeTree(file, rel + '/'));
    else out[rel] = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  }
  return out;
}
const entries = [
  'app',
  'public',
  'assets',
  'desktop/main.cjs',
  'desktop/preload.cjs',
  'desktop/bin',
  'package.json',
  'VERSION.txt',
];
const sourceVersion = JSON.parse(fs.readFileSync(path.join(source, 'package.json'))).version,
  baselineVersion = JSON.parse(fs.readFileSync(path.join(baseline, 'package.json'))).version,
  targetVersion = process.env.STAND_TARGET_VERSION || '0.41.0';
fs.mkdirSync(data, { recursive: true });
const files = [];
function walk(dir, prefix = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + e.name,
      full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, rel + '/');
    else {
      let b = fs.readFileSync(full);
      if (['app/version.mjs', 'public/index.html', 'package.json', 'VERSION.txt'].includes(rel))
        b = Buffer.from(b.toString().replaceAll(sourceVersion, targetVersion));
      files.push({
        path: rel,
        size: b.length,
        sha256: createHash('sha256').update(b).digest('hex'),
        dataBase64: b.toString('base64'),
      });
    }
  }
}
const candidate = path.join(data, 'candidate');
fs.mkdirSync(candidate, { recursive: true });
// O candidato vem do código atual (inclui módulos que a base antiga não tem); a base usa só `entries`.
for (const name of [...entries, 'desktop/pdf-export.cjs', 'desktop/data-dir.cjs'])
  fs.cpSync(path.join(source, name), path.join(candidate, name), { recursive: true });
walk(candidate);
const pkg = process.env.STAND_UPDATE_PACKAGE
  ? fs.readFileSync(process.env.STAND_UPDATE_PACKAGE)
  : Buffer.from(
      JSON.stringify({
        format: 'stand-logistics-update-v1',
        product: 'Stand Logistics',
        version: targetVersion,
        schemaVersion: 3,
        minVersion: '0.40.2',
        rollbackSafe: true,
        files,
        remove: [],
      }),
    );
if (process.env.STAND_UPDATE_PACKAGE) {
  const actual = JSON.parse(pkg);
  assert.equal(actual.version, targetVersion);
  assert.deepEqual(
    actual.files.map(({ dataBase64, ...f }) => f),
    files.map(({ dataBase64, ...f }) => f),
  );
}
assert(appRoot === path.join(runtime, 'resources', 'app'));
fs.rmSync(appRoot, { recursive: true, force: true });
fs.mkdirSync(appRoot, { recursive: true });
for (const name of entries)
  fs.cpSync(path.join(baseline, name), path.join(appRoot, name), { recursive: true });
fs.mkdirSync(path.join(runtime, 'resources', 'updater'), { recursive: true });
fs.copyFileSync(
  path.join(baseline, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe'),
  path.join(runtime, 'resources', 'updater', 'StandLogisticsDesktopUpdater.exe'),
);
const bridge = process.env.STAND_USE_COMPAT_BRIDGE === '1';
const initial = spawn(path.join(runtime, 'Stand Logistics.exe'), [], {
  cwd: runtime,
  env: { ...process.env, STAND_DESKTOP_DATA_ROOT: data, STAND_DISABLE_EXTERNAL_BACKUP: '1' },
  windowsHide: true,
  stdio: 'ignore',
});
let initialReady;
for (let i = 0; i < 120; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    initialReady = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json')));
    if (initialReady.version === baselineVersion) break;
  } catch {}
}
assert.equal(initialReady?.version, baselineVersion);
const initialBrowser = await chromium.launch({ headless: true });
let report = {
  target: targetVersion,
  baseline: baselineVersion,
  packageSha256: createHash('sha256').update(pkg).digest('hex'),
  payloadFiles: files.map(({ dataBase64, ...file }) => file),
  updaterHash: createHash('sha256')
    .update(fs.readFileSync(path.join(baseline, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe')))
    .digest('hex'),
};
try {
  const page = await initialBrowser.newPage();
  await page.goto('http://127.0.0.1:' + initialReady.port);
  page.on('dialog', (d) => d.accept());
  await page.locator('#app').waitFor();
  await page.locator('button[data-page="fairs"]').click();
  await page.locator('#newFair').click();
  await page.locator('#fName').fill('Preserved from original 0.40.2');
  await page.locator('#fairForm .primary').click();
  await page.locator('#fairForm').waitFor({ state: 'hidden' });
  await page.locator('[data-open-fair]').first().click();
  await page.locator('[data-fair-tab="tudo"]').click();
  await page.locator('#fairAddFile').click();
  await page.locator('#efFile').setInputFiles({
    name: 'original-data.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Original 0.40.2 user attachment'),
  });
  await page.locator('#entityUpload .primary').click();
  await page.locator('#entityUpload').waitFor({ state: 'hidden' });
  await page.locator('button[data-page="settings"]').click();
  await page
    .locator('#updatePackageFile')
    .setInputFiles({ name: 'candidate.slupdate', mimeType: 'application/json', buffer: pkg });
  await page.locator('#installUpdate').waitFor();
  const started = Date.now();
  if (bridge) {
    const packageFile = path.join(data, 'candidate.slupdate');
    fs.writeFileSync(packageFile, pkg);
    const helper = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        path.join(source, 'launcher', 'Transicao-v0402.ps1'),
        '-Package',
        packageFile,
        '-InstallDir',
        runtime,
        '-DataRoot',
        data,
      ],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let bridgeLog = '';
    helper.stdout.on('data', (d) => (bridgeLog += d));
    helper.stderr.on('data', (d) => (bridgeLog += d));
    helper.on('exit', (code) => {
      report.bridgeExit = code;
      report.bridgeLog = bridgeLog;
    });
  } else
    await page
      .locator('#installUpdate')
      .click()
      .catch((e) => {
        if (!e.message.includes('closed')) throw e;
      });
  for (let i = 0; i < 300; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const result = JSON.parse(fs.readFileSync(path.join(data, 'data', 'update-result.json')));
      let ready = null;
      try {
        ready = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json')));
      } catch {}
      if (
        result.at &&
        Date.parse(result.at) >= started &&
        ((ready?.version === targetVersion && result.message.includes('saudável')) ||
          result.status === 'failed')
      ) {
        report.result = result;
        break;
      }
    } catch {}
  }
  report.installedVersion = fs
    .readFileSync(path.join(appRoot, 'app', 'version.mjs'), 'utf8')
    .match(/APP_VERSION='([^']+)'/)[1];
  report.history = JSON.parse(fs.readFileSync(path.join(data, 'data', 'update-history.json')));
  try {
    report.ready = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json')));
  } catch {
    report.ready = null;
  }
  report.passed =
    report.installedVersion === targetVersion &&
    report.ready?.version === targetVersion &&
    report.result?.ok === true;
  if (report.passed) {
    for (const f of files) {
      const b = fs.readFileSync(path.join(appRoot, f.path));
      if (createHash('sha256').update(b).digest('hex') !== f.sha256) throw Error('byte mismatch ' + f.path);
    }
    assert.deepEqual(runtimeTree(appRoot), Object.fromEntries(files.map((f) => [f.path, f.sha256])));
    report.byteExact = true;
    report.completeInstalledFileSet = true;
    const browser = await chromium.launch({ headless: true });
    try {
      const next = await browser.newPage();
      next.on('dialog', (d) => d.accept());
      await next.goto('http://127.0.0.1:' + report.ready.port);
      await next.locator('#app').waitFor();
      const preserved = await next.evaluate(async () => {
        const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
        const fairs = await (await fetch('/api/records/fair', { headers: h })).json();
        const files = await (await fetch('/api/attachments', { headers: h })).json();
        return { fairs: fairs.items, files: files.items };
      });
      assert(preserved.fairs.some((f) => f.name === 'Preserved from original 0.40.2'));
      const attachment = preserved.files.find((f) => f.file_name === 'original-data.txt');
      assert(attachment);
      assert.deepEqual(
        fs.readFileSync(path.join(data, 'data', 'files', attachment.relative_path)),
        Buffer.from('Original 0.40.2 user attachment'),
      );
      report.dataPreserved = true;
      report.attachmentByteExact = true;
      await next.locator('button[data-page="settings"]').click();
      await next.locator('#rollbackUpdate').click();
      for (let i = 0; i < 240; i++) {
        await new Promise((r) => setTimeout(r, 500));
        try {
          const ready = JSON.parse(fs.readFileSync(path.join(data, 'desktop-ready.json')));
          if (ready.version === baselineVersion) {
            report.rollbackReady = ready;
            break;
          }
        } catch {}
      }
      assert.equal(report.rollbackReady?.version, baselineVersion);
      for (const name of entries) {
        const base = path.join(baseline, name),
          target = path.join(appRoot, name);
        function compare(a, b) {
          const st = fs.statSync(a);
          if (st.isDirectory()) {
            for (const e of fs.readdirSync(a)) compare(path.join(a, e), path.join(b, e));
          } else assert.deepEqual(fs.readFileSync(b), fs.readFileSync(a));
        }
        compare(base, target);
      }
      const expectedRollback = {};
      for (const name of entries) {
        const file = path.join(baseline, name);
        if (fs.statSync(file).isDirectory()) Object.assign(expectedRollback, runtimeTree(file, name + '/'));
        else expectedRollback[name] = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      }
      assert.deepEqual(runtimeTree(appRoot), expectedRollback);
      report.rollbackByteExact = true;
      report.completeRollbackFileSet = true;
      if (!fs.existsSync(path.join(baseline, 'public', 'modules', 'fair-preparation.js')))
        assert(
          !fs.existsSync(path.join(appRoot, 'public', 'modules', 'fair-preparation.js')),
          'new file must disappear on rollback',
        );
      const restoredPage = await browser.newPage();
      await restoredPage.goto('http://127.0.0.1:' + report.rollbackReady.port);
      await restoredPage.locator('#app').waitFor();
      const restoredData = await restoredPage.evaluate(async () => {
        const h = { Authorization: 'Bearer ' + localStorage.getItem('slLiteToken') };
        return (await (await fetch('/api/records/fair', { headers: h })).json()).items;
      });
      assert(restoredData.some((f) => f.name === 'Preserved from original 0.40.2'));
      assert.deepEqual(
        fs.readFileSync(path.join(data, 'data', 'files', attachment.relative_path)),
        Buffer.from('Original 0.40.2 user attachment'),
      );
      report.rollbackDataPreserved = true;
    } finally {
      await browser.close();
    }
  }
  console.log(report.passed ? 'PASS' : 'FAIL', JSON.stringify({ ...report, payloadFiles: undefined }));
  if (!report.passed) process.exitCode = 1;
} catch (e) {
  report.passed = false;
  report.error = e.stack;
  throw e;
} finally {
  fs.writeFileSync(path.join(data, 'original-upgrade-result.json'), JSON.stringify(report, null, 2));
  await initialBrowser.close().catch(() => {});
  initial.kill();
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
    { windowsHide: true },
  );
}
