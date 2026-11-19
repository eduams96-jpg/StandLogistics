import { verifyBackupDirectory } from './backup-verification.mjs';
import { prepareRecovery, resumeRecovery, recoveryJournal } from './preflight-recovery.mjs';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.STAND_DATA_DIR
  ? path.resolve(process.env.STAND_DATA_DIR)
  : path.join(root, 'data');
const backupDir = process.env.STAND_BACKUP_DIR
  ? path.resolve(process.env.STAND_BACKUP_DIR)
  : path.join(root, 'backups');
const dbPath = path.join(dataDir, 'stand-logistics.db'),
  filesDir = path.join(dataDir, 'files');
const logFile = path.join(dataDir, 'preflight.log');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(filesDir, { recursive: true });
fs.mkdirSync(backupDir, { recursive: true });
const log = (m) => {
  const line = `${new Date().toISOString()} ${m}`;
  fs.appendFileSync(logFile, line + '\n');
  console.log(line);
};

function checkDb(file) {
  if (!fs.existsSync(file)) return { ok: true, new: true };
  let db;
  try {
    db = new DatabaseSync(path.toNamespacedPath(file));
    const rows = db
      .prepare('PRAGMA integrity_check')
      .all()
      .map((x) => Object.values(x)[0]);
    return { ok: rows.every((x) => String(x).toLowerCase() === 'ok'), integrity: rows };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    try {
      db?.close();
    } catch {}
  }
}
function latestHealthyBackup() {
  const dirs = fs
    .readdirSync(backupDir, { withFileTypes: true })
    .filter((x) => x.isDirectory() && !x.name.startsWith('.'))
    .map((x) => x.name)
    .sort()
    .reverse();
  for (const name of dirs) {
    const db = path.join(backupDir, name, 'stand-logistics.db'),
      c = verifyBackupDirectory(path.join(backupDir, name));
    if (c.ok && fs.existsSync(db)) return { name, dir: path.join(backupDir, name), db, check: c };
  }
  return null;
}
if (fs.existsSync(recoveryJournal(dataDir))) {
  try {
    const r = resumeRecovery(dataDir);
    log(`Recuperação interrompida concluída a partir de ${r.backup}. Estado anterior: ${r.recovery}`);
    process.exit(0);
  } catch (e) {
    log(`Falha na recuperação pendente: ${e.message}`);
    process.exit(11);
  }
}
const current = checkDb(dbPath);
if (current.ok) {
  log(current.new ? 'Base nova: preflight OK.' : 'SQLite integrity_check: OK.');
  process.exit(0);
}
log(`ATENÇÃO: base atual inválida: ${current.error || JSON.stringify(current.integrity)}`);
const backup = latestHealthyBackup();
if (!backup) {
  log('Não existe backup saudável para recuperação automática.');
  process.exit(10);
}
try {
  prepareRecovery(dataDir, backup);
  const r = resumeRecovery(dataDir);
  log(`Recuperação automática concluída a partir de ${backup.name}. Estado anterior: ${r.recovery}`);
  process.exit(0);
} catch (e) {
  log(`Falha na recuperação automática: ${e.message}`);
  process.exit(11);
}
