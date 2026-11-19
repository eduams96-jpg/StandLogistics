import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..'),
  tmp = path.join(root, 'tests', '.tmp-recovery');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
process.env.STAND_BACKUP_DIR = path.join(tmp, 'backups');
process.env.STAND_LOGIN_FILE = path.join(tmp, 'login.txt');
process.env.STAND_DISABLE_EXTERNAL_BACKUP = '1';
const mod = await import(`../app/db.mjs?recovery=${Date.now()}`);
const { db, FILES_DIR, upsertRecord, getRecord, backupNow, listBackups, restoreBackup, diagnostics } = mod;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
try {
  upsertRecord('fair', {
    id: 'f1',
    name: 'Recovery Fair',
    state: 'Em preparação',
    eventStart: '2027-05-01',
    eventEnd: '2027-05-03',
    isClosed: false,
  });
  upsertRecord('project', { id: 'p1', fairId: 'f1', projectName: 'Recovery Stand' });
  upsertRecord('worker', { id: 'w1', name: 'Ana Recovery', archived: false });
  fs.mkdirSync(path.join(FILES_DIR, 'fair', 'f1'), { recursive: true });
  const data = Buffer.from('recovery-file-v1');
  const rel = path.join('fair', 'f1', 'att1-test.txt');
  fs.writeFileSync(path.join(FILES_DIR, rel), data);
  db.prepare(
    `INSERT INTO attachments(id,fair_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    'att1',
    'f1',
    'fair',
    'f1',
    'Teste',
    'test.txt',
    'text/plain',
    data.length,
    sha(data),
    rel,
    0,
    new Date().toISOString(),
  );
  const before = diagnostics();
  if (!before.ok) throw new Error('initial diagnostics failed ' + JSON.stringify(before.issues));
  const backup = await backupNow('recovery-smoke'),
    name = path.basename(backup.folder);
  if (!listBackups().some((x) => x.name === name)) throw new Error('backup not listed');
  db.prepare(`DELETE FROM records WHERE type='project' AND id='p1'`).run();
  upsertRecord('fair', { id: 'f1', name: 'MUTATED', state: 'Concluída', isClosed: true });
  fs.rmSync(path.join(FILES_DIR, rel), { force: true });
  const restored = await restoreBackup(name, 'test-user');
  if (getRecord('fair', 'f1')?.name !== 'Recovery Fair') throw new Error('fair not restored');
  if (!getRecord('project', 'p1')) throw new Error('project not restored');
  const restoredFile = fs.readFileSync(path.join(FILES_DIR, rel));
  if (sha(restoredFile) !== sha(data)) throw new Error('file not restored');
  if (!restored.diagnostics.ok) throw new Error('restored diagnostics not clean');
  console.log('PASS', JSON.stringify({ backup: name, records: true, file: true, diagnostics: true }));
} catch (e) {
  console.error('FAIL', e);
  process.exitCode = 1;
} finally {
  try {
    db.close();
  } catch {}
  setTimeout(() => fs.rmSync(tmp, { recursive: true, force: true }), 100);
}
