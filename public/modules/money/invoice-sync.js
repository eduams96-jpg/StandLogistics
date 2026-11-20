// Custo ligado a várias faturas (ex.: sinal + restante): o estado e o valor do custo vêm de TODAS as faturas
// ativas dele, não só da última gravada. Puro (sem DOM, sem fetch). Usado pelo formulário de fatura.
const num = (v) => Number(v) || 0;
const settled = (inv) => ['Validada', 'Paga'].includes(inv.status);
const firstPositive = (...vals) => vals.map(num).find((n) => n > 0) || 0;

/**
 * @returns {{ costStage, amount, adjudicatedAmount, invoiceId, invoiceNumber, invoiceStatus } | null}
 *   Base adjudicada = cost.adjudicatedAmount ?? adjudicatedAmount da primeira fatura ?? cost.amount (nunca o
 *   valor já reescrito). Todas Validada/Paga → Gasto com a soma; senão Adjudicado com max(base, soma).
 *   Uma só fatura: o mesmo resultado que invoiceStatusPlan (procurement-ops.js).
 */
export function costPatchFromInvoices(cost = {}, invoices = []) {
  const list = (invoices || [])
    .filter((i) => i && !i.archived && String(i.costId ?? '') === String(cost.id ?? ''))
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  if (!list.length) return null;
  const last = list.at(-1);
  const base = firstPositive(cost.adjudicatedAmount, list[0].adjudicatedAmount, cost.amount);
  const total = list.reduce((s, i) => s + num(i.amount), 0);
  if (list.every(settled))
    return {
      costStage: 'Gasto',
      amount: total,
      adjudicatedAmount: base,
      invoiceId: last.id,
      invoiceNumber: last.number || '',
      invoiceStatus: last.status,
    };
  return {
    costStage: 'Adjudicado',
    amount: list.length === 1 ? base : Math.max(base, total),
    adjudicatedAmount: base,
    invoiceId: '',
    invoiceNumber: '',
    invoiceStatus: last.status,
  };
}

/**
 * O custo de onde uma fatura saiu (mudou para outro custo): recalcula-se com as faturas que lhe restam.
 * Sem faturas restantes volta a Adjudicado com o valor adjudicado e sem a ligação à fatura que saiu.
 * @param {object[]} remaining faturas do custo, sem a que saiu
 * @param {object} removed a fatura que saiu (dá a base adjudicada quando o custo não a guardou)
 */
export function costPatchWithout(cost = {}, remaining = [], removed = {}) {
  const patch = costPatchFromInvoices(cost, remaining);
  if (patch) return patch;
  return {
    costStage: 'Adjudicado',
    amount: firstPositive(cost.adjudicatedAmount, removed.adjudicatedAmount, cost.amount),
    invoiceId: '',
    invoiceNumber: '',
    invoiceStatus: '',
  };
}
