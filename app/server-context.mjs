import http from 'node:http';
import { createAutomationDigest } from './automation-digest.mjs';
import { createWeeklySummary, weeklySummaryContent } from './weekly-summary.mjs';
import { fairWorkspace, sharedWorkspaceLists, withFairStatus } from './fair-workspace.mjs';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { randomBytes } from 'node:crypto';
import {
  db,
  ROOT,
  DATA_DIR,
  BACKUP_DIR,
  FILES_DIR,
  CONFIG_DIR,
  now,
  listRecords,
  audit,
  atomicMutation,
  appMigrationStatus,
} from './db.mjs';
import { hashPassword, newToken, tokenHash, newId } from './security.mjs';
import {
  automationSummary,
  automationRules,
  saveAutomationRules,
  automationDigestText,
} from './automations.mjs';
import { smtpStatus, sendMail } from './smtp.mjs';
import { operationalCommandCenter } from './operations.mjs';
import { APP_VERSION, APP_VERSION_TAG } from './version.mjs';
import { currentUpdateStatus } from './update.mjs';

const PORT = Number(process.env.STAND_PORT || 3030),
  HOST = process.env.STAND_HOST || '0.0.0.0';
const DESKTOP_MODE = process.env.STAND_DESKTOP === '1',
  PROGRAM_ROOT = process.env.STAND_DESKTOP_ROOT ? path.resolve(process.env.STAND_DESKTOP_ROOT) : ROOT;
const JSON_LIMIT = 64 * 1024 * 1024;
const CONTROL_FILE = path.join(DATA_DIR, 'server-control.json'),
  CONTROL_TOKEN = randomBytes(24).toString('hex');
const downloadTickets = new Map(),
  loginAttempts = new Map();
