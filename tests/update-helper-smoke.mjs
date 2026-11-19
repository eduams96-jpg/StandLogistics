import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-update-helper'),
  app = path.join(tmp, 'app'),
  data = path.join(tmp, 'userdata', 'data'),
  updates = path.join(tmp, 'userdata', 'updates');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(path.join(app, 'app'), { recursive: true });
fs.mkdirSync(path.join(app, 'public'), { recursive: true });
fs.mkdirSync(data, { recursive: true });
fs.mkdirSync(updates, { recursive: true });
fs.writeFileSync(path.join(app, 'app', 'version.mjs'), "export const APP_VERSION='0.36.0';\n");
fs.writeFileSync(path.join(app, 'public', 'app.js'), 'OLD');
fs.writeFileSync(path.join(data, 'sentinel.txt'), 'DO NOT TOUCH');
fs.writeFileSync(path.join(data, 'update-schema.json'), JSON.stringify({ schema: 3 }));
const sha = (b) => createHash('sha256').update(b).digest('hex'),
  mk = (p, b) => ({ path: p, size: b.length, sha256: sha(b), dataBase64: b.toString('base64') }),
  ver = Buffer.from("export const APP_VERSION='0.36.1';\n"),
  js = Buffer.from('NEW'),
  created = Buffer.from('CREATED');
const pkg = {
  format: 'stand-logistics-update-v1',
  product: 'Stand Logistics',
  version: '0.36.1',
  versionTag: '0.36.1-desktop',
  schemaVersion: 3,
  rollbackSafe: true,
  files: [mk('app/version.mjs', ver), mk('public/app.js', js), mk('docs/new.txt', created)],
  remove: [],
};
const pkgFile = path.join(updates, 'future.slupdate');
fs.writeFileSync(pkgFile, JSON.stringify(pkg));
const helper =
  process.platform === 'win32'
    ? path.join(root, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe')
    : path.join(root, 'build', 'StandLogisticsDesktopUpdater-linux');
if (!fs.existsSync(helper)) throw new Error('helper missing ' + helper);
const env = { ...process.env, STAND_DATA_DIR: data, STAND_UPDATE_DIR: updates };
function run(args) {
  const r = spawnSync(helper, args, { encoding: 'utf8', timeout: 30000, env });
  if (r.status !== 0) throw new Error(`helper ${r.status}: ${r.stdout} ${r.stderr}`);
}
try {
  run(['--mode', 'apply', '--root', app, '--package', pkgFile, '--no-restart']);
  if (!fs.readFileSync(path.join(app, 'app', 'version.mjs'), 'utf8').includes('0.36.1'))
    throw new Error('version not updated');
  if (fs.readFileSync(path.join(app, 'public', 'app.js'), 'utf8') !== 'NEW')
    throw new Error('program not updated');
  if (fs.readFileSync(path.join(data, 'sentinel.txt'), 'utf8') !== 'DO NOT TOUCH')
    throw new Error('data touched');
  if (!fs.existsSync(path.join(app, 'docs', 'new.txt'))) throw new Error('new file missing');
  const hist = JSON.parse(fs.readFileSync(path.join(data, 'update-history.json'), 'utf8'));
  const rollback = hist[0]?.rollback;
  if (!rollback || !fs.existsSync(path.join(rollback, 'public', 'app.js')))
    throw new Error('rollback snapshot missing');
  run(['--mode', 'rollback', '--root', app, '--rollback', rollback, '--no-restart']);
  if (!fs.readFileSync(path.join(app, 'app', 'version.mjs'), 'utf8').includes('0.36.0'))
    throw new Error('version rollback failed');
  if (fs.readFileSync(path.join(app, 'public', 'app.js'), 'utf8') !== 'OLD')
    throw new Error('program rollback failed');
  if (fs.existsSync(path.join(app, 'docs', 'new.txt'))) throw new Error('created file survived rollback');
  if (fs.readFileSync(path.join(data, 'sentinel.txt'), 'utf8') !== 'DO NOT TOUCH')
    throw new Error('data changed on rollback');
  console.log(
    'PASS',
    JSON.stringify({ apply: true, rollback: true, dataPreserved: true, snapshot: true, externalData: true }),
  );
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
