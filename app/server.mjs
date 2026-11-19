import http from 'node:http';
import { createAutomationDigest } from './automation-digest.mjs';
import { createWeeklySummary, weeklySummaryContent } from './weekly-summary.mjs';
import { fairWorkspace, sharedWorkspaceLists, withFairStatus } from './fair-workspace.mjs';
const todayWithStatus = (r) => (withFairStatus(r.command || { fairs: [] }), r);
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  db,
  ROOT,
  DATA_DIR,
  BACKUP_DIR,
  FILES_DIR,
  now,
  parse,
  listRecords,
  listFairRecordsByTypes,
  searchRecords,
  getRecord,
  upsertRecord,
  deleteRecord,
  audit,
  atomicMutation,
  backupNow,
  ensureDailyBackup,
  listBackups,
  restoreBackup,
  diagnostics,
  verifyBackup,
  verifyLatestBackup,
  ensureWeeklyBackupVerification,
  runAppMigrations,
  appMigrationStatus,
} from './db.mjs';
import { verifyPassword, hashPassword, newToken, tokenHash, newId } from './security.mjs';
import { previewMigration, importMigration, auditMigration } from './migration.mjs';
import { previewBulkImport, importBulk } from './bulk-import.mjs';
import {
  syncAutomationEvents,
  automationEvents,
  automationSummary,
  automationRules,
  saveAutomationRules,
  actOnAutomationEvent,
  automationDigestText,
} from './automations.mjs';
import { smtpStatus, sendMail, saveSmtpConfig } from './smtp.mjs';
import { dataHealthReport, analyticsReport } from './intelligence.mjs';
import { moneyOverview } from './money-overview.mjs';
import { areaOverview } from './area-overview.mjs';
import {
  operationalSnapshot,
  operationalCommandCenter,
  operationalTodayWorkspace,
  safeDeleteProjects,
  performOperationalAction,
  procurementLifecycleReport,
  procurementWorkspace,
  editionComparison,
} from './operations.mjs';
import {
  workersWorkspace,
  workerProfileWorkspace,
  suppliersWorkspace,
  supplierProfileWorkspace,
  capacityWorkspace,
  financeWorkspace,
  travelWorkspace,
  communicationsWorkspace,
  setupWorkspace,
  documentsWorkspace,
  templatesWorkspace,
} from './workspaces.mjs';
import { APP_VERSION, APP_VERSION_TAG, APP_DISPLAY_VERSION } from './version.mjs';
import {
  stageUpdatePackage,
  currentUpdateStatus,
  clearStagedUpdate,
  stagedPackagePath,
  rollbackEntry,
} from './update.mjs';

const PORT = Number(process.env.STAND_PORT || 3030),
  HOST = process.env.STAND_HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(ROOT, 'public');
const DESKTOP_MODE = process.env.STAND_DESKTOP === '1',
  PROGRAM_ROOT = process.env.STAND_DESKTOP_ROOT ? path.resolve(process.env.STAND_DESKTOP_ROOT) : ROOT;
const JSON_LIMIT = 64 * 1024 * 1024;
const CONTROL_FILE = path.join(DATA_DIR, 'server-control.json'),
  CONTROL_TOKEN = randomBytes(24).toString('hex');
let shuttingDown = false;
const downloadTickets = new Map(),
  loginAttempts = new Map(),
  staticCache = new Map();
const APP_MIGRATIONS = runAppMigrations();
function loopback(req) {
  const a = String(req.socket.remoteAddress || '');
  return a === '127.0.0.1' || a === '::1' || a.endsWith(':127.0.0.1');
}

const SAFE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};
function send(res, status, body, headers = {}) {
  const data = Buffer.isBuffer(body)
    ? body
    : typeof body === 'string'
      ? Buffer.from(body)
      : Buffer.from(JSON.stringify(body));
  res.writeHead(status, { ...SAFE_HEADERS, 'Content-Length': data.length, ...headers });
  res.end(data);
}
function jsonRes(res, status, obj) {
  send(res, status, obj, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
}
function bad(res, status, msg, extra = {}) {
  jsonRes(res, status, { ok: false, error: msg, ...extra });
}
async function readJson(req) {
  let size = 0,
    chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > JSON_LIMIT) throw new Error('request_too_large');
    chunks.push(c);
  }
  const s = Buffer.concat(chunks).toString('utf8');
  return s ? JSON.parse(s) : {};
}
function bearer(req) {
  const a = String(req.headers.authorization || '');
  return a.startsWith('Bearer ') ? a.slice(7).trim() : '';
}
function userFor(req) {
  const tok = bearer(req);
  if (!tok) return null;
  const h = tokenHash(tok),
    t = now();
  const row = db
    .prepare(
      `SELECT u.id,u.email,u.display_name,u.role,s.id session_id,s.last_seen_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1`,
    )
    .get(h, t);
  if (!row) return null;
  if (!row.last_seen_at || Date.now() - Date.parse(row.last_seen_at) > 60000)
    db.prepare('UPDATE sessions SET last_seen_at=? WHERE id=?').run(t, row.session_id);
  return row;
}
function auth(req, res) {
  const u = userFor(req);
  if (!u) {
    bad(res, 401, 'authentication_required');
    return null;
  }
  return u;
}
function canWrite(u) {
  return u && ['admin', 'editor'].includes(String(u.role || ''));
}
function okRoute(req, res, fn) {
  const u = auth(req, res);
  if (!u) return;
  try {
    return jsonRes(res, 200, { ok: true, ...fn() });
  } catch (e) {
    return bad(res, 400, e.message);
  }
}
function requireWrite(u, res) {
  if (!canWrite(u)) {
    bad(res, 403, 'read_only_user');
    return false;
  }
  return true;
}
function requireAdmin(u, res) {
  if (String(u?.role || '') !== 'admin') {
    bad(res, 403, 'admin_required');
    return false;
  }
  return true;
}
function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    active: !!row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function loginKey(req, email = '') {
  return `${String(req.socket.remoteAddress || 'unknown')}|${String(email || '')
    .trim()
    .toLowerCase()}`;
}
function loginGate(req, email = '') {
  const key = loginKey(req, email),
    t = Date.now(),
    x = loginAttempts.get(key);
  if (!x) return { ok: true, key };
  if (t - x.firstAt > 5 * 60 * 1000) {
    loginAttempts.delete(key);
    return { ok: true, key };
  }
  if (x.lockUntil && x.lockUntil > t)
    return { ok: false, key, retryAfter: Math.max(1, Math.ceil((x.lockUntil - t) / 1000)) };
  return { ok: true, key };
}
function loginFailed(key) {
  const t = Date.now(),
    x = loginAttempts.get(key);
  const next =
    !x || t - x.firstAt > 5 * 60 * 1000
      ? { count: 1, firstAt: t, lockUntil: 0 }
      : { ...x, count: x.count + 1 };
  if (next.count >= 10) next.lockUntil = t + 60 * 1000;
  loginAttempts.set(key, next);
  if (loginAttempts.size > 256)
    for (const [k, v] of loginAttempts) if (t - v.firstAt > 5 * 60 * 1000) loginAttempts.delete(k);
}
function loginSucceeded(key) {
  loginAttempts.delete(key);
}

