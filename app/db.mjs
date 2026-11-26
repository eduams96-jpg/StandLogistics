import { verifyBackupDirectory, verifyBackupDirectoryAsync } from './backup-verification.mjs';
import {
  writeRestoreJournal,
  recoverRestore,
  markRestoreCommitted,
  restoreJournal,
} from './restore-recovery.mjs';
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword, newId } from './security.mjs';
import { orphanLinkedCosts } from '../public/modules/money/adjudication-plan.js';
import { pruneBackupFolder, removePendingBackups } from './backup-retention.mjs';
import { setCurrency } from '../public/modules/money/currency.js';
import { setCapaTemplate } from '../public/modules/capa-tasks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.STAND_DATA_DIR
  ? path.resolve(process.env.STAND_DATA_DIR)
  : path.join(ROOT, 'data');
export const FILES_DIR = path.join(DATA_DIR, 'files');
export const BACKUP_DIR = process.env.STAND_BACKUP_DIR
  ? path.resolve(process.env.STAND_BACKUP_DIR)
  : path.join(ROOT, 'backups');
export const DB_PATH = path.join(DATA_DIR, 'stand-logistics.db');
export const LOGIN_FILE = process.env.STAND_LOGIN_FILE
  ? path.resolve(process.env.STAND_LOGIN_FILE)
  : path.join(ROOT, 'PRIMEIRO-LOGIN.txt');
