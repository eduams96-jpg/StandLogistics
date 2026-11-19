import fs from 'node:fs';
import path from 'node:path';

const key = 'restore_transaction';
export function restoreJournal(data) {
  return path.join(data, 'restore-transaction.json');
}
export function writeRestoreJournal(data, tx) {
  const file = restoreJournal(data),
    temp = file + '.tmp',
    fd = fs.openSync(temp, 'w', 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(tx));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temp, file);
}
export function recoverRestore(db, data) {
  const file = restoreJournal(data);
  if (!fs.existsSync(file)) return false;
  const tx = JSON.parse(fs.readFileSync(file, 'utf8')),
    files = path.join(data, 'files');
  if (
    !/^[a-z0-9-]+$/i.test(tx.id) ||
    tx.stage !== path.join(data, '.restore-files-' + tx.id) ||
    tx.previous !== path.join(data, '.pre-restore-files-' + tx.id)
  )
    throw Error('restore_journal_invalid');
  const committed = db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value === tx.id;
  if (committed) {
    if (!fs.existsSync(files)) throw Error('restore_committed_files_missing');
  } else if (fs.existsSync(tx.previous)) {
    if (fs.existsSync(files)) fs.rmSync(files, { recursive: true, force: true });
    fs.renameSync(tx.previous, files);
  } else if (!fs.existsSync(files)) throw Error('restore_original_files_missing');
  // Keep the journal until cleanup succeeds, so startup can retry locked files.
  try {
    for (const p of [tx.stage, tx.previous])
      if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
    fs.rmSync(file, { force: true });
  } catch {
    return true;
  } // Database and live files agree; retry only the cleanup on next startup.
  return true;
}
export function markRestoreCommitted(db, id, time) {
  db.prepare(
    'INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at',
  ).run(key, id, time);
}
