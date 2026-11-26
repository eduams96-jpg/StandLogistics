import { selectionCell, selectionHead } from './bulk-table.js';
import { visibleColumns, tableGrid } from './table-tools.js';
const safe = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
import { __pl } from './fair-page/pl.js';

function fairStateTone(state = '') {
  const s = String(state || '').toLowerCase();
  if (/canc|anul/.test(s)) return 'bad';
  if (/concl|fech|arquiv/.test(s)) return 'closed';
  if (/adjudic|confirm|ativ|pront/.test(s)) return 'ok';
  if (/or[çc]|cota/.test(s)) return 'quote';
  if (/mont|curso|decorr/.test(s)) return 'live';
  if (/plane|prep/.test(s)) return 'plan';
  return 'neutral';
}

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

function fairCountdownChip(start, end, f) {
  if (!start || f?.isClosed || /concl|arquiv|cancel/i.test(String(f?.state || ''))) return '';
  const todayStr = new Date().toISOString().slice(0, 10);
  const s = String(start).slice(0, 10);
  const e = String(end || start).slice(0, 10);
  if (s <= todayStr && e >= todayStr) return '<small class="fair-op-pill live">A decorrer</small>';
  const diff = Math.round((new Date(s + 'T12:00:00Z') - new Date(todayStr + 'T12:00:00Z')) / 864e5);
  if (!Number.isFinite(diff) || diff < 0) return '';
  if (diff === 0) return '<small class="fair-op-pill soon">Arranca hoje</small>';
  if (diff <= 14) return `<small class="fair-op-pill soon">em ${__pl(diff, 'dia', 'dias')}</small>`;
  return `<small class="fair-op-pill">em ${__pl(diff, 'dia', 'dias')}</small>`;
}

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
              operation: `<span class="fair-op-dates">${fmtDate(b.start)} → ${fmtDate(b.end)}</span>${fairCountdownChip(
                b.start,
                b.end,
                f,
              )}`,
              event: f.eventStart ? `${fmtDate(f.eventStart)} → ${fmtDate(f.eventEnd || f.eventStart)}` : '—',
              state: `<span
        class="tag fair-state-pill tone-${fairStateTone(f.state)}">${esc(f.state || '—')}</span>${f.isClosed ? '<small>Arquivada</small>' : ''}`,
              actions: `<button
        class="btn primary" data-open-fair="${esc(f.id)}">Abrir</button>${
          canEdit
            ? `<button class="btn"
        data-dup-fair="${esc(f.id)}">Duplicar</button><button class="btn"
        data-edit-fair="${esc(f.id)}">Editar</button>${
          fairActive(f) ? '' : `<button class="btn danger" data-delete-fair="${esc(f.id)}">Eliminar</button>`
        }`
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
                client: x.client
                  ? `<button type="button" class="link-btn project-client-btn" data-project-client="${esc(x.client)}">👤 ${esc(x.client)}</button>`
                  : '—',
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

// KPIs clicáveis para Projetos
export function projectKpisHtml(
  projects = [],
  { planMap = new Map(), activePlanFilter = '', archivedCount = 0, activeStateFilter = 'active' } = {},
) {
  const total = projects.length;
  const withPlan = projects.filter((x) => planMap.has(String(x.id))).length;
  const withoutPlan = total - withPlan;
  const fairsCount = new Set(projects.map((x) => String(x.fairId || '')).filter(Boolean)).size;
  const cls = (k, base) => `kpi fairs-kpi-btn ${base}${activePlanFilter === k ? ' active' : ''}`;
  const showArchived = archivedCount > 0 || activeStateFilter === 'archived';
  return (
    `<div class="kpis ${showArchived ? 'project-kpis-5' : 'kpis4'} fairs-kpis project-kpis">` +
    `<button type="button" class="${cls('', 'kpi-active')}" data-project-kpi=""><span>${
      activeStateFilter === 'archived' ? 'Projetos arquivados' : 'Projetos visíveis'
    }</span><b>${total}</b></button>` +
    `<button type="button" class="${cls('with', 'kpi-course')}" data-project-kpi="with"><span>Com planta</span><b>${withPlan}</b></button>` +
    `<button type="button" class="${cls('without', 'kpi-prep')}" data-project-kpi="without"><span>Sem planta</span><b class="${withoutPlan ? 'warn' : ''}">${withoutPlan}</b></button>` +
    `<div class="kpi fairs-kpi-btn kpi-closed"><span>Feiras com stands</span><b>${fairsCount}</b></div>` +
    (showArchived
      ? `<button type="button" class="kpi fairs-kpi-btn kpi-closed${
          activeStateFilter === 'archived' ? ' active' : ''
        }" data-project-state-kpi="archived"><span>📥 Arquivados</span><b>${archivedCount}</b></button>`
      : '') +
    `</div>`
  );
}

