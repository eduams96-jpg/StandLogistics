import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { crc32File, streamZipFiles } from '../zip-stream.mjs';
import {
  BACKUP_DIR,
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

// Ficheiros de uma pasta de backup (base de dados + anexos + backup.json) para o ZIP de exportação.
async function backupZipEntries(name) {
  const root = path.join(BACKUP_DIR, name);
  const out = [];
  const walk = async (dir, rel) => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, d.name),
        relName = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) await walk(full, relName);
      else if (d.isFile())
        out.push({
          name: `${name}/${relName}`,
          full,
          size: fs.statSync(full).size,
          crc: await crc32File(full),
        });
    }
  };
  await walk(root, '');
  return out;
}

export async function handleBackupRoutes(ctx, { req, res, url, p, method }) {
  const { jsonRes, bad, readJson, auth, requireAdmin, requireLocalInDesktop, downloadTickets } = ctx;
  // Exportar um backup (ZIP) para guardar onde se quiser: pen, NAS, nuvem.
  if (p === '/api/backup/download-ticket' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireAdmin(u, res)) return;
    const b = await readJson(req);
    const name = String(b.name || '');
    if (!listBackups().some((x) => x.name === name)) return bad(res, 404, 'backup_not_found');
    const ticket = randomBytes(24).toString('hex');
    downloadTickets.set(ticket, {
      kind: 'backup',
      payload: { name },
      userId: u.id,
      expiresAt: Date.now() + 60000,
    });
    return jsonRes(res, 200, { ok: true, ticket, expiresIn: 60 });
  }
  if (p === '/api/backup/download' && method === 'GET') {
    const ticket = String(url.searchParams.get('ticket') || ''),
      entry = downloadTickets.get(ticket);
    if (!entry || entry.kind !== 'backup' || entry.expiresAt < Date.now())
      return bad(res, 404, 'download_ticket_invalid');
    downloadTickets.delete(ticket);
    const name = entry.payload.name;
    if (!listBackups().some((x) => x.name === name)) return bad(res, 404, 'backup_not_found');
    const entries = await backupZipEntries(name);
    return streamZipFiles(res, entries, `StandLogistics-backup-${name.slice(0, 19)}.zip`);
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