function desktopLocalUser() {
  if (!DESKTOP_MODE) return null;
  const email = 'desktop-local@stand.local';
  let row = db.prepare('SELECT * FROM users WHERE lower(email)=lower(?)').get(email);
  if (!row) {
    const id = newId('usr'),
      t = now(),
      password = randomBytes(48).toString('base64url');
    atomicMutation(() => {
      db.prepare(
        'INSERT INTO users(id,email,display_name,role,password_hash,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
      ).run(id, email, 'Utilizador local', 'admin', hashPassword(password), 1, t, t);
      audit(id, 'system', 'desktop-local', 'enable_local_mode', null, {
        mode: 'desktop-local',
        version: APP_VERSION,
      });
    }, 'desktop_local_user');
    row = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  } else if (!row.active || row.role !== 'admin' || row.display_name !== 'Utilizador local') {
    db.prepare('UPDATE users SET display_name=?,role=?,active=1,updated_at=? WHERE id=?').run(
      'Utilizador local',
      'admin',
      now(),
      row.id,
    );
    row = db.prepare('SELECT * FROM users WHERE id=?').get(row.id);
  }
  return row;
}
function issueSession(row, { days = 30 } = {}) {
  const token = newToken(),
    id = newId('ses'),
    t = now(),
    expires = new Date(Date.now() + Number(days || 30) * 864e5).toISOString();
  db.prepare(
    'INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at,last_seen_at) VALUES(?,?,?,?,?,?)',
  ).run(id, row.id, tokenHash(token), expires, t, t);
  return { token, expires };
}
const maybeSendAutomationDigest = createAutomationDigest({
  readRules: automationRules,
  saveRules: (patch) => saveAutomationRules(patch, null),
  smtpStatus,
  summary: automationSummary,
  digestText: automationDigestText,
  sendMail,
});
function weeklyContent({ today } = {}) {
  const shared = sharedWorkspaceLists();
  return weeklySummaryContent(
    withFairStatus(operationalCommandCenter()).fairs,
    (fid) => fairWorkspace(fid, { shared }) || {},
    today ? { today } : {},
  );
}
const maybeSendWeeklySummary = createWeeklySummary({
  readRules: automationRules,
  saveRules: (patch) => saveAutomationRules(patch, null),
  smtpStatus,
  content: weeklyContent,
  sendMail,
});
function localUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const n of list || [])
      if (n.family === 'IPv4' && !n.internal) out.push(`http://${n.address}:${PORT}`);
  return out;
}
function networkInfo() {
  const lan = [],
    tailscale = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const n of list || [])
      if (n.family === 'IPv4' && !n.internal) {
        const url = `http://${n.address}:${PORT}`,
          m = n.address.match(/^100\.(\d+)\./),
          isTs = !!(m && Number(m[1]) >= 64 && Number(m[1]) <= 127);
        (isTs ? tailscale : lan).push(url);
      }
  return { local: `http://localhost:${PORT}`, lan, tailscale, all: [...lan, ...tailscale] };
}
function systemStatus() {
  const update = currentUpdateStatus(),
    m = process.memoryUsage();
  return {
    pid: process.pid,
    platform: process.platform,
    desktop: DESKTOP_MODE,
    version: APP_VERSION_TAG,
    schema: appMigrationStatus(),
    memory: { rss: m.rss, heapUsed: m.heapUsed, heapTotal: m.heapTotal, external: m.external },
    updateHistory: update.history,
    dataDir: DATA_DIR,
    backupDir: BACKUP_DIR,
    filesDir: FILES_DIR,
    programRoot: PROGRAM_ROOT,
    update,
  };
}
function recordRefs(type, p = {}) {
  const x = {
    type,
    id: p.id || '',
    label: p.name || p.projectName || p.title || p.number || p.description || p.id || type,
  };
  if (type === 'fair') x.fairId = p.id;
  else x.fairId = p.fairId || '';
  x.projectId = p.projectId || '';
  x.workerId = p.workerId || '';
  x.supplierId = p.supplierId || '';
  return x;
}
function dashboard() {
  const all = (t) => listRecords(t, { archived: 'all' }),
    activeFairs = all('fair').filter((f) => !f.isClosed && f.state !== 'Concluída'),
    workers = all('worker').filter((w) => !w.archived),
    travels = all('travel');
  let pendingTravel = 0;
  for (const t of travels)
    for (const wid of (t.workerIds || [t.workerId]).filter(Boolean)) {
      const st = String((t.passengerStatus || {})[String(wid)] || 'Por tratar');
      if (!['Confirmada', 'Emitida', 'Confirmada / Emitida'].includes(st)) pendingTravel++;
    }
  const costs = all('cost'),
    budget = all('budget').reduce((n, x) => n + Number(x.amount || 0), 0),
    adjudicated = costs
      .filter((x) => x.costStage === 'Adjudicado')
      .reduce((n, x) => n + Number(x.amount || 0), 0),
    spent = costs.filter((x) => x.costStage !== 'Adjudicado').reduce((n, x) => n + Number(x.amount || 0), 0);
  const upcoming = activeFairs
    .filter((f) => f.eventStart)
    .sort((a, b) => String(a.eventStart).localeCompare(String(b.eventStart)))
    .slice(0, 8);
  return {
    activeFairs: activeFairs.length,
    workers: workers.length,
    pendingTravel,
    budget,
    adjudicated,
    spent,
    remaining: budget - adjudicated - spent,
    upcoming,
  };
}
function safeName(n = 'file') {
  return (
    String(n)
      .replace(/[^\p{L}\p{N}._-]+/gu, '_')
      .slice(0, 150) || 'file'
  );
}
function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}
function attachmentRow(r) {
  return { ...r, size: Number(r.size), archived: !!r.archived };
}
async function receiveRawAttachment(req, res, url, u) {
  const entityType = String(url.searchParams.get('entityType') || '').trim(),
    entityId = String(url.searchParams.get('entityId') || '').trim(),
    fileName = String(url.searchParams.get('fileName') || '').trim();
  if (!entityType || !entityId || !fileName) return bad(res, 400, 'attachment_metadata_required');
  const expected = Number(req.headers['content-length'] || 0);
  if (expected > 25 * 1024 * 1024) return bad(res, 413, 'file_too_large');
  const id = newId('att'),
    tmpDir = path.join(FILES_DIR, '.upload-tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const tmp = path.join(tmpDir, `${id}.part`),
    hash = createHash('sha256');
  let size = 0,
    fh = null;
  try {
    fh = await fsp.open(tmp, 'w');
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 25 * 1024 * 1024) {
        req.resume?.();
        throw Object.assign(new Error('file_too_large'), { code: 'FILE_TOO_LARGE' });
      }
      hash.update(chunk);
      await fh.write(chunk);
    }
    await fh.close();
    fh = null;
    if (!size) throw new Error('file_required');
    const dir = path.join(FILES_DIR, safeName(entityType), safeName(entityId));
    fs.mkdirSync(dir, { recursive: true });
    const rel = path.join(safeName(entityType), safeName(entityId), `${id}-${safeName(fileName)}`),
      dest = path.join(FILES_DIR, rel);
    await fsp.rename(tmp, dest);
    const row = {
      id,
      fair_id: url.searchParams.get('fairId') || null,
      worker_id: url.searchParams.get('workerId') || null,
      supplier_id: url.searchParams.get('supplierId') || null,
      entity_type: entityType,
      entity_id: entityId,
      category: url.searchParams.get('category') || null,
      file_name: fileName,
      mime_type: String(
        url.searchParams.get('mimeType') || req.headers['content-type'] || 'application/octet-stream',
      ),
      size,
      sha256: hash.digest('hex'),
      relative_path: rel,
      archived: 0,
      created_at: now(),
    };
    try {
      atomicMutation(() => {
        db.prepare(
          `INSERT INTO attachments(id,fair_id,worker_id,supplier_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at) VALUES(@id,@fair_id,@worker_id,@supplier_id,@entity_type,@entity_id,@category,@file_name,@mime_type,@size,@sha256,@relative_path,@archived,@created_at)`,
        ).run(row);
        audit(u.id, 'attachment', id, 'create', null, row);
      }, 'attachment_create_raw');
    } catch (e) {
      try {
        fs.rmSync(dest, { force: true });
      } catch {}
      throw e;
    }
    return jsonRes(res, 201, { ok: true, item: attachmentRow(row), transport: 'stream' });
  } catch (e) {
    try {
      await fh?.close();
    } catch {}
    try {
      fs.rmSync(tmp, { force: true });
    } catch {}
    if (e?.code === 'FILE_TOO_LARGE' || e?.message === 'file_too_large')
      return bad(res, 413, 'file_too_large');
    if (e?.message === 'file_required') return bad(res, 400, 'file_required');
    throw e;
  }
}
export function updateHelperSource() {
  const custom = process.env.STAND_UPDATE_HELPER ? path.resolve(process.env.STAND_UPDATE_HELPER) : '';
  if (custom && fs.existsSync(custom)) return custom;
  const bundled = path.join(ROOT, 'desktop', 'bin', 'StandLogisticsDesktopUpdater.exe');
  if (fs.existsSync(bundled)) return bundled;
  const exe = path.join(ROOT, 'launcher', 'StandLogisticsUpdater.exe');
  if (fs.existsSync(exe)) return exe;
  throw new Error('update_helper_missing');
}
async function spawnUpdateHelper(mode, extra = {}) {
  const src = updateHelperSource(),
    ext = process.platform === 'win32' ? '.exe' : '',
    tmp = path.join(
      os.tmpdir(),
      `StandLogisticsUpdater-${Date.now()}-${randomBytes(4).toString('hex')}${ext}`,
    );
  const args = ['--mode', mode, '--root', ROOT];
  if (extra.package) args.push('--package', extra.package);
  if (extra.rollback) args.push('--rollback', extra.rollback);
  if (extra.noRestart) args.push('--no-restart');
  try {
    fs.copyFileSync(src, tmp);
    fs.chmodSync(tmp, 0o755);
    const recoveryHelper = path.join(
      process.env.STAND_UPDATE_DIR || path.join(ROOT, 'updates'),
      'recovery-helper' + ext,
    );
    fs.mkdirSync(path.dirname(recoveryHelper), { recursive: true });
    fs.copyFileSync(src, recoveryHelper);
    const helperEnv = { ...process.env };
    for (const key of Object.keys(helperEnv))
      if (key.toUpperCase() === 'ELECTRON_RUN_AS_NODE') delete helperEnv[key];
    const helperLog = fs.openSync(
      path.join(process.env.STAND_UPDATE_DIR || path.join(ROOT, 'updates'), 'helper-' + mode + '.log'),
      'a',
    );
    let c;
    try {
      c = spawn(tmp, args, {
        detached: true,
        stdio: ['ignore', helperLog, helperLog],
        windowsHide: true,
        env: helperEnv,
        cwd: os.tmpdir(),
      });
    } finally {
      fs.closeSync(helperLog);
    }
    await new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          c.kill();
        } catch {}
        reject(new Error('start_timeout'));
      }, 5000);
      timer.unref?.();
      c.once('spawn', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      });
      c.once('error', (e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(e);
      });
    });
    const marker = process.env.STAND_DESKTOP_UPDATE_MARKER;
    if (marker) {
      const row = JSON.parse(fs.readFileSync(marker, 'utf8'));
      fs.writeFileSync(marker, JSON.stringify({ ...row, helperPid: c.pid, helperPath: tmp }, null, 2));
    }
    c.unref();
    return { pid: c.pid, helper: tmp };
  } catch (e) {
    try {
      fs.rmSync(tmp, { force: true });
    } catch {}
    throw new Error(`update_helper_start_failed:${e.message}`);
  }
}
function clearDesktopUpdateMarker() {
  const file = process.env.STAND_DESKTOP_UPDATE_MARKER;
  if (DESKTOP_MODE && file)
    try {
      fs.rmSync(file, { force: true });
    } catch (e) {
      console.error('[update marker]', e.message);
    }
}