export const CONFIG_DIR = process.env.STAND_CONFIG_DIR ? path.resolve(process.env.STAND_CONFIG_DIR) : ROOT;
fs.mkdirSync(FILES_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

export const db = new DatabaseSync(path.toNamespacedPath(DB_PATH));
db.exec(
  'PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=5000; PRAGMA temp_store=MEMORY; PRAGMA cache_size=-64000; PRAGMA mmap_size=268435456;',
);
const stmtCache = new Map();
export function prep(sql) {
  let s = stmtCache.get(sql);
  if (!s) {
    s = db.prepare(sql);
    if (stmtCache.size > 128) stmtCache.delete(stmtCache.keys().next().value);
    stmtCache.set(sql, s);
  }
  return s;
}
db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'admin',
  password_hash TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(
  id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,token_hash TEXT UNIQUE NOT NULL,
  expires_at TEXT NOT NULL,created_at TEXT NOT NULL,last_seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS records(
  type TEXT NOT NULL,id TEXT NOT NULL,fair_id TEXT,project_id TEXT,worker_id TEXT,supplier_id TEXT,cost_id TEXT,
  payload TEXT NOT NULL,archived INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
  PRIMARY KEY(type,id)
);
CREATE INDEX IF NOT EXISTS idx_records_type ON records(type);
CREATE INDEX IF NOT EXISTS idx_records_fair ON records(fair_id);
CREATE INDEX IF NOT EXISTS idx_records_project ON records(project_id);
CREATE INDEX IF NOT EXISTS idx_records_worker ON records(worker_id);
CREATE INDEX IF NOT EXISTS idx_records_supplier ON records(supplier_id);
CREATE INDEX IF NOT EXISTS idx_records_type_arch_upd ON records(type,archived,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_records_fair_arch_upd ON records(fair_id,type,archived,updated_at DESC);
CREATE TABLE IF NOT EXISTS attachments(
  id TEXT PRIMARY KEY,fair_id TEXT,worker_id TEXT,supplier_id TEXT,entity_type TEXT NOT NULL,entity_id TEXT NOT NULL,
  category TEXT,file_name TEXT NOT NULL,mime_type TEXT,size INTEGER NOT NULL,sha256 TEXT NOT NULL,relative_path TEXT NOT NULL UNIQUE,
  archived INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attach_entity ON attachments(entity_type,entity_id);
CREATE INDEX IF NOT EXISTS idx_attach_fair ON attachments(fair_id);
CREATE TABLE IF NOT EXISTS audit_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT,entity_type TEXT NOT NULL,entity_id TEXT NOT NULL,action TEXT NOT NULL,
  before_state TEXT,after_state TEXT,created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS migration_runs(
  id TEXT PRIMARY KEY,source_version TEXT,source_exported_at TEXT,status TEXT NOT NULL,counts TEXT,errors TEXT,created_at TEXT NOT NULL,completed_at TEXT
);
CREATE TABLE IF NOT EXISTS app_migrations(
  version INTEGER PRIMARY KEY,name TEXT NOT NULL,applied_at TEXT NOT NULL
);
`);

recoverRestore(db, DATA_DIR);

export function now() {
  return new Date().toISOString();
}

export function runAppMigrations() {
  const migrations = [
    {
      version: 1,
      name: 'Índices de auditoria e atualização',
      sql:
        'CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at); ' +
        'CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id); ' +
        'CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity_type,entity_id); ' +
        'CREATE INDEX IF NOT EXISTS idx_records_updated ON records(updated_at);',
    },
    {
      version: 2,
      name: 'Índices compostos operacionais',
      sql:
        'CREATE INDEX IF NOT EXISTS idx_records_type_fair ON records(type,fair_id); ' +
        'CREATE INDEX IF NOT EXISTS idx_records_type_worker ON records(type,worker_id); ' +
        'CREATE INDEX IF NOT EXISTS idx_records_type_supplier ON records(type,supplier_id);',
    },
    {
      version: 3,
      name: 'Base de atualização v0.35',
      sql: `CREATE INDEX IF NOT EXISTS idx_attach_created ON attachments(created_at);`,
    },
  ];
  const applied = [];
  for (const m of migrations) {
    if (db.prepare('SELECT 1 FROM app_migrations WHERE version=?').get(m.version)) continue;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(m.sql);
      db.prepare('INSERT INTO app_migrations(version,name,applied_at) VALUES(?,?,?)').run(
        m.version,
        m.name,
        now(),
      );
      db.exec('COMMIT');
      applied.push(m.version);
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw e;
    }
  }
  const current = Number(db.prepare('SELECT max(version) v FROM app_migrations').get()?.v || 0);
  db.prepare(
    `INSERT INTO settings(key,value,updated_at) VALUES('app_schema_version',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`,
  ).run(String(current), now());
  return {
    ok: true,
    current,
    applied,
    history: db.prepare('SELECT * FROM app_migrations ORDER BY version').all(),
  };
}
export function appMigrationStatus() {
  return {
    current: Number(db.prepare('SELECT max(version) v FROM app_migrations').get()?.v || 0),
    history: db.prepare('SELECT * FROM app_migrations ORDER BY version').all(),
  };
}

export function j(v) {
  return JSON.stringify(v ?? null);
}
export function parse(s, fallback = null) {
  try {
    return JSON.parse(s);
  } catch {
    return fallback;
  }
}

export function ensureAdmin() {
  // Apenas para testes automatizados/compatibilidade controlada. A aplicação real usa o assistente de primeiro arranque.
  const n = db.prepare('SELECT count(*) AS n FROM users').get().n;
  if (n) return null;
  const email = 'admin@stand.local';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  let password = '';
  for (let i = 0; i < 18; i++) password += alphabet[Math.floor(Math.random() * alphabet.length)];
  const t = now(),
    id = newId('usr');
  db.prepare(
    'INSERT INTO users(id,email,display_name,role,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
  ).run(id, email, 'Administrador', 'admin', hashPassword(password), t, t);
  fs.writeFileSync(
    LOGIN_FILE,
    `STAND LOGISTICS — LOGIN DE TESTE\n\nEmail: ${email}\nPassword: ${password}\n`,
    'utf8',
  );
  return { id, email, password };
}

export function repairLegacyGeneratedAdmin() {
  // v0.36.0 podia gerar um admin aleatório e depender de PRIMEIRO-LOGIN.txt.
  // Só removemos esse utilizador quando a instalação está inequivocamente virgem e o ficheiro não existe.
  if (fs.existsSync(LOGIN_FILE)) return false;
  const users = db.prepare('SELECT id,email,display_name,role,active FROM users').all();
  if (users.length !== 1) return false;
  const u = users[0];
  if (
    String(u.email).toLowerCase() !== 'admin@stand.local' ||
    u.display_name !== 'Administrador' ||
    u.role !== 'admin' ||
    !u.active
  )
    return false;
  const sessions = Number(db.prepare('SELECT count(*) n FROM sessions').get().n || 0);
  // O motor de automações cria automation_rules/main mesmo antes do primeiro login; isso não conta como utilização real.
  const records = Number(
    db.prepare("SELECT count(*) n FROM records WHERE NOT (type='automation_rules' AND id='main')").get().n ||
      0,
  );
  const auditRows = Number(
    db
      .prepare(
        "SELECT count(*) n FROM audit_log WHERE NOT (entity_type='automation_rules' AND entity_id='main')",
      )
      .get().n || 0,
  );
  if (sessions || records || auditRows) return false;
  db.prepare('DELETE FROM users WHERE id=?').run(u.id);
  return true;
}

export function audit(userId, entityType, entityId, action, beforeState, afterState) {
  prep(
    'INSERT INTO audit_log(user_id,entity_type,entity_id,action,before_state,after_state,created_at) VALUES(?,?,?,?,?,?,?)',
  ).run(
    userId || null,
    entityType,
    entityId,
    action,
    beforeState ? j(beforeState) : null,
    afterState ? j(afterState) : null,
    now(),
  );
}

let atomicSequence = 0;
export function atomicMutation(fn, label = 'mutation') {
  const safe =
    String(label || 'mutation')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .slice(0, 32) || 'mutation';
  const name = `sl_${safe}_${++atomicSequence}`;
  db.exec(`SAVEPOINT ${name}`);
  try {
    const result = fn();
    db.exec(`RELEASE SAVEPOINT ${name}`);
    return result;
  } catch (error) {
    try {
      db.exec(`ROLLBACK TO SAVEPOINT ${name}`);
    } catch {}
    try {
      db.exec(`RELEASE SAVEPOINT ${name}`);
    } catch {}
    throw error;
  }
}

export function refs(payload = {}) {
  return {
    fairId: payload.fairId || payload.fair_id || '',
    projectId: payload.projectId || payload.project_id || '',
    workerId: payload.workerId || payload.worker_id || '',
    supplierId: payload.supplierId || payload.supplier_id || '',
    costId: payload.costId || payload.cost_id || '',
  };
}
export function upsertRecord(type, payload, userId = null, action = 'upsert') {
  const id = String(payload.id || newId(type)),
    after = { ...payload, id };
  return atomicMutation(() => {
    const t = now(),
      r = refs(after),
      existing = prep('SELECT payload FROM records WHERE type=? AND id=?').get(type, id),
      before = existing ? parse(existing.payload, {}) : null;
    // Versão do registo (concorrência otimista, ver record-merge.mjs): só o servidor a define.
    after._rev = (Number(before?._rev) || 0) + 1;
    prep(`INSERT INTO records(type,id,fair_id,project_id,worker_id,supplier_id,cost_id,payload,archived,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(type,id) DO UPDATE SET fair_id=excluded.fair_id,project_id=excluded.project_id,worker_id=excluded.worker_id,
      supplier_id=excluded.supplier_id,cost_id=excluded.cost_id,payload=excluded.payload,archived=excluded.archived,updated_at=excluded.updated_at`).run(
      type,
      id,
      r.fairId || null,
      r.projectId || null,
      r.workerId || null,
      r.supplierId || null,
      r.costId || null,
      j(after),
      after.archived ? 1 : 0,
      t,
      t,
    );
    audit(userId, type, id, before ? action : 'create', before, after);
    if (type === 'app_config' && id === 'main') {
      setCurrency(after.currency);
      setCapaTemplate(after.capaTemplate);
    }
    return after;
  }, `record_${type}`);
}
export function getRecord(type, id) {
  const x = prep('SELECT payload FROM records WHERE type=? AND id=?').get(type, String(id));
  return x ? parse(x.payload, {}) : null;
}
export function listRecords(type, filters = {}) {
  const where = ['type=?'],
    args = [type];
  for (const [key, col] of [
    ['fairId', 'fair_id'],
    ['projectId', 'project_id'],
    ['workerId', 'worker_id'],
    ['supplierId', 'supplier_id'],
    ['costId', 'cost_id'],
  ]) {
    if (filters[key]) {
      where.push(`${col}=?`);
      args.push(String(filters[key]));
    }
  }
  if (filters.archived !== 'all') where.push('archived=0');
  const rows = prep(`SELECT payload FROM records WHERE ${where.join(' AND ')} ORDER BY updated_at DESC`).all(
    ...args,
  );
  return rows.map((x) => parse(x.payload, {}));
}
export function listFairRecordsByTypes(fairId, types = [], { archived = 'all' } = {}) {
  const out = {};
  for (const t of types) out[t] = [];
  const fid = String(fairId || '');
  if (!fid || !types.length) return out;
  const where = ['fair_id=?'];
  if (archived !== 'all') where.push('archived=0');
  const rows = prep(
    `SELECT type,payload FROM records WHERE ${where.join(' AND ')} ORDER BY updated_at DESC`,
  ).all(fid);
  for (const r of rows) if (out[r.type]) out[r.type].push(parse(r.payload, {}));
  return out;
}

const SEARCHABLE_TYPES = new Set([
  'fair',
  'project',
  'worker',
  'supplier',
  'travel',
  'cost',
  'invoice',
  'rfq',
  'document',
  'fair_transport_doc',
  'fair_checklist',
  'truck',
  'accommodation',
  'note',
]);
export function searchRecords(query, { types = [], limit = 60, archived = false } = {}) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const selected = (Array.isArray(types) ? types : []).map(String).filter((x) => SEARCHABLE_TYPES.has(x));
  const wanted = selected.length ? selected : [...SEARCHABLE_TYPES],
    max = Math.max(1, Math.min(120, Number(limit) || 60));
  const placeholders = wanted.map(() => '?').join(','),
    where = [`type IN (${placeholders})`],
    args = [...wanted];
  if (!archived) where.push('archived=0');
  // Pesquisa no JSON permanece server-side: evita transferir coleções inteiras para o browser.
  where.push('payload LIKE ?');
  args.push(`%${q.replace(/[\%_]/g, (m) => `\\${m}`)}%`);
  const rows = prep(
    `SELECT type,payload,updated_at FROM records WHERE ${where.join(' AND ')} ESCAPE '\\' ORDER BY updated_at DESC LIMIT ?`,
  ).all(...args, max);
  return rows.map((r) => ({ type: r.type, item: parse(r.payload, {}) }));
}
export function deleteRecord(type, id, userId = null) {
  const sid = String(id),
    before = getRecord(type, sid);
  if (!before) return false;
  return atomicMutation(() => {
    prep('DELETE FROM records WHERE type=? AND id=?').run(type, sid);
    audit(userId, type, sid, 'delete', before, null);
    // Anexos da entidade eliminada saem das listas e da Mala da Feira (ficam no disco e nos backups).
    // Cotações de frete e rent-a-car são fair_transport_doc, mas os anexos usam o docType.
    const owners = [...new Set([type, before.docType].filter(Boolean).map(String))];
    const orphans = prep(
      `SELECT id FROM attachments WHERE archived=0 AND entity_id=? AND entity_type IN (${owners.map(() => '?').join(',')})`,
    ).all(sid, ...owners);
    for (const a of orphans) {
      prep('UPDATE attachments SET archived=1 WHERE id=?').run(a.id);
      audit(userId, 'attachment', a.id, 'archive', null, { reason: 'entity_deleted', type, id: sid });
    }
    return true;
  }, `delete_${type}`);
}

let backupQueue = Promise.resolve();
export function backupNow(reason = 'manual', options = {}) {
  const run = backupQueue.then(() => createBackup(reason, options));
  backupQueue = run.catch(() => {});
  return run;
}
async function createBackup(reason, { retainName = '', allowIncomplete = false } = {}) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-') + '-' + newId('bkp'),
    dir = fs.mkdtempSync(path.toNamespacedPath(path.join(BACKUP_DIR, '.pending-'))),
    published = path.join(BACKUP_DIR, stamp);
  try {
    fs.mkdirSync(dir, { recursive: true });
    await sqliteBackup(db, path.toNamespacedPath(path.join(dir, 'stand-logistics.db')));
    const destFiles = path.join(dir, 'files');
    fs.mkdirSync(destFiles, { recursive: true });
    // Cópia e verificação assíncronas: o backup automático corre com a aplicação aberta e não a pode congelar.
    if (fs.existsSync(FILES_DIR))
      await fsp.cp(FILES_DIR, destFiles, {
        recursive: true,
        force: true,
        filter: (src) => path.basename(src) !== '.upload-tmp',
      });
    const verification = await verifyBackupDirectoryAsync(dir, { hashFiles: true }),
      sizeBytes = folderSize(dir);
    const recoverableIncomplete =
      allowIncomplete &&
      verification.integrity?.every((x) => String(x).toLowerCase() === 'ok') &&
      verification.issues.every((x) => ['missing_file', 'size_mismatch', 'hash_mismatch'].includes(x.kind));
    if (!verification.ok && !recoverableIncomplete)
      throw Error('backup_verification_failed:' + verification.issues.map((x) => x.kind).join(','));
    fs.writeFileSync(
      path.join(dir, 'backup.json'),
      JSON.stringify(
        { createdAt: now(), reason, db: 'stand-logistics.db', files: 'files', sizeBytes, verification },
        null,
        2,
      ),
    );
    fs.renameSync(dir, published);
    const externalConfig = path.join(CONFIG_DIR, 'BACKUP-EXTERNO.txt');
    if (process.env.STAND_DISABLE_EXTERNAL_BACKUP !== '1' && fs.existsSync(externalConfig)) {
      const externalRoot = fs.readFileSync(externalConfig, 'utf8').trim().replace(/^"|"$/g, '');
      if (externalRoot) {
        try {
          fs.mkdirSync(externalRoot, { recursive: true });
          await fsp.cp(published, path.join(externalRoot, path.basename(published)), {
            recursive: true,
            force: true,
          });
          pruneBackupFolder(externalRoot, retainName);
        } catch (e) {
          console.warn('[backup externo]', e.message);
        }
      }
    }
    pruneBackupFolder(BACKUP_DIR, retainName);
    return { ok: true, folder: published, createdAt: now() };
  } catch (e) {
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
}
// Pastas .pending-* de um backup interrompido. Só no arranque, antes de qualquer backup.
export const cleanupPendingBackups = () => removePendingBackups(BACKUP_DIR);
export async function ensureDailyBackup() {
  const today = new Date().toISOString().slice(0, 10);
  const exists = fs
    .readdirSync(BACKUP_DIR, { withFileTypes: true })
    .some(
      (x) =>
        x.isDirectory() &&
        x.name.startsWith(today) &&
        fs.existsSync(path.join(BACKUP_DIR, x.name, 'backup.json')),
    );
  if (!exists) return backupNow('automatic-startup');
  return { ok: true, skipped: true };
}

function folderSize(dir) {
  let total = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    try {
      total += e.isDirectory() ? folderSize(p) : fs.statSync(p).size;
    } catch {}
  }
  return total;
}

const verifyBackupDir = verifyBackupDirectory;
export function verifyBackup(name, { hashFiles = true } = {}) {
  const safe = path.basename(String(name || '')),
    dir = path.join(BACKUP_DIR, safe);
  if (!safe || dir !== path.join(BACKUP_DIR, safe) || !fs.existsSync(dir))
    throw new Error('backup_not_found');
  const result = verifyBackupDir(dir, { hashFiles }),
    metaPath = path.join(dir, 'backup.json');
  let meta = {};
  try {
    meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch {}
  fs.writeFileSync(metaPath, JSON.stringify({ ...meta, verification: result }, null, 2));
  return { name: safe, ...result };
}
export function verifyLatestBackup({ hashFiles = true } = {}) {
  const list = listBackups();
  if (!list.length)
    return { ok: false, issues: [{ kind: 'no_backup', message: 'Ainda não existem backups.' }] };
  return verifyBackup(list[0].name, { hashFiles });
}
export async function ensureWeeklyBackupVerification() {
  let last = {};
  try {
    last = parse(
      db.prepare("SELECT value FROM settings WHERE key='last_backup_verification'").get()?.value || '{}',
      {},
    );
  } catch {}
  const age = last.checkedAt ? Date.now() - new Date(last.checkedAt).getTime() : Infinity;
  if (age < 7 * 864e5) return last;
  const latest = listBackups()[0];
  const result = latest
    ? { name: latest.name, ...(await verifyBackupDirectoryAsync(path.join(BACKUP_DIR, latest.name))) }
    : { ok: false, issues: [{ kind: 'no_backup', message: 'Ainda não existem backups.' }] };
  db.prepare(
    `INSERT INTO settings(key,value,updated_at) VALUES('last_backup_verification',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`,
  ).run(j(result), now());
  return result;
}

export function listBackups() {
  return fs
    .readdirSync(BACKUP_DIR, { withFileTypes: true })
    .filter((x) => x.isDirectory() && !x.name.startsWith('.'))
    .map((x) => {
      const dir = path.join(BACKUP_DIR, x.name),
        metaPath = path.join(dir, 'backup.json');
      let meta = {};
      try {
        meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch {}
      return {
        name: x.name,
        createdAt: meta.createdAt || x.name,
        reason: meta.reason || 'desconhecido',
        size: Number(meta.sizeBytes) || folderSize(dir),
        hasDb: fs.existsSync(path.join(dir, 'stand-logistics.db')),
        hasFiles: fs.existsSync(path.join(dir, 'files')),
        verification: meta.verification || null,
        healthy: meta.verification?.ok ?? null,
      };
    })
    .filter((x) => x.hasDb)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
function normName(v = '') {
  return String(v)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
export function recordSnapshot() {
  const byType = {};
  for (const r of prep('SELECT type,payload FROM records').all())
    (byType[r.type] || (byType[r.type] = [])).push(parse(r.payload, {}));
  return byType;
}
export function diagnostics(snapshot = null, { quick = false } = {}) {
  const integrityMode = quick ? 'quick_check' : 'integrity_check',
    integrity = db
      .prepare(`PRAGMA ${integrityMode}`)
      .all()
      .map((x) => Object.values(x)[0]),
    byType = snapshot || recordSnapshot();
  const ids = (t) => new Set((byType[t] || []).map((x) => String(x.id))),
    fairs = ids('fair'),
    projects = ids('project'),
    workers = ids('worker'),
    suppliers = ids('supplier'),
    costs = ids('cost'),
    issues = [],
    warnings = [];
  const need = (cond, kind, msg, meta = {}) => {
    if (cond) issues.push({ kind, message: msg, ...meta });
  };
  for (const x of byType.project || [])
    need(
      x.fairId && !fairs.has(String(x.fairId)),
      'orphan_project',
      `Projeto sem Feira: ${x.projectName || x.name || x.id}`,
      { id: x.id, fairId: x.fairId },
    );
  for (const x of byType.fair_team || []) {
    need(
      x.fairId && !fairs.has(String(x.fairId)),
      'orphan_team_fair',
      `Equipa aponta para Feira inexistente`,
      { id: x.id, fairId: x.fairId },
    );
    need(
      x.workerId && !workers.has(String(x.workerId)),
      'orphan_team_worker',
      `Equipa aponta para trabalhador inexistente`,
      { id: x.id, workerId: x.workerId },
    );
  }
  for (const type of [
    'travel',
    'accommodation',
    'truck',
    'requirement',
    'task',
    'budget',
    'cost',
    'contact',
    'occurrence',
    'rfq',
    'invoice',
  ])
    for (const x of byType[type] || []) {
      need(
        x.fairId && !fairs.has(String(x.fairId)),
        `orphan_${type}_fair`,
        `${type} aponta para Feira inexistente`,
        { id: x.id, fairId: x.fairId },
      );
      need(
        x.projectId && !projects.has(String(x.projectId)),
        `orphan_${type}_project`,
        `${type} aponta para Projeto inexistente`,
        { id: x.id, projectId: x.projectId },
      );
      need(
        x.supplierId && !suppliers.has(String(x.supplierId)),
        `orphan_${type}_supplier`,
        `${type} aponta para Fornecedor inexistente`,
        { id: x.id, supplierId: x.supplierId },
      );
    }
  for (const x of byType.invoice || [])
    need(
      x.costId && !costs.has(String(x.costId)),
      'orphan_invoice_cost',
      'Fatura aponta para custo inexistente',
      { id: x.id, costId: x.costId },
    );
  for (const c of orphanLinkedCosts(byType))
    need(
      true,
      'orphan_linked_cost',
      `Custo adjudicado sem ${
        {
          accommodation: 'o alojamento',
          travel: 'a viagem',
          truck: 'o camião',
          fair_transport_doc: 'a cotação / rent-a-car',
        }[c.linkedEntityType] || 'o registo'
      } de origem: ${c.description || c.id}`,
      { id: c.id, linkedEntityType: c.linkedEntityType, linkedEntityId: c.linkedEntityId },
    );
  const archiveFair = new Set((byType.fair_archive || []).map((x) => String(x.fairId)));
  for (const f of byType.fair || [])
    if ((f.isClosed || f.state === 'Concluída') && !archiveFair.has(String(f.id)))
      warnings.push({
        kind: 'closed_without_snapshot',
        message: `Feira concluída sem snapshot: ${f.name || f.id}`,
        id: f.id,
      });
  for (const type of ['worker', 'supplier']) {
    const seen = new Map();
    for (const x of byType[type] || []) {
      const key = normName(x.name);
      if (!key) continue;
      const a = seen.get(key) || [];
      a.push(x.id);
      seen.set(key, a);
    }
    for (const [name, arr] of seen)
      if (arr.length > 1)
        warnings.push({
          kind: `duplicate_${type}`,
          message: `Possível duplicado em ${type}: ${name}`,
          ids: arr,
        });
  }
  const attachmentRows = db.prepare('SELECT * FROM attachments WHERE archived=0').all();
  for (const a of attachmentRows) {
    const full = path.join(FILES_DIR, a.relative_path);
    if (!fs.existsSync(full))
      issues.push({
        kind: 'missing_file',
        message: `Ficheiro físico em falta: ${a.file_name}`,
        id: a.id,
        relativePath: a.relative_path,
      });
    else {
      const size = fs.statSync(full).size;
      if (Number(a.size) !== size)
        warnings.push({
          kind: 'file_size_mismatch',
          message: `Tamanho diferente: ${a.file_name}`,
          id: a.id,
          dbSize: Number(a.size),
          diskSize: size,
        });
    }
  }
  const counts = {};
  for (const [type, arr] of Object.entries(byType)) counts[type] = arr.length;
  const backups = listBackups(),
    lastHealthy = backups.find((x) => x.healthy === true) || null;
  return {
    ok: integrity.every((x) => String(x).toLowerCase() === 'ok') && issues.length === 0,
    integrity,
    integrityMode,
    issues,
    warnings,
    counts,
    attachments: attachmentRows.length,
    databaseBytes: fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0,
    filesBytes: folderSize(FILES_DIR),
    backups: backups.length,
    lastHealthyBackup: lastHealthy,
    auditRows: Number(db.prepare('SELECT count(*) n FROM audit_log').get().n),
  };
}
export async function restoreBackup(name, userId = null) {
  recoverRestore(db, DATA_DIR);
  if (fs.existsSync(restoreJournal(DATA_DIR))) throw Error('restore_cleanup_pending');
  const safe = path.basename(String(name || '')),
    dir = path.join(BACKUP_DIR, safe),
    srcDb = path.join(dir, 'stand-logistics.db'),
    srcFiles = path.join(dir, 'files');
  if (!safe || dir !== path.join(BACKUP_DIR, safe) || !fs.existsSync(srcDb))
    throw new Error('backup_not_found');
  const verification = verifyBackupDir(dir, { hashFiles: true });
  if (!verification.ok)
    throw Error('backup_verification_failed:' + verification.issues.map((x) => x.kind).join(','));
  const id = newId('restore').replace(/[^a-z0-9-]/gi, '-'),
    tmpFiles = path.join(DATA_DIR, '.restore-files-' + id),
    oldFiles = path.join(DATA_DIR, '.pre-restore-files-' + id);
  try {
    fs.mkdirSync(tmpFiles);
    if (fs.existsSync(srcFiles)) fs.cpSync(srcFiles, tmpFiles, { recursive: true, force: true });
  } catch (e) {
    fs.rmSync(tmpFiles, { recursive: true, force: true });
    throw e;
  }
  writeRestoreJournal(DATA_DIR, { id, stage: tmpFiles, previous: oldFiles });
  let attached = false;
  try {
    db.prepare('ATTACH DATABASE ? AS restore_src').run(path.toNamespacedPath(srcDb));
    attached = true;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        DELETE FROM sessions; DELETE FROM attachments; DELETE FROM records; DELETE FROM audit_log; DELETE FROM settings; DELETE FROM migration_runs; DELETE FROM users;
        INSERT INTO users(id,email,display_name,role,password_hash,active,created_at,updated_at) SELECT id,email,display_name,role,password_hash,active,created_at,updated_at FROM restore_src.users;
        INSERT INTO records(type,id,fair_id,project_id,worker_id,supplier_id,cost_id,payload,archived,created_at,updated_at)
          SELECT type,id,fair_id,project_id,worker_id,supplier_id,cost_id,payload,archived,created_at,updated_at
          FROM restore_src.records;
        INSERT INTO attachments(id,fair_id,worker_id,supplier_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at)
          SELECT id,fair_id,worker_id,supplier_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at
          FROM restore_src.attachments;
        INSERT INTO audit_log(id,user_id,entity_type,entity_id,action,before_state,after_state,created_at)
          SELECT id,user_id,entity_type,entity_id,action,before_state,after_state,created_at
          FROM restore_src.audit_log;
        INSERT INTO settings(key,value,updated_at) SELECT key,value,updated_at FROM restore_src.settings;
        INSERT INTO migration_runs(id,source_version,source_exported_at,status,counts,errors,created_at,completed_at)
          SELECT id,source_version,source_exported_at,status,counts,errors,created_at,completed_at
          FROM restore_src.migration_runs;
      `);
      if (fs.existsSync(FILES_DIR)) fs.renameSync(FILES_DIR, oldFiles);
      else fs.mkdirSync(oldFiles);
      fs.renameSync(tmpFiles, FILES_DIR);
      markRestoreCommitted(db, id, now());
      db.exec('COMMIT');
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw e;
    }
  } catch (e) {
    recoverRestore(db, DATA_DIR);
    throw e;
  } finally {
    if (attached)
      try {
        db.exec('DETACH DATABASE restore_src');
      } catch {}
  }
  recoverRestore(db, DATA_DIR);
  audit(userId, 'system', 'backup-restore', 'restore_backup', null, { backup: safe, restoredAt: now() });
  return { ok: true, backup: safe, requiresLogin: true, diagnostics: diagnostics() };
}

repairLegacyGeneratedAdmin();
if (process.env.STAND_TEST_AUTOCREATE_ADMIN === '1') ensureAdmin();
