import { selectionCell, selectionHead } from './bulk-table.js';
import { visibleColumns, tableGrid } from './table-tools.js';
import { quickStatusSelectHtml } from './workflow-polish.js';
import { __pl } from './fair-page/pl.js';

export const SUPPLIER_COLUMNS = [
  { id: 'supplier', label: 'Fornecedor', width: '1.35fr' },
  { id: 'categories', label: 'Categorias', width: '1.15fr' },
  { id: 'contact', label: 'Contactos', width: '1.45fr' },
  { id: 'uses', label: 'Utilizações', width: '.6fr' },
  { id: 'spent', label: 'Gasto', width: '.8fr' },
  { id: 'actions', label: 'Ações', width: '150px', sortable: false, configurable: false },
];
export const RFQ_COLUMNS = [
  { id: 'service', label: 'Pedido / Serviço', width: '1.3fr' },
  { id: 'fair', label: 'Feira', width: '1.05fr' },
  { id: 'suppliers', label: 'Fornecedores', width: '.75fr' },
  { id: 'due', label: 'Prazo', width: '.72fr' },
  { id: 'status', label: 'Estado', width: '.82fr' },
  { id: 'award', label: 'Adjudicação', width: '1fr' },
  { id: 'actions', label: 'Ações', width: '210px', sortable: false, configurable: false },
];
export const INVOICE_COLUMNS = [
  { id: 'invoice', label: 'Fatura', width: '1fr' },
  { id: 'supplier', label: 'Fornecedor', width: '1.1fr' },
  { id: 'fair', label: 'Feira', width: '1fr' },
  { id: 'adjudicated', label: 'Adjudicado', width: '.8fr' },
  { id: 'amount', label: 'Faturado', width: '.8fr' },
  { id: 'variance', label: 'Desvio', width: '.75fr' },
  { id: 'due', label: 'Vencimento', width: '.8fr' },
  { id: 'status', label: 'Estado', width: '.75fr' },
  { id: 'actions', label: 'Ações', width: '90px', sortable: false, configurable: false },
];

const cells = (columns, state, render) =>
  visibleColumns(columns, state)
    .map((c) => `<span data-col="${c.id}">${render(c.id)}</span>`)
    .join('');
const heads = (columns, state) =>
  visibleColumns(columns, state)
    .map((c) => `<span>${c.label}</span>`)
    .join('');