export function projectEditModalHtml({
  id = '',
  fairs = [],
  old = {},
  atts = [],
  clientComboHtml = '',
  selectOptions,
  fairActive,
  esc = safe,
}) {
  return (
    `<div class="modal-head"><h3>${id ? 'Editar Projeto / Stand' : 'Novo Projeto / Stand'}</h3>` +
    `<button class="btn" data-close>Fechar</button></div><form id="editProjectForm" class="form">` +
    `<label class="full">Feira<select id="epFair" required>${selectOptions(
      fairs.filter((f) => fairActive(f) || String(f.id) === String(old.fairId)),
      old.fairId,
      (x) => x.name,
    )}</select></label>` +
    `<label class="full">Nome<input id="epName" value="${esc(old.projectName || old.name || '')}" required></label>` +
    `<label>Cliente${clientComboHtml || `<input id="epClient" value="${esc(old.client || '')}">`}</label>` +
    `<label>Pavilhão<input id="epHall" value="${esc(old.hall || '')}"></label>` +
    `<label>Stand<input id="epStand" value="${esc(old.stand || '')}"></label>` +
    `<label>Estado<select id="epArchived"><option value="0"${old.archived ? '' : ' selected'}>Ativo</option>` +
    `<option value="1"${old.archived ? ' selected' : ''}>Arquivado</option></select></label>` +
    `<label class="full">📐 Planta de Localização / Stand (PDF, Imagem)<input id="epPlanFile" type="file" ` +
    `accept=".pdf,.png,.jpg,.jpeg,.webp,.dwg">${
      atts.length
        ? `<div class="fls-attachments">${atts
            .map(
              (a) =>
                `<span class="plan-file">📄 ${esc(a.file_name)}` +
                `<button type="button" class="btn compact primary" data-ep-open="${esc(a.id)}">Abrir</button>` +
                `<button type="button" class="btn compact" data-ep-dl="${esc(a.id)}">Descarregar</button>` +
                `<button type="button" class="btn compact danger" data-ep-del="${esc(a.id)}">Remover</button></span>`,
            )
            .join('')}</div>`
        : ''
    }</label><label class="full">Notas<textarea id="epNotes" rows="2">${esc(old.notes || '')}</textarea></label>` +
    `<div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button>` +
    `<button class="btn primary">Guardar</button></div></form>`
  );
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
    const archTag = x.archived ? ' <span class="tag project-archived-tag">Arquivado</span>' : '';
    return `<div
      class="project-row${canEdit ? ' has-select' : ''}${x.archived ? ' is-archived' : ''}">${
        canEdit
          ? selectionCell(x.id, { checked: selected.has(String(x.id)), label: 'Selecionar projeto' })
          : ''
      }<b
      class="project-name">🏗️ ${esc(x.projectName || x.name || 'Projeto')}${archTag}</b><span
      class="project-client">${
        x.client
          ? `<button type="button" class="link-btn project-client-btn" data-project-client="${esc(
              x.client,
            )}" title="Abrir histórico de ${esc(x.client)}">👤 ${esc(x.client)}</button>`
          : '—'
      }</span><span
      class="project-place">${esc(place || '—')}</span><span class="project-actions">${
        plan
          ? `<button
      class="btn compact" data-project-plan="${esc(plan.id)}"
      title="${esc(plan.file_name || 'Planta')}">📐 Planta</button>`
          : '<span class="tag warn project-noplan">Sem planta</span>'
      }${
        canEdit
          ? `<button
      class="icon-btn" title="Editar" data-project-edit="${esc(x.id)}">✎</button><button class="icon-btn"
      title="Duplicar" data-project-dup="${esc(x.id)}">⧉</button><button class="icon-btn"
      title="${x.archived ? 'Reativar projeto' : 'Arquivar projeto'}"
      data-project-archive="${esc(x.id)}">${x.archived ? '↩' : '📥'}</button><button class="icon-btn danger"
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
          class="link-btn project-group-title"
          data-project-fair="${esc(fx.id)}"><b>${esc(fx.name || 'Feira')}</b></button>` +
              `<small class="project-group-meta">${esc([fx.city, fx.venue].filter(Boolean).join(' · '))}${
                fx.eventStart
                  ? ` · ${fmtDate(fx.eventStart)} ` + `→ ${fmtDate(fx.eventEnd || fx.eventStart)}`
                  : ''
              }</small>`
            : '<b class="project-group-title">Sem Feira associada</b>'
        }<span
          class="tag">${__pl(list.length, 'projeto', 'projetos')}</span>
          </div>${list.map(row).join('')}</section>`;
      })
      .join('') || '<div class="empty">Sem projetos com estes filtros.</div>'
  );
}
