import path from 'node:path';
import {
  db,
  parse,
  audit,
  backupNow,
  listBackups,
  restoreBackup,
  diagnostics,
  verifyBackup,
  verifyLatestBackup,
} from '../db.mjs';
import { dataHealthReport, analyticsReport } from '../intelligence.mjs';
import { attachmentRow } from '../attachment-helpers.mjs';

export async function handleBackupRoutes(ctx, { req, res, url, p, method }) {
  const { jsonRes, bad, readJson, auth, requireAdmin, requireLocalInDesktop } = ctx;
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
    if (!requireLocalInDesktop(req, res)) return;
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
  return false;
}
