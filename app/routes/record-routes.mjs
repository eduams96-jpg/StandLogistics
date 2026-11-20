import { listRecords, getRecord, upsertRecord, deleteRecord } from '../db.mjs';

export async function handleRecordRoutes(ctx, { req, res, url, p, method }) {
  const { jsonRes, bad, readJson, auth, requireWrite } = ctx;
  let m = p.match(/^\/api\/records\/([^/]+)(?:\/([^/]+))?$/);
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
        costId: url.searchParams.get('costId') || '',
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
  return false;
}
