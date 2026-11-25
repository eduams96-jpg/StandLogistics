import fs from 'node:fs';
import recovery from './update-recovery.cjs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { APP_VERSION, APP_SCHEMA_VERSION, UPDATE_FORMAT } from './version.mjs';
import { rollbackSnapshotsToPrune } from './backup-retention.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UPDATE_DIR = process.env.STAND_UPDATE_DIR
  ? path.resolve(process.env.STAND_UPDATE_DIR)
  : path.join(ROOT, 'updates');
const DATA_DIR = process.env.STAND_DATA_DIR
  ? path.resolve(process.env.STAND_DATA_DIR)
  : path.join(ROOT, 'data');
const STAGED_META = path.join(UPDATE_DIR, 'staged-update.json');
const RESULT_FILE = path.join(DATA_DIR, 'update-result.json');
const HISTORY_FILE = path.join(DATA_DIR, 'update-history.json');
export const MAX_PACKAGE_BYTES = 64 * 1024 * 1024;
const updateState = () =>
  recovery.markerState(process.env.STAND_DESKTOP_UPDATE_MARKER, UPDATE_DIR, { recover: true });
const updateBusy = () => updateState().busy;
function requireUpdateIdle() {
  if (updateBusy()) throw new Error('update_in_progress');
}
const FORBIDDEN_ROOTS = new Set(['data', 'backups', 'runtime', 'updates', 'migration-reports', '.git']);
const PROTECTED_FILES = new Set(['PRIMEIRO-LOGIN.txt', 'BACKUP-EXTERNO.txt', 'EMAIL-SMTP.json']);

fs.mkdirSync(UPDATE_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const cleanName = (n) =>
  String(n || 'update.slupdate')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .slice(0, 160) || 'update.slupdate';
const normPath = (p) => String(p || '').replace(/\\/g, '/');

export function compareVersions(a, b) {
  const pa = String(a || '0')
      .replace(/[^0-9.].*$/, '')
      .split('.')
      .map(Number),
    pb = String(b || '0')
      .replace(/[^0-9.].*$/, '')
      .split('.')
      .map(Number),
    n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] || 0,
      y = pb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}
