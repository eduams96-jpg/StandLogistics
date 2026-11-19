import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const work = path.resolve(process.env.STAND_INSTALL_TEST),
  release = path.resolve(process.env.STAND_RELEASE_WORK),
  version = JSON.parse(fs.readFileSync(path.join(release, 'manifest.json'))).version,
  setup = path.join(release, `StandLogistics_v${version}_Setup.exe`),
  install = path.join(work, 'installed'),
  data = path.join(work, 'userdata');
assert(work.includes(path.sep + 'work' + path.sep), 'Use an isolated workspace test folder');
fs.mkdirSync(work, { recursive: true });
fs.cpSync(path.join(release, 'payload'), install, { recursive: true });
fs.mkdirSync(path.join(data, 'data'), { recursive: true });
fs.writeFileSync(path.join(data, 'data', 'personal-sentinel.txt'), 'Preserve all personal bytes');
const sha = (b) => createHash('sha256').update(b).digest('hex');
function tree(dir, prefix = '') {
  const rows = {};
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name),
      rel = prefix + e.name;
    if (e.isDirectory()) Object.assign(rows, tree(p, rel + '/'));
    else rows[rel] = sha(fs.readFileSync(p));
  }
  return rows;
}
const original = tree(install),
  personal = tree(path.join(data, 'data')),
  key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\StandLogistics',
  reg = () => spawnSync('reg.exe', ['query', key, '/s'], { encoding: 'utf8' }).stdout,
  registration = reg();
let mode = 'http-error',
  requests = 0;
const server = http.createServer((req, res) => {
  requests++;
  if (mode === 'http-error') {
    res.writeHead(503);
    return res.end('unavailable');
  }
  if (req.url.endsWith('SHASUMS256.txt'))
    return res.end(
      (mode === 'missing-checksum' ? '' : mode === 'truncated' ? 'f'.repeat(64) : '0'.repeat(64)) +
        '  electron-v37.2.6-win32-x64.zip\n',
    );
  if (mode === 'truncated') {
    res.writeHead(200, { 'Content-Length': 1000 });
    res.write('broken');
    return res.destroy();
  }
  res.end('corrupted runtime');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const report = { passed: false, cases: [], setupSha256: sha(fs.readFileSync(setup)) };
try {
  for (mode of ['http-error', 'missing-checksum', 'corrupted-runtime', 'truncated']) {
    const beforeRequests = requests;
    const env = {
      ...process.env,
      STAND_INSTALL_DIR: install,
      STAND_DESKTOP_DATA_ROOT: data,
      STAND_INSTALLER_SILENT: '1',
      STAND_INSTALLER_NO_START: '1',
      STAND_ELECTRON_BASE_URL: 'http://127.0.0.1:' + server.address().port,
    };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(setup, [], { env, windowsHide: true, stdio: 'ignore' });
    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        child.kill();
        reject(Error('Setup failure did not finish'));
      }, 30000);
      child.on('exit', (c) => {
        clearTimeout(timer);
        resolve(c);
      });
      child.on('error', reject);
    });
    assert.notEqual(code, 0);
    assert(requests > beforeRequests);
    assert.deepEqual(tree(install), original);
    assert.deepEqual(tree(path.join(data, 'data')), personal);
    assert.equal(reg(), registration);
    assert(!fs.existsSync(path.join(data, 'desktop-update-in-progress.json')));
    assert(!fs.existsSync(install + '.previous'));
    report.cases.push({
      name: mode,
      exitCode: code,
      programByteExact: true,
      userDataByteExact: true,
      registrationUntouched: true,
      noStaleMarker: true,
    });
  }
  report.passed = true;
  console.log('PASS', JSON.stringify(report));
} finally {
  server.close();
  fs.writeFileSync(path.join(work, 'download-failures-result.json'), JSON.stringify(report, null, 2));
}
