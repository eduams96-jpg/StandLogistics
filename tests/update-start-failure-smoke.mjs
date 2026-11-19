import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-start-failure');
assert(tmp.startsWith(path.join(root, 'tests') + path.sep));
fs.rmSync(tmp, { recursive: true, force: true });
const app = path.join(tmp, 'app'),
  data = path.join(tmp, 'data'),
  updates = path.join(tmp, 'updates');
for (const d of [path.join(app, 'app'), data, updates]) fs.mkdirSync(d, { recursive: true });
const before = Buffer.from("export const APP_VERSION='0.40.2';\n"),
  after = Buffer.from("export const APP_VERSION='0.41.0';\n");
fs.writeFileSync(path.join(app, 'app', 'version.mjs'), before);
fs.writeFileSync(path.join(data, 'update-schema.json'), '{"schema":3}');
fs.writeFileSync(path.join(data, 'sentinel'), 'existing user data');
const pkg = {
  format: 'stand-logistics-update-v1',
  product: 'Stand Logistics',
  version: '0.41.0',
  schemaVersion: 3,
  files: [
    {
      path: 'app/version.mjs',
      size: after.length,
      sha256: createHash('sha256').update(after).digest('hex'),
      dataBase64: after.toString('base64'),
    },
  ],
  remove: [],
};
const packageFile = path.join(updates, 'fixture.slupdate');
fs.writeFileSync(packageFile, JSON.stringify(pkg));
const helper = path.join(root, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe');
try {
  const r = spawnSync(helper, ['--mode', 'apply', '--root', app, '--package', packageFile], {
    encoding: 'utf8',
    timeout: 60000,
    env: {
      ...process.env,
      STAND_DATA_DIR: data,
      STAND_UPDATE_DIR: updates,
      STAND_DESKTOP_EXE: path.join(tmp, 'missing.exe'),
      STAND_ELECTRON_PID: '',
      STAND_DESKTOP_READY_FILE: '',
    },
  });
  assert.equal(r.error, undefined, 'helper must finish without being killed by the test timeout');
  assert.notEqual(r.status, 0);
  assert.deepEqual(fs.readFileSync(path.join(app, 'app', 'version.mjs')), before);
  assert.equal(fs.readFileSync(path.join(data, 'sentinel'), 'utf8'), 'existing user data');
  assert.equal(JSON.parse(fs.readFileSync(path.join(data, 'update-history.json')))[0].type, 'auto-rollback');
  console.log(
    'PASS',
    JSON.stringify({
      executableStartFailure: true,
      automaticRollback: true,
      byteExactRestore: true,
      userDataPreserved: true,
    }),
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