function safeRelative(p) {
  p = normPath(p);
  if (!p || p.startsWith('/') || /^[A-Za-z]:/.test(p) || p.split('/').includes('..'))
    throw new Error('update_invalid_path');
  const parts = p.split('/');
  if (
    parts.some(
      (x) =>
        !x ||
        x === '.' ||
        /[<>:"|?*\x00-\x1f]/.test(x) ||
        /[. ]$/.test(x) ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x),
    )
  )
    throw new Error('update_invalid_path');
  const first = parts[0].toLowerCase();
  if (FORBIDDEN_ROOTS.has(first) || [...PROTECTED_FILES].some((x) => x.toLowerCase() === p.toLowerCase()))
    throw new Error(`update_protected_path:${p}`);
  return p;
}
function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
export function readUpdateHistory() {
  const x = readJson(HISTORY_FILE, []);
  return Array.isArray(x) ? x : [];
}
export function readUpdateResult() {
  return readJson(RESULT_FILE, null);
}
export function readStagedUpdate() {
  const m = readJson(STAGED_META, null);
  if (!m || !m.packagePath || !fs.existsSync(m.packagePath)) return null;
  return m;
}
export function validateUpdateObject(obj, { allowCurrent = false, allowOlder = false } = {}) {
  if (!obj || obj.format !== UPDATE_FORMAT || obj.product !== 'Stand Logistics')
    throw new Error('update_invalid_format');
  if (!/^\d+\.\d+\.\d+(?:[.-][A-Za-z0-9.-]+)?$/.test(String(obj.version || '')))
    throw new Error('update_invalid_version');
  if (!allowOlder && !allowCurrent && compareVersions(obj.version, APP_VERSION) <= 0)
    throw new Error('update_not_newer');
  if (!allowOlder && allowCurrent && compareVersions(obj.version, APP_VERSION) < 0)
    throw new Error('update_older_version');
  if (obj.minVersion && compareVersions(APP_VERSION, obj.minVersion) < 0)
    throw new Error(`update_requires_${obj.minVersion}`);
  if (!Number.isInteger(obj.schemaVersion) || obj.schemaVersion < APP_SCHEMA_VERSION)
    throw new Error('update_schema_older_than_current');
  if (!Array.isArray(obj.files) || !obj.files.length) throw new Error('update_without_files');
  const seen = new Set();
  let total = 0;
  for (const f of obj.files) {
    const rel = safeRelative(f.path),
      key = rel.toLowerCase();
    if (seen.has(key)) throw new Error(`update_duplicate_path:${rel}`);
    seen.add(key);
    const data = Buffer.from(typeof f.dataBase64 === 'string' ? f.dataBase64 : '', 'base64');
    if (typeof f.dataBase64 !== 'string' || data.toString('base64') !== f.dataBase64)
      throw new Error(`update_invalid_base64:${rel}`);
    if (data.length !== Number(f.size)) throw new Error(`update_size_mismatch:${rel}`);
    if (sha256(data) !== String(f.sha256 || '')) throw new Error(`update_hash_mismatch:${rel}`);
    total += data.length;
  }
  for (const p of obj.remove || []) safeRelative(p);
  return { ok: true, totalBytes: total, fileCount: obj.files.length };
}
export function packageSummary(obj) {
  return {
    format: obj.format,
    product: obj.product,
    version: obj.version,
    versionTag: obj.versionTag || obj.version,
    minVersion: obj.minVersion || '',
    schemaVersion: Number(obj.schemaVersion || 0),
    publishedAt: obj.publishedAt || '',
    channel: obj.channel || 'stable',
    releaseNotes: Array.isArray(obj.releaseNotes) ? obj.releaseNotes : [],
    fileCount: obj.files?.length || 0,
    totalBytes: (obj.files || []).reduce((n, f) => n + Number(f.size || 0), 0),
    rollbackSafe: obj.rollbackSafe !== false,
  };
}
export function inspectUpdateBase64(dataBase64, options = {}) {
  const raw = Buffer.from(String(dataBase64 || ''), 'base64');
  if (!raw.length) throw new Error('update_file_required');
  if (raw.length > MAX_PACKAGE_BYTES) throw new Error('update_package_too_large');
  let obj;
  try {
    obj = JSON.parse(raw.toString('utf8'));
  } catch {
    throw new Error('update_invalid_json');
  }
  validateUpdateObject(obj, options);
  return { raw, obj, summary: packageSummary(obj) };
}
export function stageUpdatePackage({ fileName, dataBase64 }) {
  requireUpdateIdle();
  if (
    !String(fileName || '')
      .toLowerCase()
      .endsWith('.slupdate')
  )
    throw new Error('update_extension_required');
  const { raw, summary } = inspectUpdateBase64(dataBase64);
  const name = `staged-${cleanName(fileName)}`,
    packagePath = path.join(UPDATE_DIR, name);
  fs.writeFileSync(packagePath, raw);
  const meta = {
    stagedAt: new Date().toISOString(),
    originalName: cleanName(fileName),
    packagePath,
    packageSha256: sha256(raw),
    summary,
  };
  fs.writeFileSync(STAGED_META, JSON.stringify(meta, null, 2));
  return meta;
}
export function clearStagedUpdate() {
  requireUpdateIdle();
  const m = readStagedUpdate();
  if (m?.packagePath) fs.rmSync(m.packagePath, { force: true });
  fs.rmSync(STAGED_META, { force: true });
  return { ok: true };
}
export function currentUpdateStatus() {
  const history = readUpdateHistory(),
    latest = history[0] || null,
    staged = readStagedUpdate(),
    result = readUpdateResult();
  let canRollback = false,
    rollbackId = '';
  if (latest && latest.type !== 'rollback' && latest.to === APP_VERSION && latest.rollback) {
    const rp = path.resolve(String(latest.rollback));
    const inside = rp.startsWith(path.resolve(UPDATE_DIR) + path.sep) || rp === path.resolve(UPDATE_DIR);
    if (
      inside &&
      fs.existsSync(rp) &&
      Number(latest.schemaBefore || APP_SCHEMA_VERSION) === Number(latest.schemaAfter || APP_SCHEMA_VERSION)
    ) {
      canRollback = true;
      rollbackId = String(latest.id || '');
    }
  }
  const state = updateState(),
    busy = state.busy;
  return {
    ok: true,
    currentVersion: APP_VERSION,
    currentSchema: APP_SCHEMA_VERSION,
    staged,
    result,
    history: history.slice(0, 12),
    busy,
    recoveryNeeded: state.recoveryNeeded,
    recovered: !!state.recovered,
    canRollback: canRollback && !busy,
    rollbackId,
    updateDir: UPDATE_DIR,
  };
}
export function stagedPackagePath() {
  requireUpdateIdle();
  const m = readStagedUpdate();
  if (!m) throw new Error('update_not_staged');
  const raw = fs.readFileSync(m.packagePath);
  if (m.packageSha256 && sha256(raw) !== m.packageSha256) throw new Error('update_staged_package_changed');
  const inspected = inspectUpdateBase64(raw.toString('base64'));
  if (inspected.summary.version !== m.summary?.version) throw new Error('update_staged_package_changed');
  return { path: m.packagePath, meta: m };
}
export function rollbackEntry(id = '') {
  requireUpdateIdle();
  const h = readUpdateHistory(),
    entry = id ? h.find((x) => String(x.id || '') === String(id)) : h[0];
  if (!entry || !entry.rollback) throw new Error('rollback_not_available');
  if (entry.to !== APP_VERSION) throw new Error('rollback_not_latest_version');
  if (Number(entry.schemaBefore || APP_SCHEMA_VERSION) !== Number(entry.schemaAfter || APP_SCHEMA_VERSION))
    throw new Error('rollback_schema_not_safe');
  const rp = path.resolve(String(entry.rollback)),
    upd = path.resolve(UPDATE_DIR) + path.sep;
  if (!rp.startsWith(upd) || !fs.existsSync(rp)) throw new Error('rollback_snapshot_missing');
  return { ...entry, rollbackPath: rp };
}

// O atualizador cria um snapshot completo da aplicação por atualização (updates/rollback) e nunca os apagava.
// Ficam os `keep` mais recentes e, sempre, o snapshot de que o "Reverter" atual depende.
export async function pruneRollbackSnapshots({ keep = 3 } = {}) {
  if (updateBusy()) return [];
  const dir = path.join(UPDATE_DIR, 'rollback');
  if (!fs.existsSync(dir)) return [];
  const names = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((x) => x.isDirectory() && /^\d{8}-\d{6}/.test(x.name))
    .map((x) => x.name);
  const latest = readUpdateHistory()[0];
  const protect = latest?.rollback ? path.basename(String(latest.rollback)) : '';
  const removed = [];
  for (const name of rollbackSnapshotsToPrune(names, { keep, protect }))
    try {
      // Assíncrono: na primeira vez podem ser centenas de MB e a aplicação já está aberta.
      if (updateBusy()) break;
      await fs.promises.rm(path.join(dir, name), { recursive: true, force: true });
      removed.push(name);
    } catch (e) {
      console.warn('[rollback retenção]', e.message);
    }
  return removed;
}
