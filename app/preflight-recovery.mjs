import fs from 'node:fs';
import path from 'node:path';
import { verifyBackupDirectory } from './backup-verification.mjs';
export function recoveryJournal(data) {
  return path.join(data, 'preflight-recovery.json');
}
export function prepareRecovery(data, backup) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-'),
    recovery = path.join(data, 'recovery', stamp),
    candidate = path.join(recovery, 'candidate');
  fs.mkdirSync(candidate, { recursive: true });
  fs.copyFileSync(backup.db, path.join(candidate, 'stand-logistics.db'));
  fs.mkdirSync(path.join(candidate, 'files'));
  if (fs.existsSync(path.join(backup.dir, 'files')))
    fs.cpSync(path.join(backup.dir, 'files'), path.join(candidate, 'files'), {
      recursive: true,
      force: true,
    });
  const check = verifyBackupDirectory(candidate);
  if (!check.ok) throw Error('recovery_candidate_invalid');
  const tx = { stamp, backup: backup.name },
    file = recoveryJournal(data),
    temp = file + '.tmp',
    fd = fs.openSync(temp, 'w', 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(tx));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(temp, file);
  return tx;
}
export function resumeRecovery(data) {
  const journal = recoveryJournal(data);
  if (!fs.existsSync(journal)) return null;
  const tx = JSON.parse(fs.readFileSync(journal, 'utf8'));
  if (!/^\d{4}-\d{2}-\d{2}T[\dZ-]+$/.test(tx.stamp)) throw Error('recovery_journal_invalid');
  const recovery = path.join(data, 'recovery', tx.stamp),
    candidate = path.join(recovery, 'candidate'),
    check = verifyBackupDirectory(candidate);
  if (!check.ok) throw Error('recovery_candidate_invalid');
  const db = path.join(data, 'stand-logistics.db'),
    files = path.join(data, 'files');
  for (const suffix of ['', '-wal', '-shm']) {
    const live = db + suffix,
      saved = path.join(recovery, 'stand-logistics.db' + suffix);
    if (fs.existsSync(live)) {
      if (fs.existsSync(saved)) fs.rmSync(live, { force: true });
      else fs.renameSync(live, saved);
    }
  }
  const savedFiles = path.join(recovery, 'files');
  if (fs.existsSync(files)) {
    if (fs.existsSync(savedFiles)) fs.rmSync(files, { recursive: true, force: true });
    else fs.renameSync(files, savedFiles);
  }
  // The candidate stays intact until the whole database/file pair is installed.
  fs.copyFileSync(path.join(candidate, 'stand-logistics.db'), db);
  fs.mkdirSync(files, { recursive: true });
  fs.cpSync(path.join(candidate, 'files'), files, { recursive: true, force: true });
  const installed = verifyBackupDirectory(data);
  if (!installed.ok) throw Error('recovery_installed_invalid');
  fs.writeFileSync(
    path.join(recovery, 'RECUPERACAO-AUTOMATICA.txt'),
    `RECUPERAÇÃO AUTOMÁTICA STAND LOGISTICS\n\nData: ${new Date().toISOString()}\nBackup usado: ${tx.backup}\nEstado anterior guardado em: ${recovery}\nMotivo: SQLite atual falhou integrity_check.\n`,
  );
  fs.rmSync(journal, { force: true });
  try {
    fs.rmSync(candidate, { recursive: true, force: true });
  } catch {}
  return { ...tx, recovery };
}
