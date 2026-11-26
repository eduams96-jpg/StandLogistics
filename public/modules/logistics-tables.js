import { selectionCell, selectionHead } from './bulk-table.js';
import { visibleColumns, tableGrid } from './table-tools.js';
import { quickStatusSelectHtml } from './workflow-polish.js';

export const DOCUMENT_COLUMNS = [
  { id: 'worker', label: 'Trabalhador', width: '1.2fr' },
  { id: 'type', label: 'Documento', width: '1fr' },
  { id: 'expiry', label: 'Validade', width: '.8fr' },
  { id: 'status', label: 'Estado', width: '.9fr' },
  { id: 'actions', label: 'Ações', width: '180px', sortable: false, configurable: false },
];
export const TRAVEL_COLUMNS = [
  { id: 'date', label: 'Data / Tipo', width: '1fr' },
  { id: 'fair', label: 'Feira / Projeto', width: '1.2fr' },
  { id: 'people', label: 'Pessoas', width: '1.3fr' },
  { id: 'status', label: 'Estado', width: '1.25fr' },
  { id: 'info', label: 'Informação', width: '1.15fr' },
  { id: 'actions', label: 'Ações', width: '150px', sortable: false, configurable: false },
];
export const BUDGET_COLUMNS = [
  { id: 'category', label: 'Categoria', width: '1.1fr' },
  { id: 'context', label: 'Feira / Projeto', width: '1.25fr' },
  { id: 'amount', label: 'Valor', width: '.7fr' },
  { id: 'actions', label: 'Ações', width: '90px', sortable: false, configurable: false },
];
export const COST_COLUMNS = [
  { id: 'item', label: 'Custo', width: '1.2fr' },
  { id: 'supplier', label: 'Fornecedor', width: '1fr' },
  { id: 'context', label: 'Feira / Projeto', width: '1.15fr' },
  { id: 'stage', label: 'Estado', width: '.75fr' },
  { id: 'date', label: 'Data', width: '.72fr' },
  { id: 'amount', label: 'Valor', width: '.72fr' },
  { id: 'actions', label: 'Ações', width: '90px', sortable: false, configurable: false },
];

const cells = (columns, state, render) =>
  visibleColumns(columns, state)
    .map((c) => `<span data-col="${c.id}">${render(c.id)}</span>`)
    .join('');

