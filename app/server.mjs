import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  db,
  ROOT,
  DATA_DIR,
  now,
  ensureDailyBackup,
  ensureWeeklyBackupVerification,
  cleanupPendingBackups,
  runAppMigrations,
  getRecord,
} from './db.mjs';
import { setCurrency } from '../public/modules/money/currency.js';
import { setCapaTemplate } from '../public/modules/capa-tasks.js';
import { syncAutomationEvents } from './automations.mjs';
import { APP_VERSION_TAG, APP_DISPLAY_VERSION } from './version.mjs';
import {
  ctx,
  PORT,
  HOST,
  CONTROL_FILE,
  CONTROL_TOKEN,
  send,
  bad,
  localUrls,
  maybeSendAutomationDigest,
  maybeSendWeeklySummary,
  DESKTOP_MODE,
} from './server-context.mjs';
import { updateHelperSource } from './update-helper.mjs';
import { pruneRollbackSnapshots } from './update.mjs';
import { handleAccessRoutes } from './routes/access-routes.mjs';
import { handleSystemRoutes } from './routes/system-routes.mjs';
import { handleBackupRoutes } from './routes/backup-routes.mjs';
import { handleAutomationRoutes } from './routes/automation-routes.mjs';
import { handleWorkspaceRoutes } from './routes/workspace-routes.mjs';
import { handleOperationsRoutes } from './routes/operations-routes.mjs';
import { handleAttachmentRoutes } from './routes/attachment-routes.mjs';
import { handleRecordRoutes } from './routes/record-routes.mjs';
import { handleFairDeleteRoutes } from './routes/fair-delete-routes.mjs';
import { handleCommPackRoutes } from './routes/comm-pack-routes.mjs';

const PUBLIC_DIR = path.join(ROOT, 'public');
const V2_DIR = path.join(PUBLIC_DIR, 'v2');
let shuttingDown = false;
const staticCache = new Map();
const APP_MIGRATIONS = runAppMigrations();

// Cada grupo devolve false quando nenhuma rota sua respondeu; a ordem é a dos antigos blocos if de api().
async function api(req, res, url) {
  const p = url.pathname,
    method = req.method || 'GET',
    rq = { req, res, url, p, method };
  if ((await handleAccessRoutes(ctx, rq)) !== false) return;
  if ((await handleSystemRoutes(ctx, rq)) !== false) return;
  if ((await handleBackupRoutes(ctx, rq)) !== false) return;
  if ((await handleAutomationRoutes(ctx, rq)) !== false) return;
  if ((await handleWorkspaceRoutes(ctx, rq)) !== false) return;
  if ((await handleOperationsRoutes(ctx, rq)) !== false) return;
  if ((await handleAttachmentRoutes(ctx, rq)) !== false) return;
  if ((await handleFairDeleteRoutes(ctx, rq)) !== false) return;
  if ((await handleCommPackRoutes(ctx, rq)) !== false) return;
  if ((await handleRecordRoutes(ctx, rq)) !== false) return;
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
  if (rel === '/favicon.ico') {
    const ico = path.join(ROOT, 'assets', 'StandLogistics.ico');
    if (fs.existsSync(ico)) {
      return send(res, 200, await fsp.readFile(ico), {
        'Content-Type': 'image/x-icon',
        'Cache-Control': 'public, max-age=300',
      });
    }
    return send(res, 204, '', { 'Cache-Control': 'public, max-age=300' });
  }
  if (rel === '/' || !rel || rel === '/index.html') {
    rel = '/index.html';
  }
  const full = path.resolve(PUBLIC_DIR, '.' + rel),
    inside = full === PUBLIC_DIR || full.startsWith(PUBLIC_DIR + path.sep);
  const v2Path = path.relative(V2_DIR, full);
  if (!path.isAbsolute(v2Path) && v2Path !== '..' && !v2Path.startsWith('..' + path.sep)) {
    if (v2Path === '' || v2Path.toLowerCase() === 'index.html') {
      return send(res, 302, '', { Location: '/' + url.search, 'Cache-Control': 'no-store' });
    }
    return send(res, 404, 'Not found', { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
  }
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
    rel === '/classic.html' ||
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
    fs.rmSync(CONTROL_FILE, { force: true });
  } catch (e) {
    console.warn('[shutdown control]', e.message);
  }
  const force = setTimeout(() => process.exit(0), 3500);
  force.unref();
  server.close(() => {
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch (error) {
      console.warn('[shutdown checkpoint]', error.message);
    }
    try {
      db.close();
    } catch {}
    process.exit(0);
  });
}
ctx.gracefulShutdown = gracefulShutdown;
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
// Manutenção dos backups depois de o servidor responder: com muitos anexos, o backup diário demora
// e o Electron só espera 30 s pelo /api/health no arranque.
const runBackupVerification = () =>
  ensureWeeklyBackupVerification().catch((e) => console.warn('[backup verify]', e.message));
try {
  setCurrency(getRecord('app_config', 'main')?.currency);
  setCapaTemplate(getRecord('app_config', 'main')?.capaTemplate);
} catch (e) {
  console.warn('[currency]', e.message);
}
// Restos de um backup interrompido: limpos antes de aceitar pedidos, para nunca apanhar um backup em curso.
try {
  const removed = cleanupPendingBackups();
  if (removed) console.log(`[backup] backups interrompidos removidos: ${removed}`);
} catch (e) {
  console.warn('[backup pending]', e.message);
}
function startupBackupMaintenance() {
  pruneRollbackSnapshots()
    .then((removed) => {
      if (removed.length) console.log(`[update] snapshots de rollback antigos removidos: ${removed.length}`);
    })
    .catch((e) => console.warn('[rollback retenção]', e.message));
  ensureDailyBackup()
    .catch((e) => console.warn('[backup]', e.message))
    .then(runBackupVerification);
}
setInterval(
  () => ensureDailyBackup().catch((e) => console.warn('[backup]', e.message)),
  6 * 60 * 60 * 1000,
).unref();
setInterval(runBackupVerification, 12 * 60 * 60 * 1000).unref();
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
  setTimeout(startupBackupMaintenance, 1500).unref();
});
