import { costPatchFromInvoices } from './money/invoice-sync.js';

export const RFQ_STATUS_ACTIONS = { open: 'Aberto', quotes: 'Propostas recebidas', close: 'Fechado' };
export const INVOICE_STATUS_ACTIONS = {
  waiting: 'Aguardando',
  received: 'Recebida',
  validated: 'Validada',
  paid: 'Paga',
};

const day = (value) => String(value || '').slice(0, 10);
const addDays = (iso, n) => {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + Number(n || 0));
  return d.toISOString().slice(0, 10);
};

export function dueMatches(value, bucket = '', today = new Date().toISOString().slice(0, 10)) {
  const due = day(value),
    mode = String(bucket || '');
  if (!mode || mode === 'all') return true;
  if (mode === 'none') return !due;
  if (!due) return false;
  if (mode === 'overdue') return due < today;
  if (mode === 'today') return due === today;
  if (mode === '7' || mode === '30') return due >= today && due <= addDays(today, Number(mode));
  return true;
}

export function rfqBulkPlan(rfq = {}, action = '') {
  if (action === 'delete') {
    const protectedRecord = !!(rfq.costId || rfq.awardedSupplierId || rfq.status === 'Adjudicado');
    return protectedRecord ? { allowed: false, reason: 'linked' } : { allowed: true, delete: true };
  }
  const status = RFQ_STATUS_ACTIONS[action];
  if (!status) return { allowed: false, reason: 'unknown' };
  if (status !== 'Fechado' && (rfq.costId || rfq.awardedSupplierId || rfq.status === 'Adjudicado'))
    return { allowed: false, reason: 'awarded' };
  return { allowed: true, patch: { ...rfq, status, updatedAt: new Date().toISOString() } };
}

/**
 * Plano da mudança de estado de UMA fatura. Com `invoices` (as faturas conhecidas), o custo vem de TODAS as faturas
 * ligadas a ele (sinal + restante), como no formulário; sem `invoices`, vale só esta fatura.
 */
export function invoiceStatusPlan(invoice = {}, cost = null, action = '', invoices = null) {
  const status = INVOICE_STATUS_ACTIONS[action] || action;
  if (!Object.values(INVOICE_STATUS_ACTIONS).includes(status)) return { allowed: false, reason: 'unknown' };
  const invoicePatch = { ...invoice, status, updatedAt: new Date().toISOString() };
  if (!cost) return { allowed: true, invoice: invoicePatch, cost: null };
  if (invoices) {
    const all = invoices.map((i) => (String(i.id) === String(invoice.id) ? invoicePatch : i));
    if (!all.includes(invoicePatch)) all.push(invoicePatch);
    const patch = costPatchFromInvoices(cost, all);
    if (patch) return { allowed: true, invoice: invoicePatch, cost: { ...cost, ...patch } };
  }
  const settled = ['Validada', 'Paga'].includes(status);
  const costPatch = settled
    ? {
        ...cost,
        costStage: 'Gasto',
        amount: Number(invoice.amount || 0),
        invoiceId: invoice.id,
        invoiceNumber: invoice.number || '',
        invoiceStatus: status,
      }
    : {
        ...cost,
        costStage: 'Adjudicado',
        amount: Number(invoice.adjudicatedAmount) || Number(cost.amount) || 0,
        invoiceId: '',
        invoiceNumber: '',
        invoiceStatus: status,
      };
  return { allowed: true, invoice: invoicePatch, cost: costPatch };
}
