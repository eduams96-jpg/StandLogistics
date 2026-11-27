// Plano (puro) para apagar uma feira concluída/arquivada com os registos dela.
import { isActiveFair } from './fair-status/active.js';
import { costHasInvoice } from './money/adjudication-plan.js';

// records: { tipo: [registo] } com os registos da feira; invoices: todas as faturas (para apanhar as
// ligadas à feira por custo).
export function planFairDeletion({ fairId, fair, records = {}, invoices = [] } = {}) {
  const fid = String(fairId ?? fair?.id ?? '');
  const none = { blocked: false, reason: '', invoiced: [], deletes: [] };
  if (!fair || !fid) return { ...none, blocked: true, reason: 'missing' };
  if (isActiveFair(fair)) return { ...none, blocked: true, reason: 'active' };
  const costIds = new Set((records.cost || []).map((c) => String(c.id)));
  const seen = new Set();
  const invoiced = [];
  for (const inv of [...(records.invoice || []), ...invoices]) {
    const mine = String(inv.fairId || '') === fid || (inv.costId && costIds.has(String(inv.costId)));
    if (!mine || seen.has(String(inv.id))) continue;
    seen.add(String(inv.id));
    invoiced.push({
      id: inv.id,
      costId: String(inv.costId || ''),
      number: inv.number || '',
      amount: Number(inv.amount ?? inv.total ?? 0) || 0,
    });
  }
  // Custos com o número/ligação da fatura gravados no próprio custo (sem registo de fatura) também contam.
  for (const c of records.cost || []) {
    if (!costHasInvoice(c, invoices) || invoiced.some((x) => String(x.costId || '') === String(c.id)))
      continue;
    invoiced.push({
      id: c.invoiceId || c.id,
      costId: String(c.id),
      number: c.invoiceNumber || '',
      amount: Number(c.amount ?? c.total ?? 0) || 0,
    });
  }
  if (invoiced.length) return { ...none, blocked: true, reason: 'invoiced', invoiced };
  const deletes = [];
  for (const [type, items] of Object.entries(records))
    if (type !== 'fair' && type !== 'invoice')
      for (const x of items || []) deletes.push({ type, id: String(x.id) });
  deletes.push({ type: 'fair', id: fid });
  return { ...none, deletes };
}