export function loopback(req) {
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
export function send(res, status, body, headers = {}) {
  const data = Buffer.isBuffer(body)
    ? body
    : typeof body === 'string'
      ? Buffer.from(body)
      : Buffer.from(JSON.stringify(body));
  res.writeHead(status, { ...SAFE_HEADERS, 'Content-Length': data.length, ...headers });
  res.end(data);
}
export function jsonRes(res, status, obj) {
  send(res, status, obj, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
}
export function bad(res, status, msg, extra = {}) {
  jsonRes(res, status, { ok: false, error: msg, ...extra });
}
export async function readJson(req, limit = JSON_LIMIT) {
  if (Number(req.headers['content-length']) > limit) throw new Error('request_too_large');
  let size = 0,
    chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new Error('request_too_large');
    chunks.push(c);
  }
  const s = Buffer.concat(chunks).toString('utf8');
  return s ? JSON.parse(s) : {};
}
export function bearer(req) {
  const a = String(req.headers.authorization || '');
  return a.startsWith('Bearer ') ? a.slice(7).trim() : '';
}
export function userFor(req) {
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
export function auth(req, res) {
  const u = userFor(req);
  if (!u) {
    bad(res, 401, 'authentication_required');
    return null;
  }
  return u;
}
export function canWrite(u) {
  return u && ['admin', 'editor'].includes(String(u.role || ''));
}
export function okRoute(req, res, fn) {
  const u = auth(req, res);
  if (!u) return;
  try {
    return jsonRes(res, 200, { ok: true, ...fn() });
  } catch (e) {
    return bad(res, 400, e.message);
  }
}
// Contrato dos manipuladores de rotas (app/routes/*): devolvem false quando NÃO trataram o pedido (o servidor
// tenta o seguinte); qualquer outro valor significa que a resposta já foi enviada.
export function requireWrite(u, res) {
  if (!canWrite(u)) {
    bad(res, 403, 'read_only_user');
    return false;
  }
  return true;
}
export function requireAdmin(u, res) {
  if (String(u?.role || '') !== 'admin') {
    bad(res, 403, 'admin_required');
    return false;
  }
  return true;
}
export function publicUser(row) {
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

export function loginKey(req, email = '') {
  return `${String(req.socket.remoteAddress || 'unknown')}|${String(email || '')
    .trim()
    .toLowerCase()}`;
}
export function loginGate(req, email = '') {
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
export function loginFailed(key) {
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
export function loginSucceeded(key) {
  loginAttempts.delete(key);
}

export function desktopLocalUser() {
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
export function issueSession(row, { days = 30 } = {}) {
  const token = newToken(),
    id = newId('ses'),
    t = now(),
    expires = new Date(Date.now() + Number(days || 30) * 864e5).toISOString();
  db.prepare(
    'INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at,last_seen_at) VALUES(?,?,?,?,?,?)',
  ).run(id, row.id, tokenHash(token), expires, t, t);
  return { token, expires };
}
export const maybeSendAutomationDigest = createAutomationDigest({
  readRules: automationRules,
  saveRules: (patch) => saveAutomationRules(patch, null),
  smtpStatus,
  summary: automationSummary,
  digestText: automationDigestText,
  sendMail,
});
export function weeklyContent({ today } = {}) {
  const shared = sharedWorkspaceLists();
  return weeklySummaryContent(
    withFairStatus(operationalCommandCenter()).fairs,
    (fid) => fairWorkspace(fid, { shared }) || {},
    today ? { today } : {},
  );
}
export const maybeSendWeeklySummary = createWeeklySummary({
  readRules: automationRules,
  saveRules: (patch) => saveAutomationRules(patch, null),
  smtpStatus,
  content: weeklyContent,
  sendMail,
});
// Acesso pela rede (desktop): por omissão o servidor só escuta em 127.0.0.1. O Electron lê este ficheiro
// no arranque (desktop/main.cjs); mudar a opção exige reiniciar a aplicação.
export const NETWORK_ACCESS_FILE = path.join(CONFIG_DIR, 'desktop-network.json');
export const LISTENING_ON_LAN = !['127.0.0.1', 'localhost', '::1'].includes(HOST);
export function readNetworkAccess() {
  try {
    return JSON.parse(fs.readFileSync(NETWORK_ACCESS_FILE, 'utf8'))?.lan === true;
  } catch {
    return false;
  }
}
export function writeNetworkAccess(lan) {
  const tmp = NETWORK_ACCESS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ lan: !!lan, updatedAt: now() }, null, 2));
  fs.renameSync(tmp, NETWORK_ACCESS_FILE);
  return readNetworkAccess();
}
// Em modo desktop, ações que instalam código ou substituem dados só aceitam pedidos do próprio PC.
export function requireLocalInDesktop(req, res) {
  if (DESKTOP_MODE && !loopback(req)) {
    bad(res, 403, 'local_only');
    return false;
  }
  return true;
}
export function localUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const n of list || [])
      if (n.family === 'IPv4' && !n.internal) out.push(`http://${n.address}:${PORT}`);
  return out;
}
export function networkInfo() {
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
  // Sem acesso pela rede ligado, os endereços LAN/Tailscale não respondem: não os mostrar.
  if (!LISTENING_ON_LAN) lan.length = tailscale.length = 0;
  return {
    local: `http://localhost:${PORT}`,
    lan,
    tailscale,
    all: [...lan, ...tailscale],
    lanEnabled: LISTENING_ON_LAN,
    lanConfigured: DESKTOP_MODE ? readNetworkAccess() : LISTENING_ON_LAN,
    desktop: DESKTOP_MODE,
  };
}
export function systemStatus() {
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
export function recordRefs(type, p = {}) {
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
export function dashboard() {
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

export {
  PORT,
  HOST,
  DESKTOP_MODE,
  PROGRAM_ROOT,
  JSON_LIMIT,
  CONTROL_FILE,
  CONTROL_TOKEN,
  downloadTickets,
  loginAttempts,
  SAFE_HEADERS,
};

export const ctx = {
  PORT,
  HOST,
  DESKTOP_MODE,
  PROGRAM_ROOT,
  JSON_LIMIT,
  CONTROL_FILE,
  CONTROL_TOKEN,
  downloadTickets,
  loginAttempts,
  loopback,
  SAFE_HEADERS,
  send,
  jsonRes,
  bad,
  readJson,
  bearer,
  userFor,
  auth,
  canWrite,
  okRoute,
  requireWrite,
  requireAdmin,
  publicUser,
  loginKey,
  loginGate,
  loginFailed,
  loginSucceeded,
  desktopLocalUser,
  issueSession,
  maybeSendAutomationDigest,
  weeklyContent,
  maybeSendWeeklySummary,
  localUrls,
  networkInfo,
  readNetworkAccess,
  writeNetworkAccess,
  requireLocalInDesktop,
  systemStatus,
  dashboard,
  recordRefs,
  gracefulShutdown: null,
};