export function documentTable(items, { esc, fmtDate, state, canEdit = true, selected = new Set() } = {}) {
  const cols = visibleColumns(DOCUMENT_COLUMNS, state),
    grid = tableGrid(DOCUMENT_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head doc-row configurable ${canEdit ? 'has-select' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${cols.map((c) => `<span>${esc(c.label)}</span>`).join('')}</div>`;
  const body = items
    .map((r) => {
      const uploadBadge = r.hasUpload
        ? `<span class="tag good" title="${esc(r.uploadLabel || 'Ficheiro anexado')}">📎 Com ficheiro</span>`
        : `<span class="tag bad" title="Este documento não tem ficheiro carregado no sistema">⚠️ Sem upload de ficheiro</span>`;
      return `<div class="row doc-row configurable ${canEdit ? 'has-select' : ''}"
        style="grid-template-columns:${grid}">${
          canEdit
            ? r.virtual
              ? '<span class="bulk-select-cell bulk-select-placeholder"></span>'
              : selectionCell(r.id, {
                  checked: selected.has(String(r.id)),
                  label: `Selecionar ${esc(r.type || 'documento')} ` + `de ${esc(r.worker || 'trabalhador')}`,
                })
            : ''
        }${cells(
          DOCUMENT_COLUMNS,
          state,
          (id) =>
            ({
              worker: `<b>${esc(r.worker)}</b>`,
              type: `<b>${esc(r.type)}</b><small>${esc(r.number || r.file || '')}</small>`,
              expiry: fmtDate(r.expiry),
              status: `<div>
        <span class="doc-dot ${r.status.key}"></span>${esc(r.status.label)}</div><div
        class="lgt-upload-badge">${uploadBadge}</div>`,
              actions: `${
                canEdit
                  ? `<button
        class="btn ${r.hasUpload ? '' : 'primary'}" data-doc-upload="${esc(r.workerId)}"
        data-doc-cat="${esc(r.type || '')}">📎 ${r.hasUpload ? ' + Ficheiro' : 'Upload'}</button>`
                  : ''
              }${
                r.virtual
                  ? `<button
        class="btn" data-doc-worker="${esc(r.workerId)}">Editar</button>`
                  : canEdit
                    ? `<button class="btn"
        data-doc-edit="${esc(r.id)}">Editar</button><button class="btn danger"
        data-doc-del="${esc(r.id)}">Eliminar</button>`
                    : '<span class="tag">Consulta</span>'
              }`,
            })[id] || '',
        )}</div>`;
    })
    .join('');
  return head + (body || '<div class="empty">Sem resultados.</div>');
}

function travelTypeMeta(raw = '') {
  const s = String(raw || '');
  if (/volta|regresso|retorno/i.test(s)) return { tone: 'volta', icon: '🛬' };
  if (/carro|rent|carrinha|viatura|aluguer/i.test(s)) return { tone: 'car', icon: '🚗' };
  if (/ida|partida|voo/i.test(s)) return { tone: 'ida', icon: '✈️' };
  return { tone: 'other', icon: '🧭' };
}

export function travelTable(
  items,
  {
    esc,
    fmtDate,
    fairMap,
    workerMap,
    projectMap,
    statusNormalized,
    statusClass,
    state,
    canEdit = true,
    selected = new Set(),
    projectInInfo = false,
    hideHead = false,
  } = {},
) {
  const cols = visibleColumns(TRAVEL_COLUMNS, state),
    grid = tableGrid(TRAVEL_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head travel-row configurable ${canEdit ? 'has-select' : ''}${hideHead ? ' head-repeat' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${cols.map((c) => `<span>${esc(c.label)}</span>`).join('')}</div>`;
  const body = items
    .map((t) => {
      const ids = (t.workerIds || [t.workerId]).filter(Boolean),
        projectName = projectInInfo ? projectMap.get(String(t.projectId))?.projectName : '',
        people = ids.map((id) => workerMap.get(String(id))?.name || 'Trabalhador'),
        statuses = ids.map((id) => statusNormalized((t.passengerStatus || {})[String(id)] || 'Por tratar')),
        tm = travelTypeMeta(t.type),
        from = t.origin || t.from || '',
        to = t.destination || t.to || '',
        route = [from, to].filter(Boolean).join(' → '),
        isAdj = t.status === 'Adjudicado';
      return `<div class="row travel-row travel-tone-${tm.tone} configurable ${canEdit ? 'has-select' : ''}"
        style="grid-template-columns:${grid}">${canEdit ? selectionCell(t.id, { checked: selected.has(String(t.id)), label: `Selecionar viagem ${fmtDate(t.date)}` }) : ''}${cells(
          TRAVEL_COLUMNS,
          state,
          (id) =>
            ({
              date: `<span class="travel-type-pill tone-${tm.tone}">${tm.icon} ${esc(
                t.type || 'Viagem',
              )}</span><b>${fmtDate(t.date)}${t.time ? ` · ${esc(t.time)}` : ''}</b>${
                t.endDate ? `<small>até ${fmtDate(t.endDate)}</small>` : ''
              }`,
              fair: `<b>${esc(fairMap.get(String(t.fairId))?.name || '—')}</b>${
                projectMap.get(String(t.projectId))?.projectName
                  ? `<small>🏗️ ${esc(projectMap.get(String(t.projectId))?.projectName)}</small>`
                  : ''
              }`,
              people:
                `<div class="travel-people-chips">${people
                  .map((x) => `<span class="travel-person-tag">👤 ${esc(x)}</span>`)
                  .join('')}</div>` || '—',
              status: `<div class="travel-status-stack">${statuses
                .map((x) => `<span class="travel-status ${statusClass(x)}">${esc(x)}</span>`)
                .join('')}<span class="travel-comm-pill ${isAdj ? 'adj' : 'quote'}">${
                isAdj ? '✓ Adjudicado' : 'Cotação'
              }</span></div>`,
              info: `<b>${esc(t.company || '—')}</b>${
                route ? `<span class="travel-route-pill">${esc(route)}</span>` : ''
              }<small>${esc([t.flightNumber, t.ref].filter(Boolean).join(' · '))}</small>${
                projectName ? `<small>🏗️ ${esc(projectName)}</small>` : ''
              }`,
              actions: canEdit
                ? `<button
        class="btn" data-travel-edit="${esc(t.id)}">Editar</button><button class="btn danger"
        data-travel-del="${esc(t.id)}">Eliminar</button>`
                : '<span class="tag">Consulta</span>',
            })[id] || '',
        )}</div>`;
    })
    .join('');
  return head + (body || '<div class="empty">Sem viagens.</div>');
}

export function budgetTable(
  items,
  { esc, euro, fairMap, projectMap, state, canEdit = true, selected = new Set() } = {},
) {
  const cols = visibleColumns(BUDGET_COLUMNS, state),
    grid = tableGrid(BUDGET_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head finance-table-row configurable ${canEdit ? 'has-select' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${cols.map((c) => `<span>${esc(c.label)}</span>`).join('')}</div>`;
  const body = items
    .map(
      (x) =>
        `<div class="row finance-table-row configurable ${canEdit ? 'has-select' : ''}"
          style="grid-template-columns:${grid}">${canEdit ? selectionCell(x.id, { checked: selected.has(String(x.id)), label: `Selecionar orçamento ${esc(x.category || '')}` }) : ''}${cells(
            BUDGET_COLUMNS,
            state,
            (id) =>
              ({
                category: `<b>${esc(x.category || 'Orçamento')}</b>`,
                context: `<b>${esc(fairMap.get(String(x.fairId))?.name || '—')}</b><small>${esc(projectMap.get(String(x.projectId))?.projectName || '')}</small>`,
                amount: `<strong>${euro(x.amount)}</strong>`,
                actions: canEdit
                  ? `<button
          class="btn"
          data-budget-edit="${esc(x.id)}">Editar</button>`
                  : '<span class="tag">Consulta</span>',
              })[id] || '',
          )}</div>`,
    )
    .join('');
  return head + (body || '<div class="empty">Sem orçamento.</div>');
}

export function costTable(
  items,
  { esc, euro, fmtDate, fairMap, projectMap, supplierMap, state, canEdit = true, selected = new Set() } = {},
) {
  const cols = visibleColumns(COST_COLUMNS, state),
    grid = tableGrid(COST_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head finance-table-row configurable ${canEdit ? 'has-select' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${cols.map((c) => `<span>${esc(c.label)}</span>`).join('')}</div>`;
  const body = items
    .map(
      (x) =>
        `<div class="row finance-table-row configurable ${canEdit ? 'has-select' : ''}"
          style="grid-template-columns:${grid}">${
            canEdit
              ? selectionCell(x.id, {
                  checked: selected.has(String(x.id)),
                  label: `Selecionar ` + `custo ${esc(x.category || x.description || '')}`,
                })
              : ''
          }${cells(
            COST_COLUMNS,
            state,
            (id) =>
              ({
                item: `<b>${esc(x.category || x.description || 'Custo')}</b><small>${esc(x.description || '')}</small>`,
                supplier: `<b>${esc(x.vendor || supplierMap.get(String(x.supplierId))?.name || '—')}</b>`,
                context: `<b>${esc(fairMap.get(String(x.fairId))?.name || '—')}</b><small>${esc(projectMap.get(String(x.projectId))?.projectName || '')}</small>`,
                stage: canEdit
                  ? quickStatusSelectHtml({
                      scope: 'cost',
                      id: x.id,
                      value: x.costStage || 'Gasto',
                      options: ['Adjudicado', 'Gasto'],
                      esc,
                      locked: !!(x.invoiceId || x.invoiceNumber),
                      label: `Alterar estado do custo ${x.category || x.description || ''}`,
                    })
                  : `<span
          class="tag">${esc(x.costStage || 'Gasto')}</span>`,
                date: fmtDate(x.date),
                amount: `<strong>${euro(x.amount)}</strong>`,
                actions: canEdit
                  ? `<button
          class="btn"
          data-cost-edit="${esc(x.id)}">Editar</button>`
                  : '<span class="tag">Consulta</span>',
              })[id] || '',
          )}</div>`,
    )
    .join('');
  return head + (body || '<div class="empty">Sem custos.</div>');
}
