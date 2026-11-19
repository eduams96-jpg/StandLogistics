import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '..');
const tmp = path.join(root, 'tests', '.tmp-resilience-v03915');
fs.rmSync(tmp, { recursive: true, force: true });
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
process.env.STAND_BACKUP_DIR = path.join(tmp, 'backups');
process.env.STAND_DISABLE_EXTERNAL_BACKUP = '1';
process.env.NODE_NO_WARNINGS = '1';
const { db, upsertRecord, deleteRecord, backupNow, restoreBackup, diagnostics } = await import(
  '../app/db.mjs?resilience=' + Date.now()
);

upsertRecord('resilience_probe', { id: 'base', value: 1 }, 'tester', 'create');
assert.equal(
  Number(db.prepare("SELECT count(*) n FROM records WHERE type='resilience_probe' AND id='base'").get().n),
  1,
);
assert.equal(
  Number(
    db
      .prepare("SELECT count(*) n FROM audit_log WHERE entity_type='resilience_probe' AND entity_id='base'")
      .get().n,
  ),
  1,
);

db.exec('BEGIN IMMEDIATE');
try {
  upsertRecord('resilience_probe', { id: 'nested', value: 2 }, 'tester', 'create');
  db.exec('ROLLBACK');
} catch (e) {
  try {
    db.exec('ROLLBACK');
  } catch {}
  throw e;
}
assert.equal(
  Number(db.prepare("SELECT count(*) n FROM records WHERE type='resilience_probe' AND id='nested'").get().n),
  0,
  'nested record must rollback with outer transaction',
);
assert.equal(
  Number(
    db
      .prepare("SELECT count(*) n FROM audit_log WHERE entity_type='resilience_probe' AND entity_id='nested'")
      .get().n,
  ),
  0,
  'nested audit must rollback with outer transaction',
);

assert.equal(deleteRecord('resilience_probe', 'base', 'tester'), true);
assert.equal(
  Number(db.prepare("SELECT count(*) n FROM records WHERE type='resilience_probe' AND id='base'").get().n),
  0,
);
assert.equal(
  Number(
    db
      .prepare("SELECT count(*) n FROM audit_log WHERE entity_type='resilience_probe' AND entity_id='base'")
      .get().n,
  ),
  2,
  'create + delete audit expected',
);

for (let i = 0; i < 600; i++) upsertRecord('restore_probe', { id: `r${i}`, value: i }, 'tester', 'seed');
const backup = await backupNow('resilience-v03915'),
  name = path.basename(backup.folder);
upsertRecord('restore_probe', { id: 'after-backup', value: 999 }, 'tester', 'after');
assert.equal(Number(db.prepare("SELECT count(*) n FROM records WHERE type='restore_probe'").get().n), 601);
const restored = await restoreBackup(name, null);
assert.equal(restored.ok, true);
assert.equal(
  Number(db.prepare("SELECT count(*) n FROM records WHERE type='restore_probe'").get().n),
  600,
  'restore must stream original rows back',
);
assert.equal(
  Number(
    db.prepare("SELECT count(*) n FROM records WHERE type='restore_probe' AND id='after-backup'").get().n,
  ),
  0,
);

const quick = diagnostics(null, { quick: true }),
  deep = diagnostics();
assert.equal(quick.integrityMode, 'quick_check');
assert.equal(deep.integrityMode, 'integrity_check');
assert.ok(quick.integrity.every((x) => String(x).toLowerCase() === 'ok'));
assert.ok(deep.integrity.every((x) => String(x).toLowerCase() === 'ok'));
console.log(
  'PASS',
  JSON.stringify({
    atomicAudit: true,
    nestedSavepoint: true,
    streamRestore: true,
    quickHealth: true,
    deepIntegrity: true,
    rows: 600,
  }),
);
try {
  db.close();
} catch {}
fs.rmSync(tmp, { recursive: true, force: true });
