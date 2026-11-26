import { openAttachment } from './form-ux.js';
import { guardFormSave } from './form-save.js';
import { fairActive } from './operational-runtime.js';
import { createRenderWindow } from './render-window.js';
import { measureUi } from './ui-performance.js';
import { normalizeSearch, withSearch } from './search-index.js';
import { __pl } from './fair-page/pl.js';
import { createProjectsView } from './projects-view.js';
export function createFairListPage(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    uiFilter,
    setUiFilter,
    unique,
    esc,
    paintOnInput,
    toast,
    api,
    chooseTemplateForFair,
    go,
    fmtDate,
    getAppConfig,
    modal,
    closeModal,
    validateFairSchedule,
    renderSetup,
    selectOptions,
    openFairDetail,
    duplicateFair,
    getUser,
    getCurrent,
    uploadAttachment,
    downloadAuth,
  } = ctx;
  const openAuth = (p) => openAttachment(p, { api, toast });
  const fairBounds = (f) => {
    const start = f?.anticipationStart || f?.buildStart || f?.eventStart || '',
      end = f?.dismantleEnd || f?.dismantleStart || f?.eventEnd || f?.eventStart || start;
    return { start, end };
  };
  let activeScope = null;
  const setScope = (scope) => {
    if (scope && scope !== activeScope) {
      activeScope = scope;
      scope.onCleanup?.(() => {
        if (activeScope === scope) activeScope = null;
      });
    }
    return scope || activeScope;
  };
  const pageActive = (scope) => !scope || scope.active();
  async function renderFairs(scope = null) {
    scope = setScope(scope);
    const [
      { bulkActionBar, syncVisibleSelection, bindBulkSelection },
      { FAIR_COLUMNS, fairListTable },
      { loadTableState, tableToolsHtml, bindTableTools, sortRows },
    ] = await Promise.all([
      loadUiModule('bulkTable'),
      loadUiModule('listTables'),
      loadUiModule('tableTools'),
    ]);
    const tableUi = {
      syncVisibleSelection,
      bindBulkSelection,
      FAIR_COLUMNS,
      fairListTable,
      loadTableState,
      sortRows,
    };
    const items = (await records('fair', { archived: 'all' }, scope?.signal ? { signal: scope.signal } : {}))
      .map((f) => withSearch(f, f.name, f.city, f.country, f.venue, f.state))
      .sort((a, b) =>
        String(b.eventStart || b.buildStart || '').localeCompare(String(a.eventStart || a.buildStart || '')),
      );
    if (!pageActive(scope)) return;
    const active = items.filter((f) => fairActive(f)),
      closed = items.filter((f) => !fairActive(f)),
      selected = new Set(),
      canEdit = getUser()?.role !== 'viewer',
      tableState = loadTableState('fairs', FAIR_COLUMNS, { sortKey: 'operation', sortDir: 'desc' }),
      renderWindow = createRenderWindow({ size: 80, step: 80, perfLabel: 'fairs:table' });
    let lastRows = [];
    let viewMode = uiFilter('fairListMode', 'list');
    $('#view').innerHTML =
      `<div class="page-head"><div><h3>Feiras</h3><p>Centro de comando de feiras, stands, equipas e logística.</p>` +
      `</div><div class="actions"><button class="btn" id="fairViewModeBtn">${
        viewMode === 'kanban' ? '📋 Vista Lista' : '📌 Vista Kanban'
      }</button>${canEdit ? '<button class="btn primary" id="newFair">+ Nova Feira</button>' : ''}</div></div>` +
      `<div class="kpis kpis4 fairs-kpis">` +
      `<button type="button" class="kpi fairs-kpi-btn kpi-active" data-fair-kpi="active"><span>Ativas</span><b>${active.length}</b></button>` +
      `<button type="button" class="kpi fairs-kpi-btn kpi-prep" data-fair-kpi="Em preparação"><span>Em preparação</span><b>${
        active.filter((x) => x.state === 'Em preparação').length
      }</b></button>` +
      `<button type="button" class="kpi fairs-kpi-btn kpi-course" data-fair-kpi="Em curso"><span>Em curso</span><b>${
        active.filter((x) => x.state === 'Em curso').length
      }</b></button>` +
      `<button type="button" class="kpi fairs-kpi-btn kpi-closed" data-fair-kpi="closed"><span>Arquivadas</span><b>${closed.length}</b></button></div>` +
      `<div class="fairs-shortcuts-bar">` +
      `<div class="fairs-shortcut-group"><span class="fairs-shortcut-label">Vistas</span>` +
      `<button class="btn compact" id="fairGanttBtn" title="Linha do tempo das Feiras">📅 Linha do tempo</button>` +
      `<button class="btn compact" id="fairFleetTimelineTop" title="Cronograma Global de Frotas">🚛 Frotas</button>` +
      `<button class="btn compact" id="fairFieldDashboardTop" title="Painel do Encarregado de Terreno">👷 Terreno</button></div>` +
      `<div class="fairs-shortcut-group"><span class="fairs-shortcut-label">Modelos &amp; Arquivo</span>` +
      `<button class="btn compact" id="fairTemplates">🧩 Modelos</button>` +
      `<button class="btn compact" id="fairFromTemplate">A partir de modelo</button>` +
      `<button class="btn compact" id="fairArchiveShortcut">🗄️ Arquivo (${closed.length})</button></div></div>` +
      `<div class="toolbar"><input id="fairQ" placeholder="Pesquisar Feira, cidade, país..."><select id="fairState">` +
      `<option value="active">Ativas</option><option value="all">Todas</option><option value="closed">Concluídas</option>${unique(
        active.map((x) => x.state),
      )
        .filter(Boolean)
        .map((x) => `<option value="${esc(x)}">${esc(x)}</option>`)
        .join(
          '',
        )}</select></div><div id="fairTableTools"></div>${canEdit ? '<div id="fairBulkHost"></div>' : ''}<div class="table" id="fairTable"></div><div id="fairWindow"></div>`;
    $('#fairQ').value = uiFilter('fairQ', '');
    $('#fairState').value = uiFilter('fairState', 'active');
    const filters = () => ({ q: $('#fairQ').value, state: $('#fairState').value }),
      setFilters = (f) => {
        $('#fairQ').value = f.q || '';
        $('#fairState').value = f.state || 'active';
      };
    let paint = () => {};
    const refreshTools = () => {
      const host = $('#fairTableTools');
      if (!host) return;
      if (viewMode === 'kanban') {
        host.innerHTML = '';
        return;
      }
      host.innerHTML = tableToolsHtml({ tableKey: 'fairs', columns: FAIR_COLUMNS, state: tableState });
      bindTableTools(host, {
        tableKey: 'fairs',
        columns: FAIR_COLUMNS,
        state: tableState,
        getFilters: filters,
        setFilters,
        exportRoot: '#fairTable',
        exportHtml: () =>
          fairListTable(lastRows, {
            esc,
            fmtDate,
            fairBounds,
            fairActive,
            state: tableState,
            canEdit,
            selected,
          }),
        exportName: 'stand-logistics-feiras',
        onExport: (r) => toast(`${__pl(r.count, 'Feira exportada', 'Feiras exportadas')}`),
        onChange: () => {
          paint();
          refreshTools();
        },
      });
    };
    const refreshBulk = () => {
      if (!canEdit) return;
      const host = $('#fairBulkHost');
      if (!host) return;
      if (viewMode === 'kanban') {
        host.innerHTML = '';
        return;
      }
      host.innerHTML = bulkActionBar({
        count: selected.size,
        noun: 'Feira',
        actions: [
          { id: 'prep', label: 'Em preparação' },
          { id: 'course', label: 'Em curso' },
          { id: 'complete', label: 'Concluir', tone: 'primary' },
        ],
      });
      host.querySelectorAll('[data-bulk-action]').forEach(
        (b) =>
          (b.onclick = async () => {
            if (!selected.size) return;
            const states = { prep: 'Em preparação', course: 'Em curso', complete: 'Concluída' },
              state = states[b.dataset.bulkAction];
            if (!state) return;
            if (!confirm(`Alterar ${__pl(selected.size, 'Feira', 'Feiras')} para “${state}”?`)) return;
            for (const id of selected) {
              const old = items.find((x) => String(x.id) === String(id));
              if (old)
                await api('/records/fair/' + encodeURIComponent(id), {
                  method: 'PATCH',
                  json: { state, isClosed: state === 'Concluída' ? old.isClosed || false : false },
                });
            }
            toast(`${__pl(selected.size, 'Feira atualizada', 'Feiras atualizadas')}`);
            renderFairs();
          }),
      );
    };
    paint = async () => {
      setUiFilter('fairQ', $('#fairQ').value);
      setUiFilter('fairState', $('#fairState').value);
      if (viewMode === 'kanban') {
        const [kb, projs, tm] = await Promise.all([
          import('./fair-kanban.js'),
          records('project', { archived: 'all' }),
          records('fair_team', { archived: 'all' }),
        ]);
        const q = normalizeSearch($('#fairQ').value),
          st = $('#fairState').value,
          filtered = items.filter(
            (f) =>
              (st === 'all' ||
                (st === 'active' && fairActive(f)) ||
                (st === 'closed' && !fairActive(f)) ||
                f.state === st) &&
              (!q || f._search.includes(q)),
          );
        const cols = kb.buildFairKanbanColumns(filtered, { projects: projs, team: tm });
        $('#fairTable').innerHTML = kb.renderFairKanbanHtml(cols, { esc, fmtDate, canEdit });
        if ($('#fairWindow')) $('#fairWindow').innerHTML = '';
        kb.bindFairKanbanEvents($('#fairTable'), {
          items,
          api,
          toast,
          openFairDetail,
          onRefresh: () => renderFairs(scope),
        });
        return;
      }
      lastRows = paintFairs(items, $('#fairQ').value, $('#fairState').value, {
        selected,
        canEdit,
        onSelectionChange: refreshBulk,
        tableState,
        tableUi,
        renderWindow,
        onMore: paint,
      });
      refreshBulk();
    };
    if ($('#fairGanttBtn'))
      $('#fairGanttBtn').onclick = async () => {
        const m = await import('./fair-timeline.js');
        m.openFairTimelineModal(active, { modal, closeModal, esc, fmtDate, openFairDetail });
      };
    if ($('#fairFleetTimelineTop')) $('#fairFleetTimelineTop').onclick = () => go('fleet');
    if ($('#fairFieldDashboardTop'))
      $('#fairFieldDashboardTop').onclick = async () => {
        const m = await import('./field-lead-dashboard.js');
        m.openFieldLeadFromHeader(ctx);
      };
    if ($('#fairViewModeBtn'))
      $('#fairViewModeBtn').onclick = () => {
        viewMode = viewMode === 'kanban' ? 'list' : 'kanban';
        setUiFilter('fairListMode', viewMode);
        $('#fairViewModeBtn').textContent = viewMode === 'kanban' ? '📋 Vista Lista' : '📌 Vista Kanban';
        refreshTools();
        refreshBulk();
        paint();
      };
    if ($('#newFair')) $('#newFair').onclick = () => editFair();
    $('#fairFromTemplate').onclick = () => chooseTemplateForFair();
    $('#fairTemplates').onclick = () => go('templates');
    $('#fairArchiveShortcut').onclick = () => go('archive');
    paintOnInput($('#fairQ'), paint);
    const syncFairKpis = () => {
      const cur = $('#fairState').value;
      $$('[data-fair-kpi]').forEach((b) => b.classList.toggle('active', b.dataset.fairKpi === cur));
    };
    $('#fairState').onchange = () => {
      syncFairKpis();
      paint();
    };
    $$('[data-fair-kpi]').forEach(
      (b) =>
        (b.onclick = () => {
          const val = b.dataset.fairKpi;
          const sel = $('#fairState');
          const hasOpt = [...sel.options].some((o) => o.value === val);
          sel.value = hasOpt ? val : 'active';
          syncFairKpis();
          paint();
        }),
    );
    syncFairKpis();
    refreshTools();
    paint();
  }

  function paintFairs(
    items,
    q = '',
    state = 'active',
    {
      selected = new Set(),
      canEdit = true,
      onSelectionChange = () => {},
      tableState,
      tableUi,
      renderWindow = null,
      onMore = () => {},
    } = {},
  ) {
    const { syncVisibleSelection, bindBulkSelection, FAIR_COLUMNS, fairListTable, loadTableState, sortRows } =
      tableUi || {};
    tableState =
      tableState || loadTableState('fairs', FAIR_COLUMNS, { sortKey: 'operation', sortDir: 'desc' });
    q = normalizeSearch(q);
    let xs = items.filter(
      (f) =>
        (state === 'all' ||
          (state === 'active' && fairActive(f)) ||
          (state === 'closed' && !fairActive(f)) ||
          f.state === state) &&
        (!q || f._search.includes(q)),
    );
    syncVisibleSelection(
      selected,
      xs.map((x) => x.id),
    );
    xs = sortRows(xs, tableState, {
      fair: (x) => x.name || '',
      location: (x) => `${x.city || ''} ${x.country || ''}`,
      operation: (x) => fairBounds(x).start || '',
      event: (x) => x.eventStart || '',
      state: (x) => x.state || '',
    });
    const key = JSON.stringify([
        q,
        state,
        tableState.sortKey,
        tableState.sortDir,
        (tableState.visible || []).join(','),
      ]),
      shown = renderWindow ? renderWindow.slice(xs, key) : xs;
    $('#fairTable').innerHTML = measureUi(
      'fairs:table',
      () =>
        fairListTable(shown, { esc, fmtDate, fairBounds, fairActive, state: tableState, canEdit, selected }),
      { rows: shown.length, total: xs.length },
    );
    const host = $('#fairWindow');
    if (host && renderWindow) {
      host.innerHTML = renderWindow.controlsHtml(xs.length, { label: 'feiras' });
      renderWindow.bind(host, xs.length, onMore);
    }
    if (canEdit) bindBulkSelection($('#fairTable'), selected, { onChange: onSelectionChange });
    const table = $('#fairTable');
    table.onclick = (e) => {
      const open = e.target.closest('[data-open-fair]'),
        dup = e.target.closest('[data-dup-fair]'),
        edit = e.target.closest('[data-edit-fair]'),
        del = e.target.closest('[data-delete-fair]');
      if (del) return deleteFair(items.find((x) => String(x.id) === del.dataset.deleteFair));
      if (open) return openFairDetail(open.dataset.openFair);
      if (dup) return duplicateFair(dup.dataset.dupFair);
      if (edit) return editFair(edit.dataset.editFair);
    };
    return xs;
  }

  async function deleteFair(fair) {
    if (!fair) return;
    const { deleteFairFlow } = await import('./fair-delete-ui.js');
    if (await deleteFairFlow(fair, { api, toast })) renderFairs();
  }

  async function editFair(id = '') {
    const [
      { staffingNeedsEditorHtml, bindStaffingNeedsEditor, readStaffingNeeds },
      {
        comboInputHtml,
        bindComboFields,
        rememberDynamicValue,
        renderFairScheduleSectionHtml,
        bindFairScheduleSection,
        readFairScheduleSection,
      },
      { loadVenueCatalog, upsertVenueCatalogEntry },
      allFairs,
    ] = await Promise.all([
      loadUiModule('staffingPlanning'),
      import('./fair-form-helpers.js'),
      import('./venue-catalog.js'),
      records('fair', { archived: 'all' }),
    ]);
    const catalog = await loadVenueCatalog(api, allFairs);
    const cfg = await getAppConfig().catch(() => null);
    const old = id
      ? (await api('/records/fair/' + encodeURIComponent(id))).item
      : { state: 'Em Orçamentação', isClosed: false, country: cfg?.country || 'Portugal' };
    const phaseValue = (date, time) =>
      date
        ? time
          ? `${date}T${time}`
          : date
        : ''; /* fAntStartDate fAntStartTime fBuildStartDate fBuildStartTime fEventStartDate fEventStartTime fDisStartDate fDisStartTime type="time" */
    const coCombo = comboInputHtml({
      id: 'fCountry',
      category: 'countries',
      value: old.country || '',
      extraValues: catalog.countries(),
      placeholder: 'Selecionar ou escrever país...',
      esc,
    });
    const ciCombo = comboInputHtml({
      id: 'fCity',
      category: 'cities',
      value: old.city || '',
      extraValues: catalog.citiesFor(old.country || ''),
      placeholder: 'Selecionar ou escrever cidade...',
      esc,
    });
    const veCombo = comboInputHtml({
      id: 'fVenue',
      category: 'venues',
      value: old.venue || '',
      extraValues: catalog.venuesFor(old.country || '', old.city || ''),
      placeholder: 'Selecionar ou escrever recinto...',
      esc,
    });
    modal(`<div class="modal-head"><h3>${id ? 'Editar Feira' : 'Nova Feira'}</h3><button class="btn" data-close>Fechar</button></div><form id="fairForm" class="form fair-form" autocomplete="off">
    <label class="full">Nome<input id="fName" value="${esc(old.name || '')}" required></label>
    <label>País${coCombo}</label>
    <label>Cidade${ciCombo}</label>
    <label>Recinto${veCombo}</label>
    <label class="full">Morada do Recinto<input id="fAddress" value="${esc(old.address || '')}" placeholder="Rua, n.º, código postal, cidade..."></label>
    <label>Estado<select
      id="fState">${['Em Orçamentação', 'Adjudicado', 'Em preparação', 'Em curso', 'Concluída']
        .map(
          (x) => `<option
      ${x === old.state ? 'selected' : ''}>${x}</option>`,
        )
        .join('')}</select></label>
    ${renderFairScheduleSectionHtml(old, esc)}
    <label
      class="full"><span>Necessidades planeadas da equipa</span>${staffingNeedsEditorHtml(old.staffingNeeds, { esc, simple: true })}</label><label
      class="full">Notas<textarea id="fNotes" rows="3">${esc(old.notes || '')}</textarea></label>
    <div class="modal-actions full"><button type="button" class="btn"
      data-close>Cancelar</button>${!id ? '<button class="btn" data-again="1">Guardar + nova</button>' : ''}<button
      class="btn primary">Guardar</button></div></form>`);
    const form = $('#fairForm');
    const refreshDependentDatalists = () => {
      const co = $('#fCountry')?.value || '';
      const ci = $('#fCity')?.value || '';
      const dlCity = form.querySelector('[data-combo-field="cities"] datalist');
      if (dlCity) {
        dlCity.innerHTML = catalog
          .citiesFor(co)
          .map((x) => `<option value="${esc(x)}"></option>`)
          .join('');
      }
      const dlVenue = form.querySelector('[data-combo-field="venues"] datalist');
      if (dlVenue) {
        dlVenue.innerHTML = catalog
          .venuesFor(co, ci)
          .map((x) => `<option value="${esc(x)}"></option>`)
          .join('');
      }
    };
    bindComboFields(form, {
      getItems: (cat) => {
        if (cat === 'countries') return catalog.countries();
        if (cat === 'cities') return catalog.citiesFor($('#fCountry')?.value || '');
        if (cat === 'venues') return catalog.venuesFor($('#fCountry')?.value || '', $('#fCity')?.value || '');
        return [];
      },
      onSelect: (cat, val) => {
        if (cat === 'countries' || cat === 'cities') refreshDependentDatalists();
        if (cat === 'venues') {
          const hit = catalog.findVenue(val, $('#fCity')?.value || '', $('#fCountry')?.value || '');
          if (hit) {
            if (hit.city && (!$('#fCity').value || cat === 'venues')) $('#fCity').value = hit.city;
            if (hit.country) $('#fCountry').value = hit.country;
            if (
              hit.address &&
              $('#fAddress') &&
              (!$('#fAddress').value || $('#fAddress').dataset.auto === '1')
            ) {
              $('#fAddress').value = hit.address;
              $('#fAddress').dataset.auto = '1';
            }
            refreshDependentDatalists();
          }
        }
      },
    });
    $('#fCountry')?.addEventListener('change', refreshDependentDatalists);
    $('#fCity')?.addEventListener('change', refreshDependentDatalists);
    if ($('#fAddress')) {
      $('#fAddress').addEventListener('input', () => {
        $('#fAddress').dataset.auto = '0';
      });
    }
    bindFairScheduleSection(form);
    bindStaffingNeedsEditor(form);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const again = e.submitter?.dataset.again === '1';
      const state = $('#fState').value,
        sched = readFairScheduleSection(form, phaseValue),
        city = $('#fCity').value.trim(),
        country = $('#fCountry').value.trim(),
        venue = $('#fVenue').value.trim();
      rememberDynamicValue('cities', city);
      rememberDynamicValue('countries', country);
      rememberDynamicValue('venues', venue);
      const hitVenue = catalog.findVenue(venue, city, country);
      const data = {
        ...old,
        name: $('#fName').value.trim(),
        city,
        country,
        venue,
        address: $('#fAddress')?.value.trim() || hitVenue?.address || '',
        state,
        ...sched,
        staffingNeeds: readStaffingNeeds(form),
        notes: $('#fNotes').value.trim(),
        isClosed: state === 'Concluída' ? old.isClosed || false : false,
      };
      if (!data.name) return toast('Indica o nome da Feira.');
      if (!validateFairSchedule(data)) return;
      if (id) await api('/records/fair/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else await api('/records/fair', { method: 'POST', json: data });
      if (venue) {
        await upsertVenueCatalogEntry(
          api,
          { country, city, venue, address: data.address },
          catalog.entries,
        ).catch(() => {});
      }
      closeModal();
      toast('Feira guardada');
      if (again) return editFair();
      getCurrent() === 'setup' ? renderSetup() : renderFairs();
    };
    guardFormSave(form, toast);
  }

  const projectsView = createProjectsView({
    ...ctx,
    openAuth,
    fairActive,
    setScope,
    pageActive,
    getActiveScope: () => activeScope,
  });
  const { editProject, renderProjects, newProject } = projectsView;
  return {
    renderFairs,
    editFair,
    editProject,
    renderProjects,
    newProject,
    dispose() {
      activeScope = null;
    },
  };
}