export function supplierTable(items, { esc, euro, state, canEdit = true, selected = new Set() } = {}) {
  const grid = tableGrid(SUPPLIER_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head supplier-row configurable ${canEdit ? 'has-select' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${heads(SUPPLIER_COLUMNS, state)}</div>`;
  const primaryContact = (s) => {
    const list =
      Array.isArray(s.contacts) && s.contacts.length
        ? s.contacts.filter((c) => c && (c.name || c.phone || c.email || c.role))
        : [];
    const first = list[0] || { name: s.contact || '', phone: s.phone || '', email: s.email || '' };
    const extra = list.length > 1 ? ` <span class="tag">+${list.length - 1}</span>` : '';
    const sub = [first.role, first.phone, first.email].filter(Boolean).join(' · ');
    return `<b>${esc(first.name || first.email || first.phone || '—')}</b>${extra}${sub ? `<small>${esc(sub)}</small>` : ''}`;
  };
  const body = items
    .map(
      (s) =>
        `<div class="row supplier-row configurable ${canEdit ? 'has-select' : ''}"
          style="grid-template-columns:${grid}">${canEdit ? selectionCell(s.id, { checked: selected.has(String(s.id)), label: `Selecionar ${esc(s.name || 'Fornecedor')}` }) : ''}${cells(
            SUPPLIER_COLUMNS,
            state,
            (id) =>
              ({
                supplier: `<b>${s.preferred ? '★ ' : ''}${esc(s.name || '')}</b><small>${s.archived ? 'Arquivado' : 'Ativo'}</small>`,
                categories: esc((s.categories || []).join(' · ') || '—'),
                contact: primaryContact(s),
                uses: `<b>${Number(s._uses || 0)}</b>`,
                spent: `<strong>${euro(s._spent || 0)}</strong>`,
                actions: `<button
          class="btn" data-sup-profile="${esc(s.id)}">Abrir</button>${
            canEdit
              ? `<button class="btn"
          data-sup-edit="${esc(s.id)}">Editar</button>`
              : ''
          }`,
              })[id] || '',
          )}</div>`,
    )
    .join('');
  return head + (body || '<div class="empty">Sem fornecedores.</div>');
}

export function rfqTable(
  items,
  { esc, euro, fmtDate, fairMap, supplierMap, state, canEdit = true, selected = new Set() } = {},
) {
  const grid = tableGrid(RFQ_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head procurement-row configurable ${canEdit ? 'has-select' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${heads(RFQ_COLUMNS, state)}</div>`;
  const body = items
    .map(
      (r) =>
        `<div class="row procurement-row configurable ${canEdit ? 'has-select' : ''}"
          style="grid-template-columns:${grid}">${canEdit ? selectionCell(r.id, { checked: selected.has(String(r.id)), label: `Selecionar ${esc(r.service || 'Pedido')}` }) : ''}${cells(
            RFQ_COLUMNS,
            state,
            (id) =>
              ({
                service: `<b>${esc(r.service || 'Serviço')}</b><small>${esc(r.description || '')}</small>`,
                fair: `<b>${esc(fairMap.get(String(r.fairId))?.name || '—')}</b>`,
                suppliers: `${(r.supplierIds || []).length}<small>${__pl((r.supplierIds || []).filter((sid) => r.quotes?.[sid]?.amount).length, 'proposta', 'propostas')}</small>`,
                due: fmtDate(r.dueDate),
                status: canEdit
                  ? quickStatusSelectHtml({
                      scope: 'rfq',
                      id: r.id,
                      value: r.status || 'Aberto',
                      options: ['Aberto', 'Propostas recebidas', 'Fechado'],
                      esc,
                      locked: r.status === 'Adjudicado',
                      label: `Alterar estado do pedido ${r.service || ''}`,
                    })
                  : `<span
          class="tag">${esc(r.status || 'Aberto')}</span>`,
                award: r.awardedSupplierId
                  ? `<b>${esc(supplierMap.get(String(r.awardedSupplierId))?.name || 'Fornecedor')}</b><small>${euro(r.awardedAmount || 0)}</small>`
                  : '—',
                actions: `<button
          class="btn" data-rfq-files="${esc(r.id)}">Anexos</button><button class="btn"
          data-rfq-compare="${esc(r.id)}">Comparar</button>${
            canEdit
              ? `<button class="btn"
          data-rfq-edit="${esc(r.id)}">Editar</button>`
              : ''
          }`,
              })[id] || '',
          )}</div>`,
    )
    .join('');
  return head + (body || '<div class="empty">Sem pedidos.</div>');
}

export function invoiceTable(
  items,
  { esc, euro, fmtDate, fairMap, supplierMap, costMap, state, canEdit = true, selected = new Set() } = {},
) {
  const grid = tableGrid(INVOICE_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head invoice-row configurable ${canEdit ? 'has-select' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${heads(INVOICE_COLUMNS, state)}</div>`;
  const body = items
    .map((i) => {
      const c = costMap.get(String(i.costId)),
        adj = Number(i.adjudicatedAmount ?? c?.amount ?? 0),
        variance = Number(i.amount || 0) - adj;
      return `<div class="row invoice-row configurable ${canEdit ? 'has-select' : ''}"
        style="grid-template-columns:${grid}">${canEdit ? selectionCell(i.id, { checked: selected.has(String(i.id)), label: `Selecionar ${esc(i.number || 'fatura')}` }) : ''}${cells(
          INVOICE_COLUMNS,
          state,
          (id) =>
            ({
              invoice: `<b>${esc(i.number || 'Sem número')}</b><small>${fmtDate(i.date)}</small>`,
              supplier: `<b>${esc(supplierMap.get(String(i.supplierId))?.name || c?.vendor || '—')}</b>`,
              fair: esc(fairMap.get(String(i.fairId))?.name || '—'),
              adjudicated: euro(adj),
              amount: `<strong>${euro(i.amount)}</strong>`,
              variance: `<span
        class="${variance > 0 ? 'bad' : variance < 0 ? 'good' : ''}">${variance > 0 ? '+' : ''}${euro(variance)}</span>`,
              due: fmtDate(i.dueDate),
              status: canEdit
                ? quickStatusSelectHtml({
                    scope: 'invoice',
                    id: i.id,
                    value: i.status || 'Aguardando',
                    options: ['Aguardando', 'Recebida', 'Validada', 'Paga'],
                    esc,
                    label: `Alterar estado da fatura ${i.number || ''}`,
                  })
                : `<span
        class="tag">${esc(i.status || 'Aguardando')}</span>`,
              actions: canEdit
                ? `<button class="btn"
        data-inv-edit="${esc(i.id)}">Editar</button>`
                : '<span class="tag">Consulta</span>',
            })[id] || '',
        )}</div>`;
    })
    .join('');
  return head + (body || '<div class="empty">Sem faturas.</div>');
}
