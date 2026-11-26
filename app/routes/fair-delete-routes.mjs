import { deleteFairCascade } from '../fair-delete.mjs';

export async function handleFairDeleteRoutes(ctx, { req, res, p, method }) {
  const { jsonRes, bad, auth, requireWrite } = ctx;
  const m = p.match(/^\/api\/fairs\/([^/]+)$/);
  if (!m || method !== 'DELETE') return false;
  const u = auth(req, res);
  if (!u) return;
  if (!requireWrite(u, res)) return;
  const r = await deleteFairCascade(decodeURIComponent(m[1]), u.id);
  if (r.ok) return jsonRes(res, 200, { ok: true, deleted: r.deleted });
  if (r.reason === 'not_found') return bad(res, 404, 'not_found');
  const active = r.reason === 'active';
  const list = r.invoiced.map((x) => x.number || x.id).join(', ');
  return jsonRes(res, 409, {
    ok: false,
    error: active ? 'fair_active' : 'fair_has_invoices',
    // O cliente mostra esta mensagem tal e qual nos conflitos (data-access.js).
    message: active
      ? 'Só é possível eliminar feiras concluídas ou arquivadas.'
      : `Esta feira tem custos faturados e não pode ser eliminada. Faturas: ${list}.`,
    invoiced: r.invoiced,
  });
}
