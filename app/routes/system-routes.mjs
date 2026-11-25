import path from 'node:path';
import { spawn } from 'node:child_process';
import { DATA_DIR, audit, backupNow } from '../db.mjs';
import { APP_VERSION } from '../version.mjs';
import {
  stageUpdatePackage,
  MAX_PACKAGE_BYTES,
  currentUpdateStatus,
  clearStagedUpdate,
  stagedPackagePath,
  rollbackEntry,
} from '../update.mjs';
import {
  spawnUpdateHelper,
  clearDesktopUpdateMarker,
  writeUpdateSchemaMarker,
  writeDesktopUpdateMarker,
} from '../update-helper.mjs';

export async function handleSystemRoutes(ctx, { req, res, url, p, method }) {
  const {
    PROGRAM_ROOT,
    CONTROL_TOKEN,
    loopback,
    jsonRes,
    bad,
    readJson,
    auth,
    requireAdmin,
    networkInfo,
    systemStatus,
    dashboard,
    gracefulShutdown,
    readNetworkAccess,
    writeNetworkAccess,
    requireLocalInDesktop,
    DESKTOP_MODE,
  } = ctx;
  if (p === '/api/system/network-access' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    const n = networkInfo();
    return jsonRes(res, 200, {
      ok: true,
      desktop: DESKTOP_MODE,
      lanEnabled: n.lanEnabled,
      lanConfigured: n.lanConfigured,
    });
  }
  if (p === '/api/system/network-access' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    if (!DESKTOP_MODE) return bad(res, 404, 'not_found');
    if (!loopback(req)) return bad(res, 403, 'local_only');
    const b = await readJson(req),
      lan = writeNetworkAccess(b.lan === true);
    audit(u.id, 'system', 'network-access', 'set_network_access', null, { lan });
    return jsonRes(res, 200, {
      ok: true,
      lanConfigured: readNetworkAccess(),
      restartRequired: lan !== networkInfo().lanEnabled,
    });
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
    if (!requireLocalInDesktop(req, res)) return;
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
    if (!requireLocalInDesktop(req, res)) return;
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
    if (!requireLocalInDesktop(req, res)) return;
    try {
      const limit = 4 * Math.ceil(MAX_PACKAGE_BYTES / 3) + 4096;
      const r = stageUpdatePackage(await readJson(req, limit));
      audit(u.id, 'system', 'update', 'stage_update', null, {
        version: r.summary?.version,
        file: r.originalName,
      });
      return jsonRes(res, 200, { ok: true, ...r });
    } catch (e) {
      return bad(
        res,
        e.message === 'request_too_large' || e.message === 'update_package_too_large' ? 413 : 400,
        e.message,
      );
    }
  }
  if (p === '/api/update/clear' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    if (!requireLocalInDesktop(req, res)) return;
    return jsonRes(res, 200, clearStagedUpdate());
  }
  if (p === '/api/update/recover' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    if (!requireLocalInDesktop(req, res)) return;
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
    if (!requireLocalInDesktop(req, res)) return;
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
    if (!requireLocalInDesktop(req, res)) return;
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
  return false;
}
