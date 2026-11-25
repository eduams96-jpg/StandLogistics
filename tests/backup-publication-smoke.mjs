import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const tmp = path.resolve(import.meta.dirname, '.tmp-backup-publication');
fs.mkdirSync(tmp, { recursive: true });
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
process.env.STAND_BACKUP_DIR = path.join(tmp, 'backups');
process.env.STAND_DISABLE_EXTERNAL_BACKUP = '1';
const { db, backupNow, listBackups } = await import('../app/db.mjs');
try {
  const pending = path.join(process.env.STAND_BACKUP_DIR, '.pending-interrupted');
  fs.mkdirSync(pending);
  fs.writeFileSync(path.join(pending, 'stand-logistics.db'), 'incomplete');
  assert.equal(listBackups().length, 0);
  // A cópia dos anexos é assíncrona (fsp.cp) desde a v0.90: é aí que se injeta a falha de disco.
  const cp = fsp.cp;
  fsp.cp = async () => {
    throw Error('injected disk write failure');
  };
  try {
    await assert.rejects(backupNow('fail'), /injected disk write failure/);
  } finally {
    fsp.cp = cp;
  }
  assert.equal(listBackups().length, 0);
  assert.deepEqual(fs.readdirSync(process.env.STAND_BACKUP_DIR), ['.pending-interrupted']);
  const results = await Promise.all(Array.from({ length: 4 }, (_, i) => backupNow('concurrent-' + i)));
  assert.equal(new Set(results.map((r) => r.folder)).size, 4);
  assert.equal(listBackups().length, 4);
  assert(listBackups().every((b) => b.healthy));
  const oldest = path.basename(results[0].folder);
  for (let i = 0; i < 12; i++) await backupNow('retention', { retainName: oldest });
  assert(fs.existsSync(results[0].folder));
  assert(listBackups().length <= 15);
  assert(fs.existsSync(pending));
  console.log(
    'PASS',
    JSON.stringify({
      incompleteNotListed: true,
      failedCopyNotPublished: true,
      concurrentNamesUnique: true,
      retentionPreservesSelectedRestore: true,
    }),
  );
} finally {
  db.close();
  assert(tmp.startsWith(path.resolve(import.meta.dirname) + path.sep));
  fs.rmSync(tmp, { recursive: true, force: true });
}
