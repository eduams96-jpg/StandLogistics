import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { APP_VERSION, APP_SCHEMA_VERSION } from '../app/version.mjs';
const tmp = path.join(import.meta.dirname, '.tmp-update-concurrency');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
process.env.STAND_UPDATE_DIR = path.join(tmp, 'updates');
process.env.STAND_DESKTOP_UPDATE_MARKER = path.join(tmp, 'busy.json');
const api = await import('../app/update.mjs');
const parts = APP_VERSION.split('.').map(Number);
parts[2]++;
const bytes = Buffer.from('fixture');
const pkg = {
  format: 'stand-logistics-update-v1',
  product: 'Stand Logistics',
  version: parts.join('.'),
  schemaVersion: APP_SCHEMA_VERSION,
  files: [
    {
      path: 'app/fixture.txt',
      size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      dataBase64: bytes.toString('base64'),
    },
  ],
};
try {
  const payload = {
    fileName: 'fixture.slupdate',
    dataBase64: Buffer.from(JSON.stringify(pkg)).toString('base64'),
  };
  api.stageUpdatePackage(payload);
  fs.writeFileSync(process.env.STAND_DESKTOP_UPDATE_MARKER, '{}');
  assert(api.currentUpdateStatus().busy);
  assert.equal(api.currentUpdateStatus().canRollback, false);
  for (const fn of [
    () => api.stageUpdatePackage(payload),
    () => api.stagedPackagePath(),
    () => api.rollbackEntry(),
  ])
    assert.throws(fn, /update_in_progress/);
  assert(fs.existsSync(process.env.STAND_DESKTOP_UPDATE_MARKER));
  fs.rmSync(process.env.STAND_DESKTOP_UPDATE_MARKER);
  assert(api.stagedPackagePath().path);
  console.log('PASS update validation blocks concurrent staging, install and rollback until healthy');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
