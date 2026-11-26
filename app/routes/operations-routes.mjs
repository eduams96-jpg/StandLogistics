import { clampDays } from '../../public/modules/today-importance.js';
import { handleControlRoutes } from './control-routes.mjs';
import { fairWorkspace, withFairStatus } from '../fair-workspace.mjs';
import { awardFreightQuote } from '../freight-award.mjs';
import { audit, listRecords } from '../db.mjs';
import { travelPlaces } from '../travel-places.mjs';
import { previewBulkImport, importBulk } from '../bulk-import.mjs';
import { moneyOverview } from '../money-overview.mjs';
import { areaOverview } from '../area-overview.mjs';
import {
  operationalSnapshot,
  operationalCommandCenter,
  operationalTodayWorkspace,
  safeDeleteProjects,
  performOperationalAction,
  procurementLifecycleReport,
  procurementWorkspace,
  editionComparison,
} from '../operations.mjs';

export async function handleOperationsRoutes(ctx, { req, res, url, p, method }) {
  const { jsonRes, bad, readJson, auth, okRoute, requireWrite } = ctx;
  if ((await handleControlRoutes(ctx, { req, res, url, p, method })) !== false) return;
  const awardRoute = p.match(/^\/api\/fairs\/([^/]+)\/freight-quotes\/([^/]+)\/award$/);
  if (awardRoute && method === 'POST') {
    const user = auth(req, res);
    if (!user || !requireWrite(user, res)) return;
    try {
      const item = awardFreightQuote(
        decodeURIComponent(awardRoute[1]),
        decodeURIComponent(awardRoute[2]),
        user.id,
      );
      return item ? jsonRes(res, 200, { ok: true, item }) : bad(res, 404, 'not_found');
    } catch (error) {
      if (error.message === 'invalid_freight_price') return bad(res, 400, error.message);
      throw error;
    }
  }
  if (p === '/api/travel/places' && method === 'GET') {
    if (!auth(req, res)) return;
    return jsonRes(res, 200, { ok: true, places: travelPlaces(listRecords('travel', { archived: 'all' })) });
  }
  if (p === '/api/operations/snapshot' && method === 'GET') return okRoute(req, res, operationalSnapshot);
  if (p === '/api/operations/today' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, {
        ok: true,
        ...operationalTodayWorkspace({
          limit: Number(url.searchParams.get('limit') || 50),
          days: clampDays(url.searchParams.get('days')),
        }),
      });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/operations/command-center' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, {
        ok: true,
        ...withFairStatus(operationalCommandCenter({ limit: Number(url.searchParams.get('limit') || 60) })),
      });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/operations/action' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    try {
      return jsonRes(res, 200, { ok: true, item: performOperationalAction(await readJson(req), u.id) });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/projects/bulk-delete-safe' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    try {
      const body = await readJson(req);
      return jsonRes(res, 200, { ok: true, ...safeDeleteProjects(body.ids || [], u.id) });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/procurement/workspace' && method === 'GET')
    return okRoute(req, res, () => procurementWorkspace({ fairId: url.searchParams.get('fairId') || '' }));
  if (p === '/api/money/overview' && method === 'GET') return okRoute(req, res, moneyOverview);
  if (p === '/api/areas/overview' && method === 'GET') return okRoute(req, res, areaOverview);
  if (p === '/api/procurement/overview' && method === 'GET')
    return okRoute(req, res, () =>
      procurementLifecycleReport({ fairId: url.searchParams.get('fairId') || '' }),
    );
  if (p === '/api/editions/compare' && method === 'GET')
    return okRoute(req, res, () => editionComparison(url.searchParams.get('fairId') || ''));

  if (p === '/api/bulk/preview' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, previewBulkImport(await readJson(req)));
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/bulk/import' && method === 'POST') {
    const u = auth(req, res);
    if (!u) return;
    if (!requireWrite(u, res)) return;
    try {
      const body = await readJson(req),
        result = importBulk(body, u.id);
      audit(u.id, 'bulk_import', body.entity || 'unknown', 'bulk_import', null, result);
      return jsonRes(res, 200, result);
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }

  let fairWorkspaceMatch = p.match(/^\/api\/fairs\/([^/]+)\/workspace$/);
  if (fairWorkspaceMatch && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    const fairId = decodeURIComponent(fairWorkspaceMatch[1]),
      out = fairWorkspace(fairId, { baseOps: url.searchParams.get('base') === 'ops' });
    if (!out) return bad(res, 404, 'not_found');
    return jsonRes(res, 200, { ok: true, ...out });
  }
  return false;
}
