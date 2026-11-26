import {
  editionBudget,
  linkEdition,
  unlinkEditionAndCompare,
  setEditionClosed,
} from '../operations-editions.mjs';
import { budgetWorkbook } from '../edition-xlsx.mjs';
import {
  controlWorkspace,
  deleteManualPayment,
  importControl,
  previewControl,
  saveManualPayment,
  setControlStatus,
} from '../control-workbook.mjs';

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function handleControlRoutes(ctx, { req, res, url, p, method }) {
  const closing = p === '/api/editions/close' && method === 'POST';
  const edition = p === '/api/editions/link' && method === 'POST';
  const unlink = p === '/api/editions/unlink' && method === 'POST';
  const budget = p === '/api/editions/budget.xlsx' && method === 'GET';
  const details = p === '/api/editions/budget' && method === 'GET';
  const workspace = p === '/api/control' && method === 'GET';
  const preview = p === '/api/control/preview' && method === 'POST';
  const importing = p === '/api/control/import' && method === 'POST';
  const payment = method === 'PATCH' && /^\/api\/control\/payments\/([^/]+)$/.exec(p);
  const manualCreate = method === 'POST' && p === '/api/control/payments';
  const manualEdit = method === 'PUT' && /^\/api\/control\/payments\/([^/]+)$/.exec(p);
  const manualDelete = method === 'DELETE' && /^\/api\/control\/payments\/([^/]+)$/.exec(p);
  if (
    !manualCreate &&
    !manualEdit &&
    !manualDelete &&
    !closing &&
    !edition &&
    !unlink &&
    !budget &&
    !details &&
    !workspace &&
    !preview &&
    !importing &&
    !payment
  )
    return false;
  const { auth, bad, canWrite, jsonRes, readJson, requireWrite, send } = ctx;
  const user = auth(req, res);
  if (!user || (!(workspace || budget || details) && !requireWrite(user, res))) return;
  try {
    if (workspace) return jsonRes(res, 200, { ok: true, ...controlWorkspace(canWrite(user)) });
    if (budget || details) {
      const data = editionBudget(
        url.searchParams.get('fairId') || '',
        url.searchParams.get('referenceId') || '',
      );
      if (details) return jsonRes(res, 200, { ok: true, ...data });
      return send(res, 200, budgetWorkbook(data), {
        'Content-Type': MIME,
        'Content-Disposition': 'attachment; filename="base-para-orcamento.xlsx"',
        'Cache-Control': 'no-store',
      });
    }
    if (manualDelete)
      return jsonRes(res, 200, {
        ok: true,
        item: deleteManualPayment(decodeURIComponent(manualDelete[1]), user.id),
      });
    const body = await readJson(req, 8 * 1024 * 1024);
    if (manualCreate) return jsonRes(res, 200, { ok: true, item: saveManualPayment('', body, user.id) });
    if (manualEdit)
      return jsonRes(res, 200, {
        ok: true,
        item: saveManualPayment(decodeURIComponent(manualEdit[1]), body, user.id),
      });
    if (closing)
      return jsonRes(res, 200, { ok: true, item: setEditionClosed(body.fairId, body.closed, user.id) });
    if (edition)
      return jsonRes(res, 200, { ok: true, item: linkEdition(body.fairId, body.previousId, user.id) });
    if (unlink)
      return jsonRes(res, 200, {
        ok: true,
        item: unlinkEditionAndCompare(body.fairId, body.referenceId || '', user.id),
      });
    if (payment)
      return jsonRes(res, 200, {
        ok: true,
        item: setControlStatus(decodeURIComponent(payment[1]), body.status, user.id),
      });
    if (importing) return jsonRes(res, 200, { ok: true, ...importControl(body, user.id) });
    return jsonRes(res, 200, { ok: true, ...previewControl(body) });
  } catch (error) {
    return bad(res, 400, error.message);
  }
}
