import { selectionCell, selectionHead } from './bulk-table.js';
import { visibleColumns, tableGrid } from './table-tools.js';
const safe = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;

export const FAIR_COLUMNS = [
  { id: 'fair', label: 'Feira', width: '1.25fr' },
  { id: 'location', label: 'Local', width: '.9fr' },
  { id: 'operation', label: 'Operação', width: '1.05fr' },
  { id: 'event', label: 'Feira', width: '.9fr' },
  { id: 'state', label: 'Estado', width: '.72fr' },
  { id: 'actions', label: 'Ações', width: '180px', sortable: false, configurable: false },
];
export const PROJECT_COLUMNS = [
  { id: 'project', label: 'Projeto', width: '1.25fr' },
  { id: 'fair', label: 'Feira', width: '1fr' },
  { id: 'client', label: 'Cliente', width: '1fr' },
  { id: 'stand', label: 'Stand', width: '.7fr' },
  { id: 'actions', label: 'Ações', width: '150px', sortable: false, configurable: false },
];
export const WORKER_COLUMNS = [
  { id: 'worker', label: 'Trabalhador', width: '1.45fr' },
  { id: 'link', label: 'Vínculo', width: '1.05fr' },
  { id: 'identity', label: 'Identificação', width: '1.2fr' },
  /* {id:'qualifications',label:'Qualificações',width:'1.05fr'}, */
  { id: 'nextFair', label: 'Próxima Feira', width: '1.2fr' },
  { id: 'actions', label: 'Ações', width: '150px', sortable: false, configurable: false },
];

const cellHtml = (columns, state, render) =>
  visibleColumns(columns, state)
    .map((c) => `<span data-col="${c.id}">${render(c.id)}</span>`)
    .join('');
const headerHtml = (columns, state) =>
  visibleColumns(columns, state)
    .map((c) => `<span>${c.label}</span>`)
    .join('');

