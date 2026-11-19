import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-restore-faults');
if (process.env.STAND_RESTORE_CHILD) {
  const { db, restoreBackup } = await import('../app/db.mjs');
  if (process.env.STAND_RESTORE_COMMITTED) {
    const exec = db.exec.bind(db);
    db.exec = (sql) => {
      const result = exec(sql);
      if (sql === 'COMMIT') process.exit(78);
      return result;
    };
  } else {
    const rename = fs.renameSync;
    fs.renameSync = (a, b) => {
      const result = rename(a, b);
      if (path.basename(a).startsWith('.restore-files-')) process.exit(77);
      return result;
    };
  }
  await restoreBackup(process.env.STAND_RESTORE_CHILD);
  db.close();
  process.exit(1);
}
fs.mkdirSync(tmp, { recursive: true });
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
process.env.STAND_BACKUP_DIR = path.join(tmp, 'backups');
process.env.STAND_DISABLE_EXTERNAL_BACKUP = '1';
const m = await import('../app/db.mjs'),
  { db, FILES_DIR, upsertRecord, getRecord, backupNow, restoreBackup } = m;
const hash = (b) => createHash('sha256').update(b).digest('hex');
let name;
try {
  upsertRecord('fair', { id: 'f', name: 'Backup state' });
  fs.writeFileSync(path.join(FILES_DIR, 'attachment.txt'), 'original');
  db.prepare(
    'INSERT INTO attachments(id,entity_type,entity_id,file_name,size,sha256,relative_path,created_at) VALUES(?,?,?,?,?,?,?,?)',
  ).run(
    'a',
    'fair',
    'f',
    'attachment.txt',
    8,
    hash(Buffer.from('original')),
    'attachment.txt',
    new Date().toISOString(),
  );
  name = path.basename((await backupNow('failure-test')).folder);
  upsertRecord('fair', { id: 'f', name: 'Current state' });
  fs.writeFileSync(path.join(FILES_DIR, 'attachment.txt'), 'current!');
  const saved = path.join(process.env.STAND_BACKUP_DIR, name, 'files', 'attachment.txt');
  fs.writeFileSync(saved, 'tampered');
  await assert.rejects(restoreBackup(name), /backup_verification_failed/);
  assert.equal(getRecord('fair', 'f').name, 'Current state');
  assert.equal(fs.readFileSync(path.join(FILES_DIR, 'attachment.txt'), 'utf8'), 'current!');
  fs.writeFileSync(saved, 'original');
  const rename = fs.renameSync;
  fs.renameSync = (a, b) => {
    if (path.basename(a).startsWith('.restore-files-')) throw Error('injected file lock');
    return rename(a, b);
  };
  try {
    await assert.rejects(restoreBackup(name), /injected file lock/);
  } finally {
    fs.renameSync = rename;
  }
  assert.equal(getRecord('fair', 'f').name, 'Current state');
  assert.equal(fs.readFileSync(path.join(FILES_DIR, 'attachment.txt'), 'utf8'), 'current!');
  assert(!fs.existsSync(path.join(process.env.STAND_DATA_DIR, 'restore-transaction.json')));
  const remove = fs.rmSync;
  fs.rmSync = (p, opt) => {
    if (path.basename(p).startsWith('.pre-restore-files-')) throw Error('locked cleanup');
    return remove(p, opt);
  };
  try {
    assert.equal((await restoreBackup(name)).ok, true);
    assert.equal(getRecord('fair', 'f').name, 'Backup state');
    assert.equal(fs.readFileSync(path.join(FILES_DIR, 'attachment.txt'), 'utf8'), 'original');
    assert(fs.existsSync(path.join(process.env.STAND_DATA_DIR, 'restore-transaction.json')));
    await assert.rejects(restoreBackup(name), /restore_cleanup_pending/);
  } finally {
    fs.rmSync = remove;
  }
  const { recoverRestore } = await import('../app/restore-recovery.mjs');
  recoverRestore(db, process.env.STAND_DATA_DIR);
  assert(!fs.existsSync(path.join(process.env.STAND_DATA_DIR, 'restore-transaction.json')));
  upsertRecord('fair', { id: 'f', name: 'Current state' });
  fs.writeFileSync(path.join(FILES_DIR, 'attachment.txt'), 'current!');
  db.close();
  const child = spawnSync(process.execPath, [import.meta.filename], {
    env: { ...process.env, STAND_RESTORE_CHILD: name },
    encoding: 'utf8',
  });
  assert.equal(child.status, 77, child.stderr);
  const check = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const m=await import('./app/db.mjs');if(m.getRecord('fair','f').name!=='Current state')throw Error('database did not recover');const fs=await import('node:fs');if(fs.readFileSync(m.FILES_DIR+'/attachment.txt','utf8')!=='current!')throw Error('files did not recover');if(fs.existsSync(m.DATA_DIR+'/restore-transaction.json'))throw Error('journal remained');await m.restoreBackup(${JSON.stringify(name)});if(m.getRecord('fair','f').name!=='Backup state')throw Error('retry failed');m.db.close()`,
    ],
    { cwd: root, env: process.env, encoding: 'utf8' },
  );
  assert.equal(check.status, 0, check.stderr);
  const committed = spawnSync(process.execPath, [import.meta.filename], {
    env: { ...process.env, STAND_RESTORE_CHILD: name, STAND_RESTORE_COMMITTED: '1' },
    encoding: 'utf8',
  });
  assert.equal(committed.status, 78, committed.stderr);
  const committedCheck = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const m=await import('./app/db.mjs');const fs=await import('node:fs');if(m.getRecord('fair','f').name!=='Backup state'||fs.readFileSync(m.FILES_DIR+'/attachment.txt','utf8')!=='original')throw Error('committed restore lost');if(fs.existsSync(m.DATA_DIR+'/restore-transaction.json'))throw Error('committed journal remained');m.db.close()`,
    ],
    { cwd: root, env: process.env, encoding: 'utf8' },
  );
  assert.equal(committedCheck.status, 0, committedCheck.stderr);
  console.log(
    'PASS',
    JSON.stringify({
      corruptBackupRefused: true,
      fileLockDatabaseRollback: true,
      lockedCleanupKeepsCommittedState: true,
      cleanupRetriedSafely: true,
      processCrashRecovered: true,
      committedProcessCrashRecovered: true,
      retryRestoresCorrectState: true,
    }),
  );
} finally {
  try {
    db.close();
  } catch {}
  assert(tmp.startsWith(path.join(root, 'tests') + path.sep));
  fs.rmSync(tmp, { recursive: true, force: true });
}
