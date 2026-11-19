import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-long-backup'),
  nested = path.join(tmp, 'deep-path-'.repeat(12), 'nested-path-'.repeat(8));
assert(tmp.startsWith(path.join(root, 'tests') + path.sep));
fs.rmSync(tmp, { recursive: true, force: true });
process.env.STAND_DATA_DIR = path.join(nested, 'data');
process.env.STAND_BACKUP_DIR = path.join(nested, 'backups');
process.env.STAND_DISABLE_EXTERNAL_BACKUP = '1';
const m = await import('../app/db.mjs');
try {
  assert(m.DB_PATH.length > 260);
  m.upsertRecord('fair', { id: 'f', name: 'Long path backup' });
  const b = await m.backupNow('long-path');
  assert(m.verifyBackup(path.basename(b.folder)).ok);
  m.upsertRecord('fair', { id: 'f', name: 'Changed' });
  await m.restoreBackup(path.basename(b.folder));
  assert.equal(m.getRecord('fair', 'f').name, 'Long path backup');
  m.db.close();
  const r = spawnSync(process.execPath, ['app/preflight.mjs'], {
    cwd: root,
    env: process.env,
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  console.log(
    'PASS',
    JSON.stringify({
      databasePathLength: m.DB_PATH.length,
      backupPathLength: path.join(b.folder, 'stand-logistics.db').length,
      createVerifyRestore: true,
      preflight: true,
    }),
  );
} finally {
  try {
    m.db.close();
  } catch {}
  fs.rmSync(tmp, { recursive: true, force: true });
}