export function fairListTable(
  items,
  { esc, fmtDate, fairBounds, fairActive, state, canEdit = true, selected = new Set() } = {},
) {
  const grid = tableGrid(FAIR_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head fair-list-row configurable ${canEdit ? 'has-select' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${headerHtml(FAIR_COLUMNS, state)}</div>`;
  const body = items
    .map((f) => {
      const b = fairBounds(f);
      return `<div
        class="row fair-list-row configurable ${canEdit ? 'has-select' : ''} ${!fairActive(f) ? 'row-muted' : ''}"
        style="grid-template-columns:${grid}">${canEdit ? selectionCell(f.id, { checked: selected.has(String(f.id)), label: `Selecionar ${esc(f.name || 'Feira')}` }) : ''}${cellHtml(
          FAIR_COLUMNS,
          state,
          (id) =>
            ({
              fair: `<b>${esc(f.name)}</b><small>${esc(f.venue || '')}</small>`,
              location: `<b>${esc(f.city || '—')}</b><small>${esc(f.country || '')}</small>`,
              operation: `${fmtDate(b.start)} → ${fmtDate(b.end)}`,
              event: f.eventStart ? `${fmtDate(f.eventStart)} → ${fmtDate(f.eventEnd || f.eventStart)}` : '—',
              state: `<span
        class="tag">${esc(f.state || '—')}</span>${f.isClosed ? '<small>Arquivada</small>' : ''}`,
              actions: `<button
        class="btn primary" data-open-fair="${esc(f.id)}">Abrir</button>${
          canEdit
            ? `<button class="btn"
        data-dup-fair="${esc(f.id)}">Duplicar</button><button class="btn"
        data-edit-fair="${esc(f.id)}">Editar</button>`
            : ''
        }`,
            })[id] || '',
        )}</div>`;
    })
    .join('');
  return head + (body || '<div class="empty">Sem Feiras.</div>');
}

export function projectListTable(items, { esc, fairMap, state, canEdit = true, selected = new Set() } = {}) {
  const grid = tableGrid(PROJECT_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head project-row configurable ${canEdit ? 'has-select' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${headerHtml(PROJECT_COLUMNS, state)}</div>`;
  const body = items
    .map(
      (x) =>
        `<div class="row project-row configurable ${canEdit ? 'has-select' : ''}"
          style="grid-template-columns:${grid}">${
            canEdit
              ? selectionCell(x.id, {
                  checked: selected.has(String(x.id)),
                  label: `Selecionar ${esc(x.projectName || x.name || 'Projeto')}`,
                })
              : ''
          }${cellHtml(
            PROJECT_COLUMNS,
            state,
            (id) =>
              ({
                project: `<b>${esc(x.projectName || x.name || 'Projeto')}</b>`,
                fair: `<button
          class="link-btn"
          data-project-fair="${esc(x.fairId)}">${esc(fairMap.get(String(x.fairId))?.name || '—')}</button>`,
                client: esc(x.client || '—'),
                stand: esc([x.hall, x.stand].filter(Boolean).join(' / ') || '—'),
                actions: canEdit
                  ? `<button
          class="btn" data-project-dup="${esc(x.id)}">Duplicar</button><button class="btn"
          data-project-edit="${esc(x.id)}">Editar</button><button class="btn danger"
          data-project-del="${esc(x.id)}">Eliminar</button>`
                  : '<span class="tag">Consulta</span>',
              })[id] || '',
          )}</div>`,
    )
    .join('');
  return (
    head + (body || '<div class="empty helpful">Sem projetos. Cria o primeiro Stand para começar.</div>')
  );
}

export function workerListTable(items, { esc, fmtDate, state, canEdit = true, selected = new Set() } = {}) {
  const grid = tableGrid(WORKER_COLUMNS, state, { select: canEdit });
  const head = `<div class="row head worker-row configurable ${canEdit ? 'has-select' : ''}"
    style="grid-template-columns:${grid}">${canEdit ? selectionHead({}) : ''}${headerHtml(WORKER_COLUMNS, state)}</div>`;
  const body = items
    .map(
      (w) =>
        `<div class="row worker-row configurable ${canEdit ? 'has-select' : ''}"
          style="grid-template-columns:${grid}">${canEdit ? selectionCell(w.id, { checked: selected.has(String(w.id)), label: `Selecionar ${esc(w.name || 'Trabalhador')}` }) : ''}${cellHtml(
            WORKER_COLUMNS,
            state,
            (id) =>
              ({
                worker: `<b>${esc(w.name || '')}</b><small>${esc(w.role || 'Sem função')} · ${esc(w.phone || w.email || '')}</small>`,
                link: `${esc(w.workerType || '—')}<small>${esc(w.company || '')}</small>`,
                identity:
                  `<span
          class="doc-dot ${w._overall}">` +
                  `</span>${w._overall === 'ok' ? 'Em dia' : w._overall === 'soon' ? 'A caducar' : w._overall === 'expired' ? 'Caducado' : 'Em falta'}<small>CC ${w._cc.label} ` +
                  `· Pass. ${w._pp.label}</small>`,
                qualifications:
                  `<span
          class="qualification-dot ${w._qual?.state || 'empty'}">` +
                  `</span>${__pl(w._qual?.skills?.length || 0, 'competência', 'competências')}<small>${__pl(w._qual?.certifications?.length || 0, 'certificação', 'certificações')}${
                    w._qual?.expired
                      ? ` ` + `· ${__pl(w._qual.expired, 'caducada', 'caducadas')}`
                      : w._qual?.soon
                        ? ` · ${w._qual.soon} a caducar`
                        : ''
                  }</small>`,
                nextFair: w._next
                  ? `<b>${esc(w._next.name)}</b><small>${fmtDate(w._next.eventStart)}</small>`
                  : '—',
                actions: `<button
          class="btn" data-worker-profile="${esc(w.id)}">Abrir</button>${
            canEdit
              ? `<button class="btn"
          data-worker-edit="${esc(w.id)}">Editar</button>`
              : ''
          }`,
              })[id] || '',
          )}</div>`,
    )
    .join('');
  return head + (body || '<div class="empty">Sem trabalhadores.</div>');
}

// Projetos agrupados por Feira (linhas finas, botão da planta quando existe)
export function projectGroupsHtml(
  items = [],
  {
    fmap = new Map(),
    planMap = new Map(),
    canEdit = true,
    selected = new Set(),
    esc = safe,
    fmtDate = (v) => v || '',
  } = {},
) {
  const row = (x) => {
    const plan = planMap.get(String(x.id));
    const place = [
      x.hall && !/^pav/i.test(x.hall) ? `Pav. ${x.hall}` : x.hall,
      x.stand && !/^stand/i.test(x.stand) ? `Stand ${x.stand}` : x.stand,
    ]
      .filter(Boolean)
      .join(' · ');
    return `<div
      class="project-row">${canEdit ? selectionCell(x.id, { checked: selected.has(String(x.id)), label: 'Selecionar projeto' }) : ''}<b
      class="project-name">🏗️ ${esc(x.projectName || x.name || 'Projeto')}</b><span
      class="project-client">${esc(x.client || '—')}</span><span
      class="project-place">${esc(place || '—')}</span><span class="project-actions">${
        plan
          ? `<button
      class="btn compact" data-project-plan="${esc(plan.id)}"
      title="${esc(plan.file_name || 'Planta')}">📐 Planta</button>`
          : '<span class="muted project-noplan">Sem planta</span>'
      }${
        canEdit
          ? `<button
      class="icon-btn" title="Editar" data-project-edit="${esc(x.id)}">✎</button><button class="icon-btn"
      title="Duplicar" data-project-dup="${esc(x.id)}">⧉</button><button class="icon-btn danger"
      title="Eliminar" data-project-del="${esc(x.id)}">×</button>`
          : ''
      }</span></div>`;
  };
  const groups = new Map();
  for (const x of items) {
    const k = String(x.fairId || '');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  }
  const start = (fx) => String(fx?.buildStart || fx?.eventStart || '9999');
  return (
    [...groups.entries()]
      .sort((a, b) => start(fmap.get(a[0])).localeCompare(start(fmap.get(b[0]))))
      .map(([k, list]) => {
        const fx = fmap.get(k);
        list.sort((a, b) =>
          String(a.projectName || a.name || '').localeCompare(String(b.projectName || b.name || ''), 'pt'),
        );
        return `<section class="card project-group"><div class="project-group-head">${
          fx
            ? `<button
          class="link-btn"
          data-project-fair="${esc(fx.id)}"><b>${esc(fx.name || 'Feira')}</b></button>` +
              `<small>${esc([fx.city, fx.venue].filter(Boolean).join(' · '))}${
                fx.eventStart
                  ? ` · ${fmtDate(fx.eventStart)} ` + `→ ${fmtDate(fx.eventEnd || fx.eventStart)}`
                  : ''
              }</small>`
            : '<b>Sem Feira associada</b>'
        }<span
          class="tag">${__pl(list.length, 'projeto', 'projetos')}</span>
          </div>${list.map(row).join('')}</section>`;
      })
      .join('') || '<div class="empty">Sem projetos com estes filtros.</div>'
  );
}
