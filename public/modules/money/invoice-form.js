// Formulário de fatura (novo / editar), partilhado por Compras & Faturas e pela ficha da feira.
// Ao gravar aplica invoiceStatusPlan: Validada/Paga passa o custo ligado a Gasto com o valor da fatura,
// Aguardando/Recebida repõe Adjudicado. `prefill` = { costId, fairId, supplierId, amount } para uma fatura nova.
import { invoiceStatusPlan } from '../procurement-ops.js';

const STATUSES = ['Aguardando', 'Recebida', 'Validada', 'Paga'];
const byId = (list, id) => list.find((x) => String(x.id) === String(id));

function formHtml(id, old, costs, { esc, euro, selectOptions }) {
  const cost = byId(costs, old.costId);
  const costLabel = (c) =>
    `${c.category || c.description || 'Custo'} · ${c.vendor || ''} · ${euro(c.amount)}`;
  const status = STATUSES.map((x) => `<option ${x === old.status ? 'selected' : ''}>${x}</option>`).join('');
  const input = (label, fid, value, type = '') =>
    `<label>${label}<input id="${fid}"${type} value="${esc(value || '')}"></label>`;
  return (
    `<div class="modal-head"><h3>${id ? 'Editar fatura' : 'Nova fatura'}</h3>` +
    `<button class="btn" data-close>Fechar</button></div><form id="invoiceForm" class="form">` +
    `<label class="full">Custo / Adjudicação<select id="iCost">` +
    `${selectOptions(costs, old.costId, costLabel, 'Sem ligação')}</select></label>` +
    input('N.º fatura', 'iNumber', old.number) +
    input('Data', 'iDate', old.date, ' type="date"') +
    input('Vencimento', 'iDue', old.dueDate, ' type="date"') +
    input('Valor (€)', 'iAmount', old.amount || cost?.amount, ' type="number" step="0.01" min="0"') +
    `<label>Estado<select id="iStatus">${status}</select></label>` +
    `<label class="full">Notas<textarea id="iNotes" rows="2">${esc(old.notes || '')}</textarea></label>` +
    `<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button>` +
    `<button class="btn primary">Guardar</button></div></form>`
  );
}

// `fairs` e `suppliers` fazem parte da interface (chamadores passam-nos), mas o formulário só lista custos.
export async function openInvoiceForm({ id = '', prefill = {}, costs = [], ctx, onSaved } = {}) {
  const { api, modal, closeModal, toast } = ctx;
  const old = id
    ? (await api('/records/invoice/' + encodeURIComponent(id))).item
    : { status: 'Aguardando', ...prefill };
  modal(formHtml(id, old, costs, ctx));
  const el = (x) => document.getElementById(x);
  el('iCost').onchange = () => {
    const c = byId(costs, el('iCost').value);
    if (c && !el('iAmount').value) el('iAmount').value = c.amount || '';
  };
  el('invoiceForm').onsubmit = async (e) => {
    e.preventDefault();
    const c = byId(costs, el('iCost').value);
    const now = new Date().toISOString();
    const data = {
      ...old,
      costId: el('iCost').value,
      fairId: c?.fairId || old.fairId || '',
      projectId: c?.projectId || old.projectId || '',
      supplierId: c?.supplierId || old.supplierId || '',
      adjudicatedAmount: old.adjudicatedAmount ?? Number(c?.amount || 0),
      number: el('iNumber').value.trim(),
      date: el('iDate').value,
      dueDate: el('iDue').value,
      amount: Number(el('iAmount').value) || 0,
      status: el('iStatus').value,
      notes: el('iNotes').value.trim(),
      updatedAt: now,
      createdAt: old.createdAt || now,
    };
    const saved = id
      ? await api('/records/invoice/' + encodeURIComponent(id), { method: 'PATCH', json: data })
      : await api('/records/invoice', { method: 'POST', json: data });
    const item = saved.item;
    if (c) {
      const plan = invoiceStatusPlan(item, c, item.status);
      if (plan.cost)
        await api('/records/cost/' + encodeURIComponent(c.id), { method: 'PATCH', json: plan.cost });
    }
    closeModal();
    toast('Fatura guardada');
    await onSaved?.(item);
  };
}
