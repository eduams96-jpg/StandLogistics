// Formulário de fatura (novo / editar), partilhado por Compras & Faturas e pela ficha da feira.
// Ao gravar recalcula o custo ligado a partir de TODAS as faturas dele (invoice-sync.js): todas Validada/Paga →
// Gasto com a soma; senão Adjudicado. `prefill` = { costId, fairId, supplierId, amount } para uma fatura nova.
import { costPatchFromInvoices, costPatchWithout } from './invoice-sync.js';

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

const enc = encodeURIComponent;

// O custo da fatura que não está na lista (ex.: fatura sem custo na ficha, custo de outra feira): junta-o à lista
// para o costId não se perder ao gravar. Se não for possível lê-lo, fica um marcador que só preserva a ligação.
async function withOwnCost(costs, costId, api) {
  if (!costId || byId(costs, costId)) return costs;
  const item = (await api('/records/cost/' + enc(costId)).catch(() => null))?.item;
  return [...costs, item || { id: costId, description: 'Custo ligado', missing: true }];
}

// Faturas ativas de um custo (o servidor filtra por custo), sem a que se está a gravar.
const invoicesOf = async (api, costId, item) =>
  ((await api('/records/invoice?costId=' + enc(costId))).items || []).filter(
    (i) => String(i.id) !== String(item.id),
  );

// Recalcula o(s) custo(s) tocados pela fatura gravada a partir de todas as faturas ativas deles (sinal + restante
// não se reescrevem): o custo da fatura (`cost`) e, se a fatura mudou de custo, também o de onde saiu.
export async function syncInvoiceCosts(api, { item, cost, previousCostId = '' }) {
  if (cost) {
    const current = (await api('/records/cost/' + enc(cost.id)).catch(() => null))?.item || cost;
    const patch = costPatchFromInvoices(current, [...(await invoicesOf(api, cost.id, item)), item]);
    if (patch)
      await api('/records/cost/' + enc(cost.id), { method: 'PATCH', json: { ...current, ...patch } });
  }
  const prev = String(previousCostId || '');
  if (!prev || prev === String(item.costId ?? '')) return;
  const before = (await api('/records/cost/' + enc(prev)).catch(() => null))?.item;
  if (!before) return;
  const patch = costPatchWithout(before, await invoicesOf(api, prev, item), item);
  await api('/records/cost/' + enc(prev), { method: 'PATCH', json: { ...before, ...patch } });
}

// `fairs` e `suppliers` fazem parte da interface (chamadores passam-nos), mas o formulário só lista custos.
export async function openInvoiceForm({ id = '', prefill = {}, costs: list = [], ctx, onSaved } = {}) {
  const { api, modal, closeModal, toast } = ctx;
  let old, costs;
  try {
    old = id ? (await api('/records/invoice/' + enc(id))).item : { status: 'Aguardando', ...prefill };
    costs = await withOwnCost(list, old?.costId, api);
  } catch {
    return toast('Não foi possível abrir a fatura.');
  }
  if (!old) return toast('Não foi possível abrir a fatura.');
  const before = old.costId || ''; // custo ao abrir: se mudar, também se recalcula o antigo
  let curId = id; // depois de um POST bem-sucedido, uma nova tentativa (ex.: falhou o custo) faz PATCH
  modal(formHtml(id, old, costs, ctx));
  const el = (x) => document.getElementById(x);
  el('iCost').onchange = () => {
    const c = byId(costs, el('iCost').value);
    if (c && !el('iAmount').value) el('iAmount').value = c.amount || '';
  };
  el('invoiceForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = el('invoiceForm').querySelector('button.primary');
    const found = byId(costs, el('iCost').value);
    const c = found?.missing ? null : found;
    // O custo da própria fatura vindo de fora da lista não muda a feira da fatura.
    const ownFair = found && !byId(list, found.id) ? old.fairId : '';
    const movedCost = String(el('iCost').value) !== String(before);
    const now = new Date().toISOString();
    const data = {
      ...old,
      costId: el('iCost').value,
      fairId: ownFair || c?.fairId || old.fairId || '',
      projectId: movedCost ? c?.projectId || '' : c?.projectId || old.projectId || '',
      supplierId: movedCost ? c?.supplierId || '' : c?.supplierId || old.supplierId || '',
      adjudicatedAmount: movedCost
        ? Number(c?.adjudicatedAmount || c?.amount || 0)
        : (old.adjudicatedAmount ?? Number(c?.adjudicatedAmount || c?.amount || 0)),
      number: el('iNumber').value.trim(),
      date: el('iDate').value,
      dueDate: el('iDue').value,
      amount: Number(el('iAmount').value) || 0,
      status: el('iStatus').value,
      notes: el('iNotes').value.trim(),
      updatedAt: now,
      createdAt: old.createdAt || now,
    };
    btn.disabled = true;
    let item;
    try {
      const saved = curId
        ? await api('/records/invoice/' + enc(curId), { method: 'PATCH', json: data })
        : await api('/records/invoice', { method: 'POST', json: data });
      item = saved.item;
      curId = item.id;
      old = item;
      await syncInvoiceCosts(api, { item, cost: c, previousCostId: before });
    } catch (err) {
      btn.disabled = false;
      return toast(`Não foi possível gravar a fatura: ${err?.message || err}`);
    }
    closeModal();
    toast('Fatura guardada');
    await onSaved?.(item);
  };
}
