import { openAttachment } from './form-ux.js';
import { guardFormSave } from './form-save.js';
import { fairActive } from './operational-runtime.js';
import { createRenderWindow } from './render-window.js';
import { measureUi } from './ui-performance.js';
import { normalizeSearch, withSearch } from './search-index.js';
import { askText } from './ask-dialog.js';
import { __pl } from './fair-page/pl.js';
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
      `<div class="page-head"><div><h3>Feiras</h3><p>Centro de entrada para toda a operação da Feira.</p>
        </div><div class="actions"><button class="btn" id="fairGanttBtn"
        title="Linha do tempo das Feiras">Linha do tempo</button><button class="btn" id="fairFleetTimelineTop"
        title="Cronograma Global de Frotas">Frotas</button><button class="btn" id="fairFieldDashboardTop"
        title="Painel do Encarregado de Terreno">👷 Terreno</button><button class="btn"
        id="fairViewModeBtn">${viewMode === 'kanban' ? '📋 Vista Lista' : '📌 Vista Kanban'}</button><button
        class="btn" id="fairArchiveShortcut">Arquivo (${closed.length})</button><button class="btn"
        id="fairTemplates">🧩 Modelos</button><button class="btn"
        id="fairFromTemplate">A partir de modelo</button>${canEdit ? '<button class="btn primary" id="newFair">+ Nova Feira</button>' : ''}</div>
        </div>
    <div class="kpis kpis4"><div class="kpi"><span>Ativas</span><b>${active.length}</b></div><div class="kpi">
      <span>Em preparação</span><b>${active.filter((x) => x.state === 'Em preparação').length}</b></div><div
      class="kpi"><span>Em curso</span><b>${active.filter((x) => x.state === 'Em curso').length}</b></div>
      <div class="kpi"><span>Arquivadas</span><b>${closed.length}</b></div></div>
    <div class="toolbar"><input id="fairQ" placeholder="Pesquisar Feira, cidade, país..."><select
      id="fairState"><option value="active">Ativas</option><option value="all">Todas</option><option
      value="closed">Concluídas</option>${unique(active.map((x) => x.state))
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
    $('#fairState').onchange = paint;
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
        edit = e.target.closest('[data-edit-fair]');
      if (open) return openFairDetail(open.dataset.openFair);
      if (dup) return duplicateFair(dup.dataset.dupFair);
      if (edit) return editFair(edit.dataset.editFair);
    };
    return xs;
  }

  async function editFair(id = '') {
    const [
      { staffingNeedsEditorHtml, bindStaffingNeedsEditor, readStaffingNeeds },
      {
        DEFAULT_VENUES,
        comboInputHtml,
        bindComboFields,
        rememberDynamicValue,
        renderFairScheduleSectionHtml,
        bindFairScheduleSection,
        readFairScheduleSection,
      },
    ] = await Promise.all([loadUiModule('staffingPlanning'), import('./fair-form-helpers.js')]);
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
    modal(`<div class="modal-head"><h3>${id ? 'Editar Feira' : 'Nova Feira'}</h3><button class="btn" data-close>Fechar</button></div><form id="fairForm" class="form fair-form">
    <label class="full">Nome<input id="fName" value="${esc(old.name || '')}" required></label>
    <label>País${comboInputHtml({ id: 'fCountry', category: 'countries', value: old.country || '', placeholder: 'Selecionar ou escrever país...', esc })}</label>
    <label>Cidade${comboInputHtml({ id: 'fCity', category: 'cities', value: old.city || '', placeholder: 'Selecionar ou escrever cidade...', esc })}</label>
    <label>Recinto${comboInputHtml({ id: 'fVenue', category: 'venues', value: old.venue || '', placeholder: 'Selecionar ou escrever recinto...', esc })}</label>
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
    bindComboFields(form, {
      onSelect: (cat, val) => {
        if (cat === 'venues') {
          const hit = DEFAULT_VENUES.find((v) => v.venue.toLowerCase() === val.toLowerCase());
          if (hit) {
            if (!$('#fCity').value) $('#fCity').value = hit.city;
            if (!$('#fCountry').value || ($('#fCountry').value === 'Portugal' && hit.country !== 'Portugal'))
              $('#fCountry').value = hit.country;
          }
        }
      },
    });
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
      const hitVenue = DEFAULT_VENUES.find((v) => v.venue.toLowerCase() === venue.toLowerCase());
      const data = {
        ...old,
        name: $('#fName').value.trim(),
        city,
        country,
        venue,
        address: old.address || hitVenue?.address || '',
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
      closeModal();
      toast('Feira guardada');
      if (again) return editFair();
      getCurrent() === 'setup' ? renderSetup() : renderFairs();
    };
    guardFormSave(form, toast);
  }

  async function editProject(id = '', fairId = '') {
    const [fairs, old, atts] = await Promise.all([
      records('fair', { archived: 'all' }),
      id
        ? api('/records/project/' + encodeURIComponent(id)).then((x) => x.item)
        : Promise.resolve({ fairId }),
      id
        ? api('/attachments?entityType=project&entityId=' + encodeURIComponent(id))
            .then((x) => x.items || [])
            .catch(() => [])
        : Promise.resolve([]),
    ]);
    modal(
      `<div class="modal-head"><h3>${id ? 'Editar Projeto / Stand' : 'Novo Projeto / Stand'}</h3><button
        class="btn" data-close>Fechar</button></div><form id="editProjectForm" class="form"><label
        class="full">Feira<select id="epFair" required>${selectOptions(
          fairs.filter((f) => fairActive(f) || String(f.id) === String(old.fairId)),
          old.fairId,
          (x) => x.name,
        )}</select></label><label class="full">Nome<input id="epName"
        value="${esc(old.projectName || old.name || '')}" required></label><label>Cliente<input id="epClient"
        value="${esc(old.client || '')}"></label><label>Pavilhão<input id="epHall"
        value="${esc(old.hall || '')}"></label><label>Stand<input id="epStand"
        value="${esc(old.stand || '')}"></label><label
        class="full">📐 Planta de Localização / Stand (PDF, Imagem)<input id="epPlanFile" type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.dwg">${
          atts.length
            ? `<div
        class="fls-attachments">${atts
          .map(
            (a) => `<span
        class="plan-file">📄 ${esc(a.file_name)}<button type="button" class="btn compact primary"
        data-ep-open="${esc(a.id)}">Abrir</button><button type="button" class="btn compact"
        data-ep-dl="${esc(a.id)}">Descarregar</button></span>`,
          )
          .join('')}</div>`
            : ''
        }</label><label
        class="full">Notas<textarea id="epNotes" rows="2">${esc(old.notes || '')}</textarea></label><div
        class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary">Guardar</button></div></form>`,
    );
    $$('[data-ep-dl]').forEach(
      (b) =>
        (b.onclick = () => downloadAuth('/attachments/' + encodeURIComponent(b.dataset.epDl) + '/download')),
    );
    $$('[data-ep-open]').forEach(
      (b) =>
        (b.onclick = () => openAuth('/attachments/' + encodeURIComponent(b.dataset.epOpen) + '/download')),
    );
    $('#editProjectForm').onsubmit = async (e) => {
      e.preventDefault();
      const data = {
        ...old,
        fairId: $('#epFair').value,
        projectName: $('#epName').value.trim(),
        client: $('#epClient').value.trim(),
        hall: $('#epHall').value.trim(),
        stand: $('#epStand').value.trim(),
        notes: $('#epNotes').value.trim(),
      };
      if (!data.fairId || !data.projectName) return toast('Feira e nome do Projeto são obrigatórios.');
      let savedId = id;
      if (id) await api('/records/project/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else {
        const res = await api('/records/project', { method: 'POST', json: data });
        savedId = res?.item?.id || '';
      }
      const file = $('#epPlanFile')?.files?.[0];
      if (file && savedId && uploadAttachment) {
        await uploadAttachment(file, {
          entityType: 'project',
          entityId: savedId,
          fairId: data.fairId,
          projectId: savedId,
          category: 'Planta do Stand',
        });
        await api('/records/project/' + encodeURIComponent(savedId), {
          method: 'PATCH',
          json: { ...data, hasPlanFile: true, planFileName: file.name },
        });
      }
      closeModal();
      toast(file ? 'Projeto e Planta guardados' : 'Projeto guardado');
      if (fairId || getCurrent() === 'fairs') openFairDetail(data.fairId);
      else renderProjects();
    };
  }

  async function duplicateProject(id) {
    const old = (await api('/records/project/' + encodeURIComponent(id))).item,
      name = await askText(
        'Nome do projeto duplicado:',
        `${old.projectName || old.name || 'Projeto'} · Cópia`,
      );
    if (!name) return;
    const data = { ...old, id: undefined, projectName: name };
    delete data.createdAt;
    delete data.updatedAt;
    await api('/records/project', { method: 'POST', json: data });
    toast('Projeto duplicado');
    renderProjects();
  }

  async function renderProjects(scope = null) {
    scope = setScope(scope);
    const [{ bulkActionBar, syncVisibleSelection, bindBulkSelection }, { projectGroupsHtml }] =
      await Promise.all([loadUiModule('bulkTable'), loadUiModule('listTables')]);
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [p, f, plans] = await Promise.all([
        records('project', { archived: 'all' }, opt),
        records('fair', { archived: 'all' }, opt),
        api('/attachments?entityType=project')
          .then((x) => x.items || [])
          .catch(() => []),
      ]);
    if (!pageActive(scope)) return;
    const fmap = new Map(f.map((x) => [String(x.id), x])),
      planMap = new Map();
    for (const a of plans) {
      const k = String(a.entity_id ?? a.entityId ?? '');
      if (k && !planMap.has(k)) planMap.set(k, a);
    }
    for (const x of p)
      withSearch(x, x.projectName || x.name, x.client, fmap.get(String(x.fairId))?.name, x.hall, x.stand);
    const selected = new Set(),
      canEdit = getUser()?.role !== 'viewer';
    $('#view').innerHTML = `<div class="page-head"><div><h3>Projetos / Stands</h3>
        <p>Agrupados por Feira. Abre a planta, edita ou duplica cada stand.</p></div></div><div
        class="toolbar project-toolbar"><input id="projectQ"
        placeholder="Pesquisar projeto, cliente, Feira..."><select id="projectFair"><option
        value="">Todas as Feiras</option>${f
          .map(
            (x) => `<option
        value="${esc(x.id)}">${esc(x.name)}</option>`,
          )
          .join(
            '',
          )}</select>${canEdit ? '<button class="btn primary" id="newProject">+ Projeto</button>' : ''}</div>${canEdit ? '<div id="projectBulkHost"></div>' : ''}<div
        id="projectGroups" class="project-groups"></div>`;
    $('#projectQ').value = uiFilter('projectQ', '');
    $('#projectFair').value = uiFilter('projectFair', '');
    const refreshBulk = () => {
      if (!canEdit) return;
      const host = $('#projectBulkHost');
      if (!host) return;
      host.innerHTML = bulkActionBar({
        count: selected.size,
        noun: 'Projeto',
        actions: [{ id: 'delete', label: 'Eliminar selecionados', tone: 'danger' }],
      });
      const btn = host.querySelector('[data-bulk-action="delete"]');
      if (btn)
        btn.onclick = async () => {
          if (
            !selected.size ||
            !confirm(
              `Eliminar ${__pl(selected.size, 'Projeto selecionado', 'Projetos selecionados')}? Os que tiverem registos associados serão mantidos.`,
            )
          )
            return;
          const r = await api('/projects/bulk-delete-safe', { method: 'POST', json: { ids: [...selected] } }),
            deleted = r.deleted?.length || 0,
            blocked = r.blocked?.length || 0;
          toast(
            `${__pl(deleted, 'Projeto eliminado', 'Projetos eliminados')}${blocked ? ` · ${__pl(blocked, 'mantido', 'mantidos')} por terem registos associados` : ''}`,
          );
          renderProjects(activeScope);
        };
    };
    const paint = () => {
      setUiFilter('projectQ', $('#projectQ').value);
      setUiFilter('projectFair', $('#projectFair').value);
      const q = normalizeSearch($('#projectQ').value),
        fid = $('#projectFair').value;
      const xs = p.filter((x) => (!fid || String(x.fairId) === fid) && (!q || x._search.includes(q)));
      syncVisibleSelection(
        selected,
        xs.map((x) => x.id),
      );
      $('#projectGroups').innerHTML = projectGroupsHtml(xs, {
        fmap,
        planMap,
        canEdit,
        selected,
        esc,
        fmtDate,
      });
      if (canEdit) bindBulkSelection($('#projectGroups'), selected, { onChange: refreshBulk });
      refreshBulk();
      $('#projectGroups').onclick = async (e) => {
        const plan = e.target.closest('[data-project-plan]'),
          edit = e.target.closest('[data-project-edit]'),
          dup = e.target.closest('[data-project-dup]'),
          del = e.target.closest('[data-project-del]'),
          fair = e.target.closest('[data-project-fair]');
        if (plan)
          return openAuth('/attachments/' + encodeURIComponent(plan.dataset.projectPlan) + '/download');
        if (edit) return editProject(edit.dataset.projectEdit);
        if (dup) return duplicateProject(dup.dataset.projectDup);
        if (del) {
          const id = del.dataset.projectDel;
          if (!confirm('Eliminar Projeto? Esta ação fica registada no histórico.')) return;
          const r = await api('/projects/bulk-delete-safe', { method: 'POST', json: { ids: [id] } }),
            blocked = r.blocked?.[0];
          if (blocked)
            return toast(
              `Não é possível eliminar: este Projeto tem ${__pl(blocked.dependencies, 'registo associado', 'registos associados')}.`,
            );
          toast('Projeto eliminado');
          return renderProjects(activeScope);
        }
        if (fair) {
          await go('fairs');
          return openFairDetail(fair.dataset.projectFair);
        }
      };
    };
    paintOnInput($('#projectQ'), paint);
    $('#projectFair').onchange = paint;
    if ($('#newProject')) $('#newProject').onclick = () => editProject();
    paint();
  }

  function newProject(fairs) {
    return editProject('', fairs?.[0]?.id || '');
  }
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
