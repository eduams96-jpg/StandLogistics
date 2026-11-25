import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { db, FILES_DIR, now, audit, atomicMutation, getRecord } from './db.mjs';
import { bundleEntryNames, uniqueEntryName } from './bundle-names.mjs';
import { newId } from './security.mjs';
import { crc32, crc32File, streamZipFiles } from './zip-stream.mjs';
import { downloadTickets, SAFE_HEADERS, jsonRes, bad } from './server-context.mjs';

export function safeName(n = 'file') {
  return (
    String(n)
      .replace(/[^\p{L}\p{N}._-]+/gu, '_')
      .slice(0, 150) || 'file'
  );
}
export function attachmentRelativePath(entityType, entityId, fileName, id) {
  const directory = (value) => {
    const name = safeName(value).replace(/\.+$/, '') || '_';
    return /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) ? '_' + name : name;
  };
  return path.join(directory(entityType), directory(entityId), id + '-' + safeName(fileName));
}

export function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}
export function attachmentRow(r) {
  return { ...r, size: Number(r.size), archived: !!r.archived };
}
export async function receiveRawAttachment(req, res, url, u) {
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
      await fh.writeFile(chunk);
    }
    await fh.close();
    fh = null;
    if (!size) throw new Error('file_required');
    const rel = attachmentRelativePath(entityType, entityId, fileName, id),
      dest = path.join(FILES_DIR, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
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
          `INSERT INTO attachments(id,fair_id,worker_id,supplier_id,entity_type,entity_id,category,file_name,mime_type,size,sha256,relative_path,archived,created_at)
 VALUES(@id,@fair_id,@worker_id,@supplier_id,@entity_type,@entity_id,@category,@file_name,@mime_type,@size,@sha256,@relative_path,@archived,@created_at)`,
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
export function pruneDownloadTickets() {
  const t = Date.now();
  for (const [key, x] of downloadTickets) if (Number(x.expiresAt || 0) <= t) downloadTickets.delete(key);
}
export function attachmentById(id) {
  return db.prepare('SELECT * FROM attachments WHERE id=? AND archived=0').get(String(id || ''));
}
export function sendSingleAttachment(res, a, { inline = false } = {}) {
  if (!a) return bad(res, 404, 'not_found');
  const full = path.resolve(FILES_DIR, a.relative_path);
  if (!(full === FILES_DIR || full.startsWith(FILES_DIR + path.sep)) || !fs.existsSync(full))
    return bad(res, 404, 'file_missing');
  const mime = String(a.mime_type || '').toLowerCase();
  const safeMime = /^(?:application\/pdf|image\/(?:png|jpeg|gif|webp|bmp|avif)|text\/plain)$/.test(mime);
  const preview = inline && safeMime;
  const fileName = safeName(a.file_name);
  const fallback = fileName.replace(/[^\x20-\x7e]/gu, '_');
  const encoded = encodeURIComponent(fileName.toWellFormed());
  res.writeHead(200, {
    ...SAFE_HEADERS,
    'Content-Type': safeMime ? mime : 'application/octet-stream',
    'Content-Disposition': `${preview ? 'inline' : 'attachment'}; filename="${fallback}"; filename*=UTF-8''${encoded}`,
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
export async function sendAttachmentBundle(res, b = {}, userId = null) {
  const extraFiles = Array.isArray(b.extraFiles) ? b.extraFiles.slice(0, 5) : [];
  const rows = !b.extraOnly ? attachmentBundleRows(b) : [];
  if (!rows.length && !extraFiles.length) return bad(res, 404, 'no_files');
  if (rows.length > 500) return bad(res, 400, 'too_many_files');
  const files = [];
  const used = new Set();
  let total = 0;
  for (const item of extraFiles) {
    if (!item || typeof item.content !== 'string') continue;
    const buf = Buffer.from(item.content, 'utf8');
    if (buf.length > 5 * 1024 * 1024) return bad(res, 413, 'bundle_too_large');
    total += buf.length;
    if (total > 300 * 1024 * 1024) return bad(res, 413, 'bundle_too_large');
    files.push({
      name: uniqueEntryName(safeName(item.name || 'documento.html'), used),
      buffer: buf,
      size: buf.length,
      crc: crc32(buf),
    });
  }
  const present = rows.filter((a) => fs.existsSync(path.join(FILES_DIR, a.relative_path)));
  const lookup = (type, id) => getRecord(type, id) || getRecord('fair_transport_doc', id);
  const names = bundleEntryNames(present, lookup, safeName, used);
  for (const [i, a] of present.entries()) {
    const full = path.join(FILES_DIR, a.relative_path);
    const size = fs.statSync(full).size;
    total += size;
    if (total > 300 * 1024 * 1024) return bad(res, 413, 'bundle_too_large');
    files.push({ name: names[i], full, size, crc: await crc32File(full) });
  }
  if (!files.length) return bad(res, 404, 'file_missing');
  const name =
    safeName(b.name || `stand-logistics-ficheiros-${new Date().toISOString().slice(0, 10)}`) + '.zip';
  audit(userId, 'attachment_bundle', name, 'download', null, { count: files.length, total });
  return streamZipFiles(res, files, name);
}
