import { db, listBackups, diagnostics, listRecords } from '../db.mjs';
import { smtpStatus } from '../smtp.mjs';
import {
  workersWorkspace,
  workerProfileWorkspace,
  suppliersWorkspace,
  supplierProfileWorkspace,
  capacityWorkspace,
  financeWorkspace,
  travelWorkspace,
  communicationsWorkspace,
  setupWorkspace,
  documentsWorkspace,
  templatesWorkspace,
} from '../workspaces.mjs';
import { attachmentRow } from '../attachment-helpers.mjs';

export async function handleWorkspaceRoutes(ctx, { req, res, url, p, method }) {
  const { jsonRes, bad, auth, okRoute, publicUser, networkInfo, systemStatus } = ctx;
  if (p === '/api/ui/workspace/workers' && method === 'GET') return okRoute(req, res, workersWorkspace);
  let workerWorkspaceMatch = p.match(/^\/api\/ui\/workspace\/workers\/([^/]+)$/);
  if (workerWorkspaceMatch && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      const workerId = decodeURIComponent(workerWorkspaceMatch[1]),
        out = workerProfileWorkspace(workerId);
      out.files = db
        .prepare(
          `SELECT * FROM attachments WHERE archived=0 AND (worker_id=? OR (entity_type='worker' AND entity_id=?)) ORDER BY created_at DESC`,
        )
        .all(String(workerId), String(workerId))
        .map(attachmentRow);
      return jsonRes(res, 200, { ok: true, ...out });
    } catch (e) {
      return bad(res, e.message === 'worker_not_found' ? 404 : 400, e.message);
    }
  }
  if (p === '/api/ui/workspace/suppliers' && method === 'GET') return okRoute(req, res, suppliersWorkspace);
  let supplierWorkspaceMatch = p.match(/^\/api\/ui\/workspace\/suppliers\/([^/]+)$/);
  if (supplierWorkspaceMatch && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      const supplierId = decodeURIComponent(supplierWorkspaceMatch[1]),
        out = supplierProfileWorkspace(supplierId);
      out.files = db
        .prepare(
          `SELECT * FROM attachments WHERE archived=0 AND entity_type='supplier' AND entity_id=? ORDER BY created_at DESC`,
        )
        .all(String(supplierId))
        .map(attachmentRow);
      return jsonRes(res, 200, { ok: true, ...out });
    } catch (e) {
      return bad(res, e.message === 'supplier_not_found' ? 404 : 400, e.message);
    }
  }
  if (p === '/api/ui/workspace/capacity' && method === 'GET') return okRoute(req, res, capacityWorkspace);
  if (p === '/api/ui/workspace/finance' && method === 'GET') return okRoute(req, res, financeWorkspace);
  if (p === '/api/ui/workspace/travel' && method === 'GET') return okRoute(req, res, travelWorkspace);
  if (p === '/api/ui/workspace/communications' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      return jsonRes(res, 200, { ok: true, ...communicationsWorkspace(), smtp: smtpStatus() });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  if (p === '/api/ui/workspace/setup' && method === 'GET') return okRoute(req, res, setupWorkspace);
  if (p === '/api/ui/workspace/documents' && method === 'GET') return okRoute(req, res, documentsWorkspace);
  if (p === '/api/ui/workspace/templates' && method === 'GET') return okRoute(req, res, templatesWorkspace);
  if (p === '/api/ui/workspace/settings' && method === 'GET') {
    const u = auth(req, res);
    if (!u) return;
    try {
      const users =
        String(u.role || '') === 'admin'
          ? db
              .prepare(
                'SELECT id,email,display_name,role,active,created_at,updated_at FROM users ORDER BY display_name',
              )
              .all()
              .map(publicUser)
          : [];
      return jsonRes(res, 200, {
        ok: true,
        network: networkInfo(),
        diagnostics: diagnostics(),
        backups: { items: listBackups() },
        smtp: smtpStatus(),
        system: systemStatus(),
        users,
        fairs: listRecords('fair', { archived: 'all' })
          .filter((f) => !f.archived && f.venue)
          .map((f) => ({
            id: f.id,
            venue: f.venue,
            city: f.city || '',
            country: f.country || '',
            address: f.address || '',
          })),
        venueCatalog: listRecords('venue_catalog', { archived: 'all' }),
      });
    } catch (e) {
      return bad(res, 400, e.message);
    }
  }
  return false;
}
