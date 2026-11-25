import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { db, FILES_DIR, now, audit, atomicMutation } from '../db.mjs';
import { newId } from '../security.mjs';
import {
  attachmentRelativePath,
  sha256,
  attachmentRow,
  receiveRawAttachment,
  pruneDownloadTickets,
  attachmentById,
  sendSingleAttachment,
  sendAttachmentBundle,
} from '../attachment-helpers.mjs';

export async function handleAttachmentRoutes(ctx, { req, res, url, p, method }) {
  const { downloadTickets, jsonRes, bad, readJson, auth, requireWrite } = ctx;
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
    const b = await readJson(req);
    if (
      ![b?.entityType, b?.entityId, b?.fileName].every((value) => typeof value === 'string' && value.trim())
    )
      return bad(res, 400, 'attachment_metadata_required');
    const data = Buffer.from(String(b.dataBase64 || ''), 'base64');
    if (!data.length) return bad(res, 400, 'file_required');
    if (data.length > 25 * 1024 * 1024) return bad(res, 413, 'file_too_large');
    const id = newId('att'),
      rel = attachmentRelativePath(b.entityType, b.entityId, b.fileName, id),
      dest = path.join(FILES_DIR, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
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
          `INSERT INTO attachments(id,fair_id,worker_id,supplier_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at)
 VALUES(@id,@fair_id,@worker_id,@supplier_id,@entity_type,@entity_id,@category,@file_name,@mime_type,@size,@sha256,@relative_path,@archived,@created_at)`,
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
  return false;
}