function writeUpdateSchemaMarker() {
  fs.writeFileSync(
    path.join(DATA_DIR, 'update-schema.json'),
    JSON.stringify({ schema: appMigrationStatus().current, version: APP_VERSION, at: now() }, null, 2),
  );
}
function writeDesktopUpdateMarker(mode, to = '') {
  const file = process.env.STAND_DESKTOP_UPDATE_MARKER;
  if (!DESKTOP_MODE || !file) return;
  fs.writeFileSync(
    file,
    JSON.stringify(
      { mode, to, from: APP_VERSION, at: now(), electronPid: Number(process.env.STAND_ELECTRON_PID || 0) },
      null,
      2,
    ),
  );
}
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function crc32File(file) {
  let c = 0xffffffff;
  for await (const chunk of fs.createReadStream(file))
    for (const b of chunk) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zipLocalHeader(name, dataSize, crc) {
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(0, 6);
  h.writeUInt16LE(0, 8);
  h.writeUInt16LE(0, 10);
  h.writeUInt16LE(0, 12);
  h.writeUInt32LE(crc, 14);
  h.writeUInt32LE(dataSize, 18);
  h.writeUInt32LE(dataSize, 22);
  h.writeUInt16LE(name.length, 26);
  h.writeUInt16LE(0, 28);
  return h;
}
function zipCentralHeader(name, dataSize, crc, offset) {
  const h = Buffer.alloc(46);
  h.writeUInt32LE(0x02014b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(20, 6);
  h.writeUInt16LE(0, 8);
  h.writeUInt16LE(0, 10);
  h.writeUInt16LE(0, 12);
  h.writeUInt16LE(0, 14);
  h.writeUInt32LE(crc, 16);
  h.writeUInt32LE(dataSize, 20);
  h.writeUInt32LE(dataSize, 24);
  h.writeUInt16LE(name.length, 28);
  h.writeUInt16LE(0, 30);
  h.writeUInt16LE(0, 32);
  h.writeUInt16LE(0, 34);
  h.writeUInt16LE(0, 36);
  h.writeUInt32LE(0, 38);
  h.writeUInt32LE(offset, 42);
  return h;
}
async function writeResponseChunk(res, chunk) {
  if (res.write(chunk)) return;
  await new Promise((resolve, reject) => {
    const done = () => {
        res.off('error', fail);
        resolve();
      },
      fail = (e) => {
        res.off('drain', done);
        reject(e);
      };
    res.once('drain', done);
    res.once('error', fail);
  });
}
async function streamZipFiles(res, entries, downloadName) {
  let offset = 0;
  const central = [];
  for (const e of entries) {
    e.nameBuf = Buffer.from(e.name, 'utf8');
    e.offset = offset;
    offset += 30 + e.nameBuf.length + e.size;
    central.push(zipCentralHeader(e.nameBuf, e.size, e.crc, e.offset), e.nameBuf);
  }
  const centralBuf = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  const totalLength = offset + centralBuf.length + end.length;
  res.writeHead(200, {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${downloadName}"`,
    'Cache-Control': 'no-store',
    'Content-Length': totalLength,
  });
  for (const e of entries) {
    await writeResponseChunk(res, zipLocalHeader(e.nameBuf, e.size, e.crc));
    await writeResponseChunk(res, e.nameBuf);
    for await (const chunk of fs.createReadStream(e.full)) await writeResponseChunk(res, chunk);
  }
  await writeResponseChunk(res, centralBuf);
  res.end(end);
}

function pruneDownloadTickets() {
  const t = Date.now();
  for (const [key, x] of downloadTickets) if (Number(x.expiresAt || 0) <= t) downloadTickets.delete(key);
}
function attachmentById(id) {
  return db.prepare('SELECT * FROM attachments WHERE id=? AND archived=0').get(String(id || ''));
}
function sendSingleAttachment(res, a, { inline = false } = {}) {
  if (!a) return bad(res, 404, 'not_found');
  const full = path.resolve(FILES_DIR, a.relative_path);
  if (!(full === FILES_DIR || full.startsWith(FILES_DIR + path.sep)) || !fs.existsSync(full))
    return bad(res, 404, 'file_missing');
  res.writeHead(200, {
    ...SAFE_HEADERS,
    'Content-Type': a.mime_type || 'application/octet-stream',
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${safeName(a.file_name)}"`,
    'Cache-Control': 'no-store',
    'Content-Length': fs.statSync(full).size,
  });
  return fs.createReadStream(full).pipe(res);
}
function attachmentBundleRows(b = {}) {
  const ids = Array.isArray(b.ids) ? b.ids.map(String) : [];
  if (ids.length) {
    const placeholders = ids.map(() => '?').join(',');
    return db
      .prepare(`SELECT * FROM attachments WHERE archived=0 AND id IN (${placeholders}) ORDER BY created_at`)
      .all(...ids);
  }
  if (b.fairId)
    return db
      .prepare(
        `SELECT * FROM attachments WHERE archived=0 AND (fair_id=? OR (entity_type='fair' AND entity_id=?)) ORDER BY created_at`,
      )
      .all(String(b.fairId), String(b.fairId));
  return db.prepare('SELECT * FROM attachments WHERE archived=0 ORDER BY created_at').all();
}
async function sendAttachmentBundle(res, b = {}, userId = null) {
  const rows = attachmentBundleRows(b);
  if (!rows.length) return bad(res, 404, 'no_files');
  if (rows.length > 500) return bad(res, 400, 'too_many_files');
  const files = [];
  let total = 0;
  for (const a of rows) {
    const full = path.join(FILES_DIR, a.relative_path);
    if (!fs.existsSync(full)) continue;
    const size = fs.statSync(full).size;
    total += size;
    if (total > 300 * 1024 * 1024) return bad(res, 413, 'bundle_too_large');
    const folder = [safeName(a.category || a.entity_type || 'Outros'), safeName(a.entity_type || 'entity')]
      .filter(Boolean)
      .join('/');
    files.push({ name: `${folder}/${safeName(a.file_name)}`, full, size, crc: await crc32File(full) });
  }
  if (!files.length) return bad(res, 404, 'file_missing');
  const name =
    safeName(b.name || `stand-logistics-ficheiros-${new Date().toISOString().slice(0, 10)}`) + '.zip';
  audit(userId, 'attachment_bundle', name, 'download', null, { count: files.length, total });
  return streamZipFiles(res, files, name);
}

async function api(req, res, url) {
  const p = url.pathname,
    method = req.method || 'GET';
  if (p === '/api/health' && method === 'GET') {
    const cfg = getRecord('app_config', 'main');
    return jsonRes(res, 200, {
      ok: true,
      pid: process.pid,
      version: APP_VERSION_TAG,
      desktop: DESKTOP_MODE,
      authMode: DESKTOP_MODE ? 'desktop-local' : 'login',
      database: 'sqlite',
      storage: 'local-files',
      time: now(),
      network: localUrls(),
      bootstrapRequired: DESKTOP_MODE
        ? !cfg?.companyName
        : Number(db.prepare('SELECT count(*) n FROM users WHERE active=1').get().n || 0) === 0,
    });
  }
  if (p === '/api/auth/desktop' && method === 'POST') {
    if (!DESKTOP_MODE) return bad(res, 404, 'not_found');
    if (!loopback(req)) return bad(res, 403, 'local_only');
    const row = desktopLocalUser();
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.id);
    const session = issueSession(row, { days: 3650 });
    return jsonRes(res, 200, {
      ok: true,
      token: session.token,
      expiresAt: session.expires,
      user: { ...publicUser(row), localMode: true },
      authMode: 'desktop-local',
    });
  }
  if (p === '/api/search' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    const q = String(url.searchParams.get('q') || '').trim(),
      limit = Number(url.searchParams.get('limit') || 60);
    if (q.length < 2) return jsonRes(res, 200, { ok: true, items: [] });
    const types = String(url.searchParams.get('types') || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    try {
      return jsonRes(res, 200, { ok: true, items: searchRecords(q, { types, limit }) });
    } catch (e) {
      return bad(res, 500, 'search_failed', { message: e.message });
    }
  }
  if (p === '/api/bootstrap/status' && method === 'GET') {
    const users = Number(db.prepare('SELECT count(*) n FROM users WHERE active=1').get().n || 0),
      cfg = getRecord('app_config', 'main');
    return jsonRes(res, 200, {
      ok: true,
      requiresSetup: DESKTOP_MODE ? !cfg?.companyName : users === 0,
      hasCompany: !!cfg?.companyName,
      version: APP_VERSION_TAG,
      authMode: DESKTOP_MODE ? 'desktop-local' : 'login',
    });
  }
  if (p === '/api/bootstrap/complete' && method === 'POST') {
    if (!loopback(req)) return bad(res, 403, 'local_only');
    if (Number(db.prepare('SELECT count(*) n FROM users').get().n || 0) !== 0)
      return bad(res, 409, 'bootstrap_already_completed');
    const b = await readJson(req),
      displayName = String(b.displayName || '').trim(),
      email = String(b.email || '')
        .trim()
        .toLowerCase(),
      password = String(b.password || ''),
      companyName = String(b.companyName || '').trim();
    if (!displayName || !email || !companyName) return bad(res, 400, 'bootstrap_fields_required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad(res, 400, 'email_invalid');
    if (password.length < 10) return bad(res, 400, 'password_too_short');
    const id = newId('usr'),
      t = now(),
      country = String(b.country || 'Portugal'),
      currency = ['EUR', 'GBP', 'USD'].includes(String(b.currency)) ? String(b.currency) : 'EUR',
      startYear = Math.min(2100, Math.max(2020, Number(b.startYear) || new Date().getFullYear()));
    db.exec('BEGIN IMMEDIATE');
    try {
      if (Number(db.prepare('SELECT count(*) n FROM users').get().n || 0) !== 0)
        throw new Error('bootstrap_already_completed');
      db.prepare(
        'INSERT INTO users(id,email,display_name,role,password_hash,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
      ).run(id, email, displayName, 'admin', hashPassword(password), 1, t, t);
      upsertRecord(
        'app_config',
        {
          id: 'main',
          companyName,
          defaultInternalCompany: String(b.defaultInternalCompany || companyName).trim() || companyName,
          country,
          currency,
          startYear,
          notes: String(b.notes || '').trim(),
          onboardingCompleted: false,
          bootstrapCompletedAt: t,
        },
        id,
        'bootstrap',
      );
      audit(id, 'system', 'bootstrap', 'first_run_setup', null, {
        displayName,
        email,
        companyName,
        country,
        currency,
        startYear,
      });
      db.exec('COMMIT');
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      return bad(
        res,
        e.message === 'bootstrap_already_completed' ? 409 : 500,
        e.message === 'bootstrap_already_completed' ? e.message : 'bootstrap_failed',
      );
    }
    const token = newToken(),
      sid = newId('ses'),
      expires = new Date(Date.now() + 14 * 864e5).toISOString();
    db.prepare(
      'INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at,last_seen_at) VALUES(?,?,?,?,?,?)',
    ).run(sid, id, tokenHash(token), expires, t, t);
    return jsonRes(res, 201, {
      ok: true,
      token,
      user: { id, email, displayName, role: 'admin' },
      next: 'setup',
    });
  }
  if (p === '/api/auth/login' && method === 'POST') {
    const b = await readJson(req),
      email = String(b.email || ''),
      gate = loginGate(req, email);
    if (!gate.ok) {
      res.setHeader('Retry-After', String(gate.retryAfter));
      return bad(res, 429, 'too_many_login_attempts');
    }
    const row = db.prepare('SELECT * FROM users WHERE lower(email)=lower(?) AND active=1').get(email);
    if (!row || !verifyPassword(String(b.password || ''), row.password_hash)) {
      loginFailed(gate.key);
      return bad(res, 401, 'invalid_credentials');
    }
    loginSucceeded(gate.key);
    const token = newToken(),
      id = newId('ses'),
      t = now(),
      expires = new Date(Date.now() + 14 * 864e5).toISOString();
    db.prepare(
      'INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at,last_seen_at) VALUES(?,?,?,?,?,?)',
    ).run(id, row.id, tokenHash(token), expires, t, t);
    return jsonRes(res, 200, {
      ok: true,
      token,
      user: { id: row.id, email: row.email, displayName: row.display_name, role: row.role },
    });
  }
  if (p === '/api/auth/me' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, user: u });
  }
  if (p === '/api/auth/logout' && method === 'POST') {
    const tok = bearer(req),
      u = auth(req, res);
    if (!u) return;
    db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(tok));
    return jsonRes(res, 200, { ok: true });
  }
  if (p === '/api/auth/password' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    const b = await readJson(req),
      row = db.prepare('SELECT password_hash FROM users WHERE id=?').get(u.id);
    if (!verifyPassword(String(b.current || ''), row.password_hash))
      return bad(res, 400, 'current_password_invalid');
    if (String(b.next || '').length < 10) return bad(res, 400, 'password_too_short');
    atomicMutation(() => {
      db.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').run(
        hashPassword(String(b.next)),
        now(),
        u.id,
      );
      audit(u.id, 'user', u.id, 'change_password', null, { changed: true });
    }, 'change_password');
    return jsonRes(res, 200, { ok: true });
  }
  if (p === '/api/users' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const items = db
      .prepare(
        'SELECT id,email,display_name,role,active,created_at,updated_at FROM users ORDER BY active DESC,display_name',
      )
      .all()
      .map(publicUser);
    return jsonRes(res, 200, { ok: true, items });
  }
  if (p === '/api/users' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const b = await readJson(req),
      email = String(b.email || '').trim(),
      display = String(b.displayName || b.display_name || '').trim(),
      role = ['admin', 'editor', 'viewer'].includes(String(b.role)) ? String(b.role) : 'viewer',
      password = String(b.password || '');
    if (!email || !display) return bad(res, 400, 'email_and_name_required');
    if (password.length < 10) return bad(res, 400, 'password_too_short');
    if (db.prepare('SELECT 1 FROM users WHERE lower(email)=lower(?)').get(email))
      return bad(res, 409, 'email_exists');
    const id = newId('usr'),
      ts = now();
    let item;
    atomicMutation(() => {
      db.prepare(
        'INSERT INTO users(id,email,display_name,role,password_hash,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
      ).run(id, email, display, role, hashPassword(password), 1, ts, ts);
      item = publicUser(
        db
          .prepare('SELECT id,email,display_name,role,active,created_at,updated_at FROM users WHERE id=?')
          .get(id),
      );
      audit(u.id, 'user', id, 'create_user', null, item);
    }, 'create_user');
    return jsonRes(res, 201, { ok: true, item });
  }
  let um = p.match(/^\/api\/users\/([^/]+)$/);
  if (um && method === 'PATCH') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const id = decodeURIComponent(um[1]),
      old = db.prepare('SELECT * FROM users WHERE id=?').get(id);
    if (!old) return bad(res, 404, 'not_found');
    const b = await readJson(req),
      email = String(b.email ?? old.email).trim(),
      display = String(b.displayName ?? b.display_name ?? old.display_name).trim(),
      role = ['admin', 'editor', 'viewer'].includes(String(b.role ?? old.role))
        ? String(b.role ?? old.role)
        : old.role,
      active = b.active === undefined ? old.active : b.active ? 1 : 0;
    if (id === u.id && !active) return bad(res, 400, 'cannot_disable_current_user');
    if (b.password && String(b.password).length < 10) return bad(res, 400, 'password_too_short');
    let item;
    atomicMutation(() => {
      db.prepare('UPDATE users SET email=?,display_name=?,role=?,active=?,updated_at=? WHERE id=?').run(
        email,
        display,
        role,
        active,
        now(),
        id,
      );
      if (b.password)
        db.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').run(
          hashPassword(String(b.password)),
          now(),
          id,
        );
      item = publicUser(
        db
          .prepare('SELECT id,email,display_name,role,active,created_at,updated_at FROM users WHERE id=?')
          .get(id),
      );
      audit(u.id, 'user', id, 'update_user', publicUser(old), item);
    }, 'update_user');
    return jsonRes(res, 200, { ok: true, item });
  }
  if (p === '/api/dashboard' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, ...dashboard() });
  }
  if (p === '/api/network' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, ...networkInfo() });
  }
  if (p === '/api/system/status' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, ...systemStatus() });
  }
  if (p === '/api/system/open-data' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    if (process.platform === 'win32') {
      try {
        const c = spawn('explorer.exe', [DATA_DIR], { detached: true, stdio: 'ignore' });
        c.unref();
        return jsonRes(res, 200, { ok: true });
      } catch (e) {
        return bad(res, 500, 'open_data_failed', { message: e.message });
      }
    }
    return jsonRes(res, 200, { ok: true, path: DATA_DIR });
  }
  if (p === '/api/system/open-root' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    if (process.platform === 'win32') {
      try {
        const c = spawn('explorer.exe', [PROGRAM_ROOT], { detached: true, stdio: 'ignore' });
        c.unref();
        return jsonRes(res, 200, { ok: true });
      } catch (e) {
        return bad(res, 500, 'open_root_failed', { message: e.message });
      }
    }
    return jsonRes(res, 200, { ok: true, path: PROGRAM_ROOT });
  }
  if (p === '/api/update/status' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, currentUpdateStatus());
  }
  if (p === '/api/update/stage' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    try {
      const r = stageUpdatePackage(await readJson(req));
      audit(u.id, 'system', 'update', 'stage_update', null, {
        version: r.summary?.version,
        file: r.originalName,
      });
      return jsonRes(res, 200, { ok: true, ...r });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/update/clear' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    return jsonRes(res, 200, clearStagedUpdate());
  }
  if (p === '/api/update/recover' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    if (!currentUpdateStatus().recoveryNeeded) return bad(res, 409, 'update_recovery_not_needed');
    try {
      writeDesktopUpdateMarker('recover', APP_VERSION);
      await spawnUpdateHelper('recover');
      jsonRes(res, 202, { ok: true, recovering: true });
      setTimeout(() => gracefulShutdown('update-recovery'), 500).unref();
      return;
    } catch (e) {
      clearDesktopUpdateMarker();
      return bad(res, 500, e.message);
    }
  }
  if (p === '/api/update/install' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    if (currentUpdateStatus().busy) return bad(res, 409, 'update_in_progress');
    try {
      const staged = stagedPackagePath();
      await backupNow(`pre-update-${staged.meta.summary?.version || 'next'}`);
      writeUpdateSchemaMarker();
      writeDesktopUpdateMarker('apply', staged.meta.summary?.version || '');
      const helper = await spawnUpdateHelper('apply', { package: staged.path });
      audit(u.id, 'system', 'update', 'install_update', null, {
        from: APP_VERSION,
        to: staged.meta.summary?.version,
        helperPid: helper.pid,
      });
      jsonRes(res, 202, { ok: true, installing: true, from: APP_VERSION, to: staged.meta.summary?.version });
      setTimeout(() => gracefulShutdown('update'), 500).unref();
      return;
    } catch (e) {
      clearDesktopUpdateMarker();
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/update/rollback' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    if (currentUpdateStatus().busy) return bad(res, 409, 'update_in_progress');
    try {
      const b = await readJson(req),
        entry = rollbackEntry(String(b.id || ''));
      await backupNow(`pre-rollback-${entry.to || APP_VERSION}`);
      writeUpdateSchemaMarker();
      writeDesktopUpdateMarker('rollback', entry.from || '');
      const helper = await spawnUpdateHelper('rollback', { rollback: entry.rollbackPath });
      audit(u.id, 'system', 'update', 'rollback_update', null, {
        from: APP_VERSION,
        to: entry.from,
        helperPid: helper.pid,
      });
      jsonRes(res, 202, { ok: true, rollingBack: true, from: APP_VERSION, to: entry.from });
      setTimeout(() => gracefulShutdown('rollback'), 500).unref();
      return;
    } catch (e) {
      clearDesktopUpdateMarker();
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/system/shutdown' && method === 'POST') {
    if (!loopback(req)) return bad(res, 403, 'local_only');
    const b = await readJson(req);
    if (String(b.controlToken || '') !== CONTROL_TOKEN) return bad(res, 403, 'invalid_control_token');
    jsonRes(res, 200, { ok: true, shuttingDown: true });
    setTimeout(() => gracefulShutdown('control'), 80).unref();
    return;
  }
  if (p === '/api/backup' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    return jsonRes(res, 200, await backupNow('manual'));
  }
  if (p === '/api/backups' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, items: listBackups() });
  }
  if (p === '/api/backup/verify' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const b = await readJson(req);
    try {
      return jsonRes(res, 200, verifyBackup(String(b.name || ''), { hashFiles: b.hashFiles !== false }));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/backup/verify-latest' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    try {
      return jsonRes(res, 200, verifyLatestBackup({ hashFiles: true }));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/backup/restore' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const b = await readJson(req);
    try {
      await backupNow('pre-restore', {
        retainName: path.basename(String(b.name || '')),
        allowIncomplete: true,
      });
      return jsonRes(res, 200, await restoreBackup(String(b.name || ''), u.id));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/diagnostics' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, ...diagnostics() });
  }
  if (p === '/api/data-health' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, { ok: true, ...dataHealthReport() });
    } catch (e) {
      return bad(res, 500, 'data_health_failed', { message: e.message });
    }
  }
  if (p === '/api/data/inbox' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      const files = db
          .prepare(`SELECT * FROM attachments WHERE archived=0 ORDER BY created_at DESC`)
          .all()
          .map(attachmentRow),
        migrations = db
          .prepare('SELECT * FROM migration_runs ORDER BY created_at DESC LIMIT 30')
          .all()
          .map((x) => ({ ...x, counts: parse(x.counts, {}), errors: parse(x.errors, []) }));
      return jsonRes(res, 200, { ok: true, health: dataHealthReport(), files, migrations });
    } catch (e) {
      return bad(res, 500, 'data_inbox_failed', { message: e.message });
    }
  }
  if (p === '/api/analytics' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, {
        ok: true,
        ...analyticsReport({ year: url.searchParams.get('year') || '' }),
      });
    } catch (e) {
      return bad(res, 500, 'analytics_failed', { message: e.message });
    }
  }
  if (p === '/api/audit' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    const limit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit') || 200))),
      entityType = String(url.searchParams.get('entityType') || ''),
      action = String(url.searchParams.get('action') || ''),
      userId = String(url.searchParams.get('userId') || ''),
      q = String(url.searchParams.get('q') || '')
        .trim()
        .toLowerCase();
    let sql = `SELECT a.*,u.display_name user_name,u.email user_email FROM audit_log a LEFT JOIN users u ON u.id=a.user_id WHERE 1=1`,
      args = [];
    if (entityType) {
      sql += ' AND a.entity_type=?';
      args.push(entityType);
    }
    if (action) {
      sql += ' AND a.action=?';
      args.push(action);
    }
    if (userId) {
      sql += ' AND a.user_id=?';
      args.push(userId);
    }
    if (q) {
      sql += ` AND (lower(a.entity_type) LIKE ? OR lower(a.entity_id) LIKE ? OR lower(a.action) LIKE ? OR lower(coalesce(u.display_name,'')) LIKE ? OR lower(coalesce(u.email,'')) LIKE ?)`;
      const like = `%${q}%`;
      args.push(like, like, like, like, like);
    }
    sql += ' ORDER BY a.id DESC LIMIT ?';
    args.push(limit);
    const rows = db
      .prepare(sql)
      .all(...args)
      .map((x) => ({ ...x, before_state: parse(x.before_state), after_state: parse(x.after_state) }));
    return jsonRes(res, 200, { ok: true, items: rows, limit });
  }

  if (p === '/api/automations/digest-retry' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const rules = automationRules();
    if (rules.lastDigestStatus === 'sending') return bad(res, 409, 'digest_in_progress');
    saveAutomationRules(
      { lastDigestStatus: 'retry_requested', nextDigestRetryAt: '', lastDigestError: '' },
      u.id,
    );
    return jsonRes(res, 200, await maybeSendAutomationDigest());
  }
  if (p === '/api/automations/weekly-preview' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, ...weeklyContent() });
  }
  if (p === '/api/automations/weekly-send' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    return jsonRes(res, 200, await maybeSendWeeklySummary({ force: true }));
  }
  if (p === '/api/automations/status' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, {
      ok: true,
      summary: automationSummary(),
      rules: automationRules(),
      smtp: smtpStatus(),
    });
  }
  if (p === '/api/automations/events' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, {
      ok: true,
      items: automationEvents({ status: url.searchParams.get('status') || 'all' }),
    });
  }
  if (p === '/api/automations/evaluate' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    try {
      return jsonRes(res, 200, syncAutomationEvents(u.id));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/automations/rules' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, item: automationRules() });
  }
  if (p === '/api/automations/rules' && method === 'PUT') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    try {
      return jsonRes(res, 200, { ok: true, item: saveAutomationRules(await readJson(req), u.id) });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  let am = p.match(/^\/api\/automations\/events\/([^/]+)\/action$/);
  if (am && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    const b = await readJson(req);
    try {
      return jsonRes(res, 200, {
        ok: true,
        item: actOnAutomationEvent(decodeURIComponent(am[1]), String(b.action || ''), u.id, {
          until: b.until || '',
        }),
      });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/email/status' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, { ok: true, ...smtpStatus() });
  }
  if (p === '/api/email/config' && method === 'PUT') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    try {
      const item = saveSmtpConfig(await readJson(req));
      audit(u.id, 'system', 'smtp', 'configure_smtp', null, {
        host: item.host,
        port: item.port,
        user: item.user,
        from: item.from,
        secure: item.secure,
      });
      return jsonRes(res, 200, { ok: true, ...item });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/email/send' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    const b = await readJson(req);
    try {
      const r = await sendMail({ to: b.to, cc: b.cc, subject: b.subject, text: b.text, replyTo: b.replyTo });
      audit(u.id, 'email', String(b.to || ''), 'send_email', null, {
        to: b.to,
        subject: b.subject,
        sentAt: r.sentAt,
      });
      return jsonRes(res, 200, r);
    } catch (e) {
      audit(u.id, 'email', String(b.to || ''), 'send_email_failed', null, {
        to: b.to,
        subject: b.subject,
        error: e.message,
        deliveryUncertain: !!e.deliveryUncertain,
      });
      return bad(res, 400, e.deliveryUncertain ? 'smtp_delivery_uncertain' : e.message);
    }
  }
  if (p === '/api/migration/preview' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, previewMigration(await readJson(req)));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/migration/audit' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, auditMigration(await readJson(req)));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/migration/import' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    try {
      await backupNow('pre-migration');
      const body = await readJson(req),
        result = importMigration(body, u.id),
        auditResult = auditMigration(body);
      await backupNow(auditResult.ok ? 'post-migration-verified' : 'post-migration-attention');
      return jsonRes(res, 200, { ...result, audit: auditResult });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/migration/runs' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return jsonRes(res, 200, {
      ok: true,
      items: db
        .prepare('SELECT * FROM migration_runs ORDER BY created_at DESC LIMIT 30')
        .all()
        .map((x) => ({ ...x, counts: parse(x.counts, {}), errors: parse(x.errors, []) })),
    });
  }

  if (p === '/api/ui/workspace/workers' && method === 'GET') return okRoute(req, res, workersWorkspace);
  let workerWorkspaceMatch = p.match(/^\/api\/ui\/workspace\/workers\/([^/]+)$/);
  if (workerWorkspaceMatch && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      const workerId = decodeURIComponent(workerWorkspaceMatch[1]),
        out = workerProfileWorkspace(workerId);
      out.files = db
        .prepare(
          `SELECT * FROM attachments WHERE archived=0 AND entity_type='worker' AND entity_id=? ORDER BY created_at DESC`,
        )
        .all(String(workerId))
        .map(attachmentRow);
      return jsonRes(res, 200, { ok: true, ...out });
    } catch (e) {
      return bad(res, e.message === 'worker_not_found' ? 404 : 400, e.message);
    }
  }
  if (p === '/api/ui/workspace/suppliers' && method === 'GET') return okRoute(req, res, suppliersWorkspace);
  let supplierWorkspaceMatch = p.match(/^\/api\/ui\/workspace\/suppliers\/([^/]+)$/);
  if (supplierWorkspaceMatch && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      const supplierId = decodeURIComponent(supplierWorkspaceMatch[1]),
        out = supplierProfileWorkspace(supplierId);
      out.files = db
        .prepare(
          `SELECT * FROM attachments WHERE archived=0 AND entity_type='supplier' AND entity_id=? ORDER BY created_at DESC`,
        )
        .all(String(supplierId))
        .map(attachmentRow);
      return jsonRes(res, 200, { ok: true, ...out });
    } catch (e) {
      return bad(res, e.message === 'supplier_not_found' ? 404 : 400, e.message);
    }
  }
  if (p === '/api/ui/workspace/capacity' && method === 'GET') return okRoute(req, res, capacityWorkspace);
  if (p === '/api/ui/workspace/finance' && method === 'GET') return okRoute(req, res, financeWorkspace);
  if (p === '/api/ui/workspace/travel' && method === 'GET') return okRoute(req, res, travelWorkspace);
  if (p === '/api/ui/workspace/communications' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, { ok: true, ...communicationsWorkspace(), smtp: smtpStatus() });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/ui/workspace/setup' && method === 'GET') return okRoute(req, res, setupWorkspace);
  if (p === '/api/ui/workspace/documents' && method === 'GET') return okRoute(req, res, documentsWorkspace);
  if (p === '/api/ui/workspace/templates' && method === 'GET') return okRoute(req, res, templatesWorkspace);
  if (p === '/api/ui/workspace/settings' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      const users =
        String(u.role || '') === 'admin'
          ? db
              .prepare(
                'SELECT id,email,display_name,role,active,created_at,updated_at FROM users ORDER BY display_name',
              )
              .all()
              .map(publicUser)
          : [];
      return jsonRes(res, 200, {
        ok: true,
        network: networkInfo(),
        diagnostics: diagnostics(),
        backups: { items: listBackups() },
        smtp: smtpStatus(),
        system: systemStatus(),
        users,
      });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/operations/snapshot' && method === 'GET') return okRoute(req, res, operationalSnapshot);
  if (p === '/api/operations/today' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, {
        ok: true,
        ...todayWithStatus(
          operationalTodayWorkspace({
            limit: Number(url.searchParams.get('limit') || 50),
            days: Number(url.searchParams.get('days') || 7),
          }),
        ),
      });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/operations/command-center' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, {
        ok: true,
        ...withFairStatus(operationalCommandCenter({ limit: Number(url.searchParams.get('limit') || 60) })),
      });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/operations/action' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    try {
      return jsonRes(res, 200, { ok: true, item: performOperationalAction(await readJson(req), u.id) });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/projects/bulk-delete-safe' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    try {
      const body = await readJson(req);
      return jsonRes(res, 200, { ok: true, ...safeDeleteProjects(body.ids || [], u.id) });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/procurement/workspace' && method === 'GET')
    return okRoute(req, res, () => procurementWorkspace({ fairId: url.searchParams.get('fairId') || '' }));
  if (p === '/api/money/overview' && method === 'GET') return okRoute(req, res, moneyOverview);
  if (p === '/api/areas/overview' && method === 'GET') return okRoute(req, res, areaOverview);
  if (p === '/api/procurement/overview' && method === 'GET')
    return okRoute(req, res, () =>
      procurementLifecycleReport({ fairId: url.searchParams.get('fairId') || '' }),
    );
  if (p === '/api/editions/compare' && method === 'GET')
    return okRoute(req, res, () => editionComparison(url.searchParams.get('fairId') || ''));

  if (p === '/api/bulk/preview' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, previewBulkImport(await readJson(req)));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/bulk/import' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    try {
      const body = await readJson(req),
        result = importBulk(body, u.id);
      audit(u.id, 'bulk_import', body.entity || 'unknown', 'bulk_import', null, result);
      return jsonRes(res, 200, result);
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }

  let fairWorkspaceMatch = p.match(/^\/api\/fairs\/([^/]+)\/workspace$/);
  if (fairWorkspaceMatch && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    const fairId = decodeURIComponent(fairWorkspaceMatch[1]),
      out = fairWorkspace(fairId, { baseOps: url.searchParams.get('base') === 'ops' });
    if (!out) return bad(res, 404, 'not_found');
    return jsonRes(res, 200, { ok: true, ...out });
  }

  if (p === '/api/attachments/raw' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    return receiveRawAttachment(req, res, url, u);
  }
  if (p === '/api/attachments' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    const entityType = url.searchParams.get('entityType'),
      entityId = url.searchParams.get('entityId');
    let sql = 'SELECT * FROM attachments WHERE archived=0',
      args = [];
    if (entityType) {
      sql += ' AND entity_type=?';
      args.push(entityType);
    }
    if (entityId) {
      sql += ' AND entity_id=?';
      args.push(entityId);
    }
    sql += ' ORDER BY created_at DESC';
    return jsonRes(res, 200, {
      ok: true,
      items: db
        .prepare(sql)
        .all(...args)
        .map(attachmentRow),
    });
  }
  if (p === '/api/attachments' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    const b = await readJson(req),
      data = Buffer.from(String(b.dataBase64 || ''), 'base64');
    if (!data.length) return bad(res, 400, 'file_required');
    if (data.length > 25 * 1024 * 1024) return bad(res, 413, 'file_too_large');
    const id = newId('att'),
      dir = path.join(FILES_DIR, safeName(b.entityType), safeName(b.entityId));
    fs.mkdirSync(dir, { recursive: true });
    const rel = path.join(safeName(b.entityType), safeName(b.entityId), `${id}-${safeName(b.fileName)}`),
      dest = path.join(FILES_DIR, rel);
    fs.writeFileSync(dest, data);
    const row = {
      id,
      fair_id: b.fairId || null,
      worker_id: b.workerId || null,
      supplier_id: b.supplierId || null,
      entity_type: b.entityType,
      entity_id: b.entityId,
      category: b.category || null,
      file_name: b.fileName,
      mime_type: b.mimeType || 'application/octet-stream',
      size: data.length,
      sha256: sha256(data),
      relative_path: rel,
      archived: 0,
      created_at: now(),
    };
    try {
      atomicMutation(() => {
        db.prepare(
          `INSERT INTO attachments(id,fair_id,worker_id,supplier_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at) VALUES(@id,@fair_id,@worker_id,@supplier_id,@entity_type,@entity_id,@category,@file_name,@mime_type,@size,@sha256,@relative_path,@archived,@created_at)`,
        ).run(row);
        audit(u.id, 'attachment', id, 'create', null, row);
      }, 'attachment_create');
    } catch (e) {
      try {
        fs.rmSync(dest, { force: true });
      } catch {}
      throw e;
    }
    return jsonRes(res, 201, { ok: true, item: attachmentRow(row) });
  }
  if (p === '/api/attachments/bundle' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    return sendAttachmentBundle(res, await readJson(req), u.id);
  }
  if (p === '/api/attachments/bundle-ticket' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    const b = await readJson(req),
      ticket = randomBytes(24).toString('hex');
    pruneDownloadTickets();
    downloadTickets.set(ticket, { kind: 'bundle', payload: b, userId: u.id, expiresAt: Date.now() + 60000 });
    return jsonRes(res, 200, { ok: true, ticket, expiresIn: 60 });
  }
  if (p === '/api/attachments/bundle-download' && method === 'GET') {
    pruneDownloadTickets();
    const ticket = String(url.searchParams.get('ticket') || ''),
      entry = downloadTickets.get(ticket);
    if (!entry || entry.kind !== 'bundle') return bad(res, 404, 'download_ticket_invalid');
    downloadTickets.delete(ticket);
    return sendAttachmentBundle(res, entry.payload, entry.userId);
  }
  let m = p.match(/^\/api\/attachments\/([^/]+)\/download-ticket$/);
  if (m && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    const attachmentId = decodeURIComponent(m[1]),
      a = attachmentById(attachmentId);
    if (!a) return bad(res, 404, 'not_found');
    const ticket = randomBytes(24).toString('hex');
    pruneDownloadTickets();
    downloadTickets.set(ticket, {
      kind: 'attachment',
      attachmentId,
      userId: u.id,
      expiresAt: Date.now() + 60000,
    });
    return jsonRes(res, 200, {
      ok: true,
      ticket,
      expiresIn: 60,
      fileName: a.file_name,
      size: Number(a.size || 0),
    });
  }
  if (p === '/api/attachments/download' && method === 'GET') {
    pruneDownloadTickets();
    const ticket = String(url.searchParams.get('ticket') || ''),
      entry = downloadTickets.get(ticket);
    if (!entry || entry.kind !== 'attachment') return bad(res, 404, 'download_ticket_invalid');
    downloadTickets.delete(ticket);
    const a = attachmentById(entry.attachmentId);
    if (!a) return bad(res, 404, 'not_found');
    audit(entry.userId, 'attachment', a.id, 'download', null, {
      fileName: a.file_name,
      size: Number(a.size || 0),
    });
    return sendSingleAttachment(res, a, { inline: url.searchParams.get('inline') === '1' });
  }
  m = p.match(/^\/api\/attachments\/([^/]+)\/download$/);
  if (m && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    return sendSingleAttachment(res, attachmentById(decodeURIComponent(m[1])));
  }
  m = p.match(/^\/api\/attachments\/([^/]+)$/);
  if (m && method === 'DELETE') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    const id = decodeURIComponent(m[1]),
      a = db.prepare('SELECT * FROM attachments WHERE id=?').get(id);
    if (!a) return bad(res, 404, 'not_found');
    atomicMutation(() => {
      db.prepare('UPDATE attachments SET archived=1 WHERE id=?').run(id);
      audit(u.id, 'attachment', id, 'archive', a, { ...a, archived: 1 });
    }, 'attachment_archive');
    return jsonRes(res, 200, { ok: true });
  }

  m = p.match(/^\/api\/records\/([^/]+)(?:\/([^/]+))?$/);
  if (m) {
    const u = auth(req, res);
    if (!u) return;
    const type = decodeURIComponent(m[1]),
      id = m[2] ? decodeURIComponent(m[2]) : '';
    if (method === 'GET' && !id) {
      const filters = {
        fairId: url.searchParams.get('fairId') || '',
        projectId: url.searchParams.get('projectId') || '',
        workerId: url.searchParams.get('workerId') || '',
        supplierId: url.searchParams.get('supplierId') || '',
        archived: url.searchParams.get('archived') || '',
      };
      return jsonRes(res, 200, { ok: true, items: listRecords(type, filters) });
    }
    if (method === 'GET' && id) {
      const x = getRecord(type, id);
      return x ? jsonRes(res, 200, { ok: true, item: x }) : bad(res, 404, 'not_found');
    }
    if (method === 'POST' && !id) {
      if (!requireWrite(u, res)) return;
      const b = await readJson(req);
      return jsonRes(res, 201, { ok: true, item: upsertRecord(type, b, u.id, 'create') });
    }
    if ((method === 'PATCH' || method === 'PUT') && id) {
      if (!requireWrite(u, res)) return;
      const before = getRecord(type, id);
      if (!before) return bad(res, 404, 'not_found');
      const b = await readJson(req),
        item = upsertRecord(type, { ...before, ...b, id }, u.id, 'update');
      return jsonRes(res, 200, { ok: true, item });
    }
    if (method === 'DELETE' && id) {
      if (!requireWrite(u, res)) return;
      return deleteRecord(type, id, u.id) ? jsonRes(res, 200, { ok: true }) : bad(res, 404, 'not_found');
    }
  }
  return bad(res, 404, 'api_not_found');
}
function mime(file) {
  const e = path.extname(file).toLowerCase();
  return (
    {
      '.html': 'text/html; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.ico': 'image/x-icon',
    }[e] || 'application/octet-stream'
  );
}
async function staticFile(req, res, url) {
  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    return send(res, 400, 'Bad request', { 'Content-Type': 'text/plain' });
  }
  if (rel === '/' || !rel) rel = '/index.html';
  const full = path.resolve(PUBLIC_DIR, '.' + rel),
    inside = full === PUBLIC_DIR || full.startsWith(PUBLIC_DIR + path.sep);
  if (!inside || !fs.existsSync(full)) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
  const st = fs.statSync(full);
  if (st.isDirectory()) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
  let cached = staticCache.get(full);
  if (!cached || cached.mtimeMs !== st.mtimeMs || cached.size !== st.size) {
    const data = await fsp.readFile(full);
    if (st.size <= 524288) staticCache.set(full, { mtimeMs: st.mtimeMs, size: st.size, data });
    cached = { data };
  }
  const noStore =
    DESKTOP_MODE ||
    rel === '/index.html' ||
    rel === '/field.html' ||
    rel.endsWith('.js') ||
    rel.endsWith('.css');
  send(res, 200, cached.data, {
    'Content-Type': mime(full),
    'Cache-Control': noStore
      ? 'no-store, no-cache, must-revalidate, proxy-revalidate'
      : 'public, max-age=300',
    Pragma: noStore ? 'no-cache' : '',
    Expires: noStore ? '0' : '',
  });
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return await staticFile(req, res, url);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) bad(res, 500, 'internal_error', { message: e.message });
  }
});
async function gracefulShutdown(reason = 'signal') {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[shutdown] ${reason}`);
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  } catch (e) {
    console.warn('[shutdown checkpoint]', e.message);
  }
  try {
    fs.rmSync(CONTROL_FILE, { force: true });
  } catch (e) {
    console.warn('[shutdown control]', e.message);
  }
  const force = setTimeout(() => process.exit(0), 3500);
  force.unref();
  server.close(() => {
    try {
      db.close();
    } catch {}
    process.exit(0);
  });
}
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
await ensureDailyBackup().catch((e) => console.warn('[backup]', e.message));
try {
  ensureWeeklyBackupVerification();
} catch (e) {
  console.warn('[backup verify]', e.message);
}
setInterval(
  () => ensureDailyBackup().catch((e) => console.warn('[backup]', e.message)),
  6 * 60 * 60 * 1000,
).unref();
setInterval(
  () => {
    try {
      ensureWeeklyBackupVerification();
    } catch (e) {
      console.warn('[backup verify]', e.message);
    }
  },
  12 * 60 * 60 * 1000,
).unref();
try {
  syncAutomationEvents(null);
} catch (e) {
  console.warn('[automations]', e.message);
}
maybeSendAutomationDigest().catch((e) => console.warn('[automation email]', e.message));
maybeSendWeeklySummary().catch((e) => console.warn('[weekly email]', e.message));
setInterval(
  () => {
    try {
      syncAutomationEvents(null);
    } catch (e) {
      console.warn('[automations]', e.message);
    }
    maybeSendAutomationDigest().catch((e) => console.warn('[automation email]', e.message));
    maybeSendWeeklySummary().catch((e) => console.warn('[weekly email]', e.message));
  },
  30 * 60 * 1000,
).unref();
server.listen(PORT, HOST, () => {
  fs.writeFileSync(
    CONTROL_FILE,
    JSON.stringify(
      {
        pid: process.pid,
        port: PORT,
        controlToken: CONTROL_TOKEN,
        startedAt: now(),
        version: APP_VERSION_TAG,
      },
      null,
      2,
    ),
  );
  console.log(`\n${APP_DISPLAY_VERSION}`);
  console.log(`Local: http://localhost:${PORT}`);
  if (!['127.0.0.1', 'localhost', '::1'].includes(HOST))
    for (const u of localUrls()) console.log(`Rede:  ${u}`);
  console.log(`Dados: ${path.relative(ROOT, path.join(DATA_DIR, 'stand-logistics.db'))}`);
  console.log('Servidor local ativo.\n');
});
