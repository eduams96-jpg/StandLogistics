import { listRecords, getRecord, upsertRecord, deleteRecord } from '../db.mjs';
import { LINK_TYPES_BY_RECORD, deleteWithLinkedCosts, syncAdjudicationCost } from '../linked-costs.mjs';

export async function handleRecordRoutes(ctx, { req, res, url, p, method }) {
  const { jsonRes, bad, readJson, auth, requireWrite, requireAdmin } = ctx;
  let m = p.match(/^\/api\/records\/([^/]+)(?:\/([^/]+))?$/);
  if (m) {
    const u = auth(req, res);
    if (!u) return;
    const type = decodeURIComponent(m[1]),
      id = m[2] ? decodeURIComponent(m[2]) : '';
    if (type.startsWith('control_')) return bad(res, 404, 'not_found');
    const canMutate = () =>
      ['app_config', 'automation_rules'].includes(type) ? requireAdmin(u, res) : requireWrite(u, res);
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
      if (!canMutate()) return;
      const b = await readJson(req);
      return jsonRes(res, 201, { ok: true, item: upsertRecord(type, b, u.id, 'create') });
    }
    if ((method === 'PATCH' || method === 'PUT') && id) {
      if (!canMutate()) return;
      const b = await readJson(req);
      const before = getRecord(type, id);
      if (!before) return bad(res, 404, 'not_found');
      const item = upsertRecord(type, { ...before, ...b, id }, u.id, 'update');
      return jsonRes(res, 200, { ok: true, item });
    }
    if (method === 'DELETE' && id) {
      if (!canMutate()) return;
      if (LINK_TYPES_BY_RECORD[type]) {
        // Viagens, alojamentos, camiões e documentos de transporte levam consigo o custo adjudicado.
        const linked = deleteWithLinkedCosts(type, id, u.id);
        return linked ? jsonRes(res, 200, { ok: true, linkedCosts: linked }) : bad(res, 404, 'not_found');
      }
      return deleteRecord(type, id, u.id) ? jsonRes(res, 200, { ok: true }) : bad(res, 404, 'not_found');
    }
  }
  if (p === '/api/adjudications/cost' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    try {
      return jsonRes(res, 200, { ok: true, ...syncAdjudicationCost(await readJson(req), u.id) });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  return false;
}
