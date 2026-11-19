import { n, date } from './record-helpers.mjs';
import { listRecords } from './db.mjs';
import { moneyOverview } from './money-overview.mjs';
import { moneyTotals } from '../public/modules/money/totals.js';
import { uniq, money } from './operations-helpers.mjs';

function procurementSource() {
  return {
    fairs: listRecords('fair', { archived: 'all' }),
    projects: listRecords('project', { archived: 'all' }),
    suppliers: listRecords('supplier', { archived: 'all' }),
    budgets: listRecords('budget'),
    costs: listRecords('cost'),
    rfqs: listRecords('rfq'),
    invoices: listRecords('invoice'),
  };
}
export function procurementLifecycleReport({ fairId = '', source = null } = {}) {
  const { fairs, suppliers, budgets, costs, rfqs, invoices } = source || procurementSource(),
    fm = new Map(fairs.map((x) => [String(x.id), x])),
    sm = new Map(suppliers.map((x) => [String(x.id), x]));
  const match = (x) => !x.archived && (!fairId || String(x.fairId || '') === String(fairId)),
    bs = budgets.filter(match),
    cs = costs.filter(match),
    rs = rfqs.filter(match),
    ins = invoices.filter(match);
  const mo = moneyOverview(),
    pick = (m) => ({
      planned: m.orcamentado,
      awarded: m.adjudicado,
      spent: m.gasto,
      invoiced: m.faturado,
      paid: m.pago,
      remaining: m.saldo,
    }),
    mf = mo.fairs.filter((x) => !fairId || x.fairId === String(fairId)),
    T = fairId
      ? moneyTotals(
          mf.map((x) => x.money),
          {},
        )
      : mo.totals,
    totals = { ...pick(T), committed: T.comprometido };
  const fairIds = uniq([...mf.map((x) => x.fairId), ...rs.map((x) => x.fairId)]);
  const fairRows = fairIds
    .map((fid) => {
      const f = mf.find((x) => x.fairId === fid);
      return {
        fairId: fid,
        name: fm.get(fid)?.name || 'Feira',
        date: fm.get(fid)?.eventStart || '',
        ...pick(moneyTotals(f ? [f.money] : [], {})),
        openRfqs: rs.filter((x) => String(x.fairId) === fid && !['Adjudicado', 'Fechado'].includes(x.status))
          .length,
      };
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const categories = uniq([...bs.map((x) => x.category), ...cs.map((x) => x.category)])
    .map((cat) => {
      const b = bs.filter((x) => x.category === cat),
        c = cs.filter((x) => x.category === cat),
        planned = b.reduce((z, x) => z + n(x.amount), 0),
        awarded = c.filter((x) => x.costStage === 'Adjudicado').reduce((z, x) => z + n(x.amount), 0),
        spent = c.filter((x) => x.costStage !== 'Adjudicado').reduce((z, x) => z + n(x.amount), 0);
      return {
        name: cat || 'Sem categoria',
        planned: money(planned),
        awarded: money(awarded),
        spent: money(spent),
        remaining: money(planned - awarded - spent),
      };
    })
    .sort((a, b) => b.planned - a.planned);
  const supplierIds = uniq([
      ...cs.map((x) => x.supplierId),
      ...ins.map((x) => x.supplierId),
      ...rs.flatMap((x) => x.supplierIds || []),
    ]),
    history = [];
  for (const r of rs)
    for (const sid of r.supplierIds || []) {
      const q = r.quotes?.[sid];
      if (!q || !n(q.amount)) continue;
      history.push({
        kind: 'quote',
        supplierId: String(sid),
        supplierName: sm.get(String(sid))?.name || 'Fornecedor',
        fairId: r.fairId || '',
        fairName: fm.get(String(r.fairId))?.name || '',
        date: q.receivedAt || r.createdAt || '',
        service: r.service || '',
        amount: money(q.amount),
        leadDays: n(q.leadDays),
        status: q.status || 'Recebida',
        awarded: String(r.awardedSupplierId || '') === String(sid),
      });
    }
  const supplierRows = supplierIds
    .map((sid) => {
      const c = cs.filter((x) => String(x.supplierId || '') === sid),
        i = ins.filter((x) => String(x.supplierId || '') === sid),
        quotes = history.filter((x) => x.supplierId === sid),
        awards = rs.filter((x) => String(x.awardedSupplierId || '') === sid);
      return {
        supplierId: sid,
        name: sm.get(sid)?.name || 'Fornecedor',
        quotes: quotes.length,
        awards: awards.length,
        awarded: money(c.filter((x) => x.costStage === 'Adjudicado').reduce((z, x) => z + n(x.amount), 0)),
        spent: money(c.filter((x) => x.costStage !== 'Adjudicado').reduce((z, x) => z + n(x.amount), 0)),
        invoiced: money(i.reduce((z, x) => z + n(x.amount), 0)),
        paid: money(
          i
            .filter((x) => ['Paga', 'Pago'].includes(x.status || x.state))
            .reduce((z, x) => z + n(x.amount), 0),
        ),
        lastQuote: quotes.sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null,
      };
    })
    .sort((a, b) => b.spent + b.awarded - a.spent - a.awarded);
  return {
    generatedAt: new Date().toISOString(),
    fairId,
    totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, money(v)])),
    fairs: fairRows,
    categories,
    suppliers: supplierRows,
    quoteHistory: history.sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 250),
  };
}
export function procurementWorkspace({ fairId = '' } = {}) {
  const source = procurementSource(),
    overview = procurementLifecycleReport({ fairId, source });
  return {
    generatedAt: new Date().toISOString(),
    rfqs: source.rfqs,
    invoices: source.invoices,
    fairs: source.fairs,
    projects: source.projects,
    suppliers: source.suppliers,
    costs: source.costs,
    overview,
  };
}
