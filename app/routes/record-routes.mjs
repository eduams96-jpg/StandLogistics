import { listRecords, getRecord, upsertRecord, deleteRecord } from '../db.mjs';
import { mergeStalePatch, clientRevision, conflictMessage } from '../record-merge.mjs';
import { recordAtRevision, revisionAuthorsAfter } from '../record-revisions.mjs';
import {
  LINK_TYPES_BY_RECORD,
  deleteWithLinkedCosts,
  syncAdjudicationCost,
  deleteImpact,
} from '../linked-costs.mjs';

export async function handleRecordRoutes(ctx, { req, res, url, p, method }) {
  const { jsonRes, bad, readJson, auth, requireWrite, requireAdmin } = ctx;
  // O que uma eliminação vai mexer (custos ligados, anexos), para a confirmação no ecrã.
  let m = p.match(/^\/api\/records\/([^/]+)\/([^/]+)\/impact$/);
  if (m && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    const impact = deleteImpact(decodeURIComponent(m[1]), decodeURIComponent(m[2]));
    return impact ? jsonRes(res, 200, { ok: true, ...impact }) : bad(res, 404, 'not_found');
  }
  m = p.match(/^\/api\/records\/([^/]+)(?:\/([^/]+))?$/);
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
      const rev = clientRevision(req, b);
      let next = { ...before, ...b, id };
      if (rev && before._rev && rev !== Number(before._rev)) {
        // Versões intermédias só do mesmo utilizador (ex.: gravação automática com o objeto antigo):
        // junta os campos e, nos que colidem, vale a última gravação, como antes.
        const lastWriteWins = revisionAuthorsAfter(type, id, rev).every((x) => x === String(u.id));
        const base = recordAtRevision(type, id, rev);
        const r = mergeStalePatch({ current: before, base, body: b, lastWriteWins });
        if (r.conflict.length)
          return jsonRes(res, 409, {
            ok: false,
            error: 'record_conflict',
            message: conflictMessage(r.conflict),
            fields: r.conflict,
            item: before,
          });
        next = { ...r.merged, id };
      }
      const item = upsertRecord(type, next, u.id, 'update');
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
