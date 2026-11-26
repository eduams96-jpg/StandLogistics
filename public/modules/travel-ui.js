import { createRenderWindow } from './render-window.js';
import { measureUi } from './ui-performance.js';
import { normalizeSearch, withSearch } from './search-index.js';
import { syncEntityAdjudicationCost } from './money/adjudication.js';
import { BAGGAGE_OPTIONS } from './travel-leg-groups.js';
import { confirmDelete } from './delete-confirm.js';
import { fairGroupBadges, datesText } from './area-overview/travel-block.js';
import { groupHeadHtml, handleGroupClick } from './area-overview/group-head.js';
import { __pl } from './fair-page/pl.js';
export function createTravelPage(ctx) {
  const {
    $,
    $$,
    loadUiModule,
    records,
    esc,
    TRAVEL_STATUSES,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    api,
    fmtDate,
    travelStatusNormalized,
    travelStatusClass,
    selectOptions,
    modal,
    validateDateRange,
    openFairDetail,
    closeModal,
    getUser,
    getCurrent,
  } = ctx;
  let closeMoreMenu = null;
  async function renderTravel(scope = null) {
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [
        { bulkActionBar, syncVisibleSelection, bindBulkSelection },
        { loadTableState, tableToolsHtml, bindTableTools, sortRows },
        { TRAVEL_COLUMNS, travelTable },
        workspace,
        overview,
      ] = await Promise.all([
        loadUiModule('bulkTable'),
        loadUiModule('tableTools'),
        loadUiModule('logisticsTables'),
        api('/ui/workspace/travel', opt),
        // Avisos por feira dos cabeçalhos de grupo; sem eles a lista continua a funcionar.
        Promise.resolve(api('/areas/overview', opt)).catch(() => ({ fairs: [] })),
      ]);
    if (scope && !scope.active()) return;
    const { travel: ts = [], fairs: fs = [], workers: ws = [], projects: ps = [] } = workspace,
      canEdit = getUser()?.role !== 'viewer',
      selected = new Set();
    const fm = new Map(fs.map((x) => [String(x.id), x])),
      wm = new Map(ws.map((x) => [String(x.id), x])),
      pm = new Map(ps.map((x) => [String(x.id), x]));
    for (const t of ts) {
      const ids = (t.workerIds || [t.workerId]).filter(Boolean);
      t._people = ids.map((id) => wm.get(String(id))?.name || '');
      t._statuses = ids.map((id) =>
        travelStatusNormalized((t.passengerStatus || {})[String(id)] || 'Por tratar'),
      );
      withSearch(t, t.type, t.company, t.ref, fm.get(String(t.fairId))?.name, t._people, t.from, t.to);
    }
    const tableState = loadTableState('travel', TRAVEL_COLUMNS, { sortKey: 'date', sortDir: 'asc' }),
      renderWindow = createRenderWindow({ size: 80, step: 80, perfLabel: 'travel:table' });
    let lastRows = [];
    const pendingCount = ts.filter((t) => t._statuses.some((s) => s === 'Por tratar')).length;
    const doneCount = ts.filter(
      (t) => t._statuses.length && t._statuses.every((s) => s !== 'Por tratar'),
    ).length;
    const idaCount = ts.filter((t) => /ida|partida/i.test(String(t.type || ''))).length;
    const voltaCount = ts.filter((t) => /volta|regresso|retorno/i.test(String(t.type || ''))).length;
    const carCount = ts.filter((t) =>
      /carro|rent|carrinha|viatura|aluguer/i.test(String(t.type || '')),
    ).length;
    const overviewFairs = (overview?.fairs || []).map((f) => ({ ...f, id: String(f.id) })),
      overviewById = new Map(overviewFairs.map((f) => [f.id, f])),
      overviewOrder = new Map(overviewFairs.map((f, i) => [f.id, i]));
    $('#view').innerHTML = `<div class="page-head travel-head"><div><h3>Viagens</h3>
        <p class="travel-summary" id="travelSummary">${__pl(ts.length, 'viagem', 'viagens')} · <button
          type="button" class="travel-summary-btn" data-travel-kpi="Por tratar">${pendingCount} por tratar</button> · <button
          type="button" class="travel-summary-btn" data-travel-kpi="__done__">${__pl(doneCount, 'confirmada', 'confirmadas')}</button></p></div>
        <div class="actions">${canEdit ? '<button class="btn primary" id="newTravel">+ Viagem</button>' : ''}<details
          class="travel-more" id="travelMore"><summary class="btn" aria-label="Mais ações" title="Mais ações">⋯</summary><div
          class="travel-more-pop" id="travelTableTools"></div></details></div></div>
      <div class="toolbar travel-toolbar"><input id="travelQ"
        placeholder="Pesquisar feira, pessoa, companhia, rota..."><select id="travelFair"><option
        value="">Todas as Feiras</option>${fs
          .map(
            (f) => `<option
        value="${esc(f.id)}">${esc(f.name)}</option>`,
          )
          .join('')}</select><select id="travelStatus"><option
        value="">Todos os estados</option><option value="__done__">Confirmadas / Emitidas</option>${TRAVEL_STATUSES.map((x) => `<option>${x}</option>`).join('')}</select>
        <span class="travel-type-legend" role="group" aria-label="Tipo">
        <button type="button" class="travel-chip-filter tone-all" data-travel-type-chip="">Todos</button>
        <button type="button" class="travel-chip-filter tone-ida" data-travel-type-chip="ida">✈️ Ida (${idaCount})</button>
        <button type="button" class="travel-chip-filter tone-volta" data-travel-type-chip="volta">🛬 Volta (${voltaCount})</button>
        <button type="button" class="travel-chip-filter tone-car" data-travel-type-chip="car">🚗 Carro (${carCount})</button></span>
        <span class="travel-view-switch" role="group" aria-label="Vista"><button type="button" data-travel-view="list">📋 Lista</button><button
          type="button" data-travel-view="people" title="Por feira: Ida, Volta e Hotel de cada pessoa">👥 Por pessoa</button></span>
        <button type="button" class="btn" id="travelClear">Limpar</button>
        </div>${canEdit ? '<div id="travelBulkHost"></div>' : ''}<div
        class="table travel-color-table" id="travelTable"></div><div id="travelWindow"></div>`;
    let typeKey = uiFilter('travelType', '');
    $('#travelQ').value = uiFilter('travelQ', '');
    $('#travelFair').value = uiFilter('travelFair', '');
    $('#travelStatus').value = uiFilter('travelStatus', '');
    const matchTypeKey = (t, tk) => {
      if (!tk) return true;
      const s = String(t.type || '');
      if (tk === 'ida') return /ida|partida/i.test(s);
      if (tk === 'volta') return /volta|regresso|retorno/i.test(s);
      if (tk === 'car') return /carro|rent|carrinha|viatura|aluguer/i.test(s);
      return true;
    };
    const filters = () => ({
        q: $('#travelQ').value,
        fair: $('#travelFair').value,
        type: typeKey,
        status: $('#travelStatus').value,
      }),
      setFilters = (f) => {
        $('#travelQ').value = f.q || '';
        $('#travelFair').value = f.fair || '';
        typeKey = f.type || '';
        $('#travelStatus').value = f.status || '';
      };
    let paint = () => {};
    // Lista agrupada por feira: cabeçalho com avisos + a tabela das viagens da feira (sem a coluna Feira no ecrã;
    // as exportações usam o estado completo e mantêm-na).
    const screenState = () => {
      const visible = (tableState.visible || []).filter((id) => id !== 'fair');
      return {
        ...tableState,
        visible: visible.some((id) => id !== 'actions') ? visible : [...visible, 'date'],
      };
    };
    const groupRank = (t) => overviewOrder.get(String(t.fairId || '')) ?? 1e6;
    const groupedTravelHtml = (rows, allRows, emptyFairs = []) => {
      const tableOpts = {
        projectInInfo: true,
        esc,
        fmtDate,
        fairMap: fm,
        workerMap: wm,
        projectMap: pm,
        statusNormalized: travelStatusNormalized,
        statusClass: travelStatusClass,
        state: screenState(),
        canEdit,
        selected,
      };
      if (!rows.length && !emptyFairs.length) return travelTable([], tableOpts);
      const groups = new Map();
      for (const f of emptyFairs) groups.set(f.id, []);
      for (const t of rows) {
        const key = String(t.fairId || '');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(t);
      }
      const counts = new Map();
      for (const t of allRows) {
        const k = String(t.fairId || '');
        counts.set(k, (counts.get(k) || 0) + 1);
      }
      const name = (key) => fm.get(key)?.name || 'Sem feira';
      const keys = [...groups.keys()].sort(
        (a, b) =>
          (overviewOrder.get(a) ?? 1e6) - (overviewOrder.get(b) ?? 1e6) ||
          name(a).localeCompare(name(b), 'pt'),
      );
      let headShown = false;
      return keys
        .map((key) => {
          const ov = overviewById.get(key),
            list = groups.get(key);
          const head = key
            ? groupHeadHtml({
                id: key,
                name: name(key),
                dates: ov ? datesText(ov.start, ov.end) : '',
                meta: [
                  ov ? __pl(Number(ov.people?.pessoas) || 0, 'pessoa', 'pessoas') : '',
                  __pl(counts.get(key) ?? list.length, 'viagem', 'viagens'),
                ]
                  .filter(Boolean)
                  .join(' · '),
                badges: ov ? fairGroupBadges(ov) : [],
                esc,
              })
            : '<div class="fair-group-head"><b class="fair-group-name">Sem feira</b></div>';
          const table = list.length ? travelTable(list, { ...tableOpts, hideHead: headShown }) : '';
          if (list.length) headShown = true;
          return `<section class="travel-group" data-travel-group="${esc(key)}">${head}${table}</section>`;
        })
        .join('');
    };
    const refreshTools = () => {
      const host = $('#travelTableTools');
      if (!host) return;
      host.innerHTML = tableToolsHtml({ tableKey: 'travel', columns: TRAVEL_COLUMNS, state: tableState });
      bindTableTools(host, {
        tableKey: 'travel',
        columns: TRAVEL_COLUMNS,
        state: tableState,
        getFilters: filters,
        setFilters,
        exportRoot: '#travelTable',
        exportHtml: () =>
          travelTable(lastRows, {
            esc,
            fmtDate,
            fairMap: fm,
            workerMap: wm,
            projectMap: pm,
            statusNormalized: travelStatusNormalized,
            statusClass: travelStatusClass,
            state: tableState,
            canEdit,
            selected,
          }),
        exportName: 'stand-logistics-viagens',
        onExport: (r) => toast(`${__pl(r.count, 'Viagem exportada', 'Viagens exportadas')}`),
        onChange: () => {
          paint();
          refreshTools();
        },
      });
    };
    const refreshBulk = () => {
      if (!canEdit) return;
      const host = $('#travelBulkHost');
      if (!host) return;
      host.innerHTML = bulkActionBar({
        count: selected.size,
        noun: 'Viagem',
        pluralNoun: 'Viagens',
        actions: [
          { id: 'pending', label: 'Por tratar' },
          { id: 'confirm', label: 'Confirmar' },
          { id: 'issued', label: 'Emitida', tone: 'primary' },
          { id: 'delete', label: 'Eliminar', tone: 'danger' },
        ],
      });
      host.querySelectorAll('[data-bulk-action]').forEach(
        (b) =>
          (b.onclick = async () => {
            if (!selected.size) return;
            const action = b.dataset.bulkAction;
            if (action === 'delete') {
              if (
                !(await confirmDelete(
                  api,
                  'travel',
                  [...selected],
                  `Eliminar ${__pl(selected.size, 'viagem', 'viagens')}?`,
                ))
              )
                return;
              for (const id of [...selected])
                await api('/records/travel/' + encodeURIComponent(id), { method: 'DELETE' });
              toast(`${__pl(selected.size, 'viagem eliminada', 'viagens eliminadas')}`);
              return renderTravel();
            }
            const status =
              action === 'issued' ? 'Emitida' : action === 'confirm' ? 'Confirmada' : 'Por tratar';
            for (const id of selected) {
              const old = ts.find((x) => String(x.id) === String(id));
              if (!old) continue;
              const ids = (old.workerIds || [old.workerId]).filter(Boolean),
                passengerStatus = { ...(old.passengerStatus || {}) };
              ids.forEach((wid) => (passengerStatus[String(wid)] = status));
              await api('/records/travel/' + encodeURIComponent(id), {
                method: 'PATCH',
                json: { passengerStatus },
              });
            }
            toast(`${__pl(selected.size, 'viagem atualizada', 'viagens atualizadas')} para ${status}`);
            renderTravel();
          }),
      );
    };
    let viewMode = uiFilter('travelView', 'list') === 'people' ? 'people' : 'list';
    let peopleData = null;
    const paintPeople = async () => {
      if (!peopleData) {
        $('#travelTable').innerHTML = '<div class="empty">A carregar…</div>';
        const [team, stays] = await Promise.all([records('fair_team'), records('accommodation')]);
        peopleData = { team, stays };
      }
      if (viewMode !== 'people') return;
      const { travelPersonMapHtml } = await import('./travel-person-map.js');
      $('#travelTable').innerHTML = travelPersonMapHtml({
        fairs: fs,
        travels: ts,
        team: peopleData.team,
        stays: peopleData.stays,
        workers: ws,
        fairId: $('#travelFair').value,
        esc,
        fmtDate,
      });
      $('#travelTable').onclick = async (e) => {
        const b = e.target.closest('[data-pm-open-fair]');
        if (!b) return;
        const { openFairAt } = await import('./area-overview/open-fair.js');
        openFairAt(ctx, b.dataset.pmOpenFair, { fase: 'preparar', seccao: 'fairSecStayTravel' });
      };
    };
    paint = () => {
      const q = normalizeSearch($('#travelQ').value),
        fid = $('#travelFair').value,
        tp = typeKey,
        st = $('#travelStatus').value;
      $$('[data-travel-view]').forEach((b) =>
        b.classList.toggle('active', b.dataset.travelView === viewMode),
      );
      for (const sel of ['#travelMore', '#travelWindow', '#travelBulkHost', '#travelStatus'])
        $(sel)?.classList.toggle('hidden', viewMode === 'people');
      if (viewMode === 'people') {
        setUiFilter('travelFair', fid);
        paintPeople().catch((e) => toast(e?.message || 'Erro ao carregar a vista por pessoa'));
        return;
      }
      setUiFilter('travelQ', $('#travelQ').value);
      setUiFilter('travelFair', fid);
      setUiFilter('travelType', tp);
      setUiFilter('travelStatus', st);
      $$('#travelSummary [data-travel-kpi]').forEach((b) =>
        b.classList.toggle('active', b.dataset.travelKpi === st),
      );
      $$('[data-travel-type-chip]').forEach((b) =>
        b.classList.toggle('active', (b.dataset.travelTypeChip || '') === tp),
      );
      let xs = ts.filter(
        (t) =>
          (!fid || String(t.fairId) === fid) &&
          matchTypeKey(t, tp) &&
          (!st ||
            (st === '__done__'
              ? t._statuses.length && t._statuses.every((s) => s !== 'Por tratar')
              : t._statuses.includes(st))) &&
          (!q || t._search.includes(q)),
      );
      syncVisibleSelection(
        selected,
        xs.map((x) => x.id),
      );
      xs = sortRows(xs, tableState, {
        date: (x) => `${x.date || ''}${x.time || ''}`,
        fair: (x) => fm.get(String(x.fairId))?.name || '',
        people: (x) => x._people.join(' '),
        status: (x) => x._statuses.join(' '),
        info: (x) => `${x.company || ''} ${x.ref || ''}`,
      });
      // Viagens da mesma feira ficam juntas (a janela de renderização corta a lista já agrupada).
      xs = xs
        .map((x, i) => [x, i])
        .sort((a, b) => groupRank(a[0]) - groupRank(b[0]) || a[1] - b[1])
        .map(([x]) => x);
      lastRows = xs;
      // Feiras com avisos mas sem viagens mostram-se como grupo vazio (só sem pesquisa/estado/tipo).
      const withRows = new Set(xs.map((x) => String(x.fairId || ''))),
        emptyFairs =
          q || st || tp ? [] : overviewFairs.filter((f) => (!fid || f.id === fid) && !withRows.has(f.id));
      const windowKey = JSON.stringify([
          q,
          fid,
          tp,
          st,
          tableState.sortKey,
          tableState.sortDir,
          (tableState.visible || []).join(','),
        ]),
        shown = renderWindow.slice(xs, windowKey);
      $('#travelTable').innerHTML = measureUi(
        'travel:table',
        () => groupedTravelHtml(shown, xs, emptyFairs),
        {
          rows: shown.length,
          total: xs.length,
        },
      );
      const windowHost = $('#travelWindow');
      if (windowHost) {
        windowHost.innerHTML = renderWindow.controlsHtml(xs.length, { label: 'viagens' });
        renderWindow.bind(windowHost, xs.length, paint);
      }
      if (canEdit) bindBulkSelection($('#travelTable'), selected, { onChange: refreshBulk });
      refreshBulk();
      const table = $('#travelTable');
      table.onclick = async (e) => {
        if (handleGroupClick(e, ctx)) return;
        const edit = e.target.closest('[data-travel-edit]'),
          del = e.target.closest('[data-travel-del]');
        if (edit) return editTravel(edit.dataset.travelEdit, fs, ws, ps);
        if (del && (await confirmDelete(api, 'travel', del.dataset.travelDel, 'Eliminar esta viagem?'))) {
          await api('/records/travel/' + encodeURIComponent(del.dataset.travelDel), { method: 'DELETE' });
          return renderTravel();
        }
      };
    };
    paintOnInput($('#travelQ'), paint);
    $('#travelFair').onchange = paint;
    $('#travelStatus').onchange = paint;
    $$('[data-travel-type-chip]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.travelTypeChip || '';
        typeKey = typeKey === k && k ? '' : k;
        viewMode = 'list';
        setUiFilter('travelView', 'list');
        paint();
      };
    });
    $$('[data-travel-view]').forEach((b) => {
      b.onclick = () => {
        viewMode = b.dataset.travelView;
        setUiFilter('travelView', viewMode);
        paint();
      };
    });
    if ($('#travelClear'))
      $('#travelClear').onclick = () => {
        setFilters({ q: '', fair: '', type: '', status: '' });
        paint();
      };
    $$('#travelSummary [data-travel-kpi]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.travelKpi || '';
        $('#travelStatus').value = $('#travelStatus').value === k ? '' : k;
        paint();
      };
    });
    if ($('#newTravel')) $('#newTravel').onclick = () => editTravel('', fs, ws, ps);
    // O menu «⋯» fecha ao clicar fora dele.
    if (closeMoreMenu) document.removeEventListener('click', closeMoreMenu);
    closeMoreMenu = (e) => {
      const m = $('#travelMore');
      if (!m) return document.removeEventListener('click', closeMoreMenu);
      if (m.open && !m.contains(e.target)) m.open = false;
    };
    document.addEventListener('click', closeMoreMenu);
    refreshTools();
    paint();
  }
  async function editTravel(id = '', fairs = [], workers = [], projects = []) {
    if (!fairs.length)
      [fairs, workers, projects] = await Promise.all([
        records('fair', { archived: 'all' }),
        records('worker', { archived: 'all' }),
        records('project', { archived: 'all' }),
      ]);
    const old = id
      ? (await api('/records/travel/' + encodeURIComponent(id))).item
      : { type: 'Voo Ida', workerIds: [], passengerStatus: {} };
    const chosen = new Set((old.workerIds || [old.workerId]).filter(Boolean).map(String));
    const initSt = old.status || 'Em Cotação';
    modal(`<div class="modal-head"><h3>${id ? 'Editar Viagem' : 'Nova Viagem'}</h3><button class="btn" data-close>Fechar</button></div><form id="travelForm" class="form">
      <label>Feira<select id="tFair" required>${selectOptions(fairs, old.fairId, (x) => x.name)}</select></label><label>Projeto<select id="tProject">${selectOptions(
        projects.filter((p) => !old.fairId || String(p.fairId) === String(old.fairId)),
        old.projectId,
        (x) => x.projectName || x.name,
        'Geral da Feira',
      )}</select></label><label>Tipo<select
        id="tType">${['Voo Ida', 'Voo Volta', 'Aluguer de Carro']
          .map(
            (x) => `<option
        ${x === old.type ? 'selected' : ''}>${x}</option>`,
          )
          .join('')}</select></label><label>Data<input
        id="tDate" type="date" value="${esc(old.date || '')}"></label><label>Hora Partida<input id="tTime"
        type="time" value="${esc(old.time || '')}"></label><label>Hora Chegada<input id="tArrivalTime"
        type="time" value="${esc(old.arrivalTime || '')}"></label><label>Voo<input id="tFlight"
        value="${esc(old.flightNumber || '')}" placeholder="TP432"></label><label>Companhia / Fornecedor<input id="tCompany"
        value="${esc(old.company || '')}"></label><label>Referência<input id="tRef"
        value="${esc(old.ref || '')}"></label><label>Origem<input id="tFrom"
        value="${esc(old.origin || old.from || '')}"></label><label>Escala<input id="tStop"
        value="${esc(old.stopover || '')}" placeholder="Opcional"></label><label>Destino<input id="tTo"
        value="${esc(old.destination || old.to || '')}"></label><label>Data fim<input id="tEnd" type="date"
        value="${esc(old.endDate || '')}"></label><label>Valor Total Viagem (€)<input id="tCost" type="number"
        step="0.01" min="0" value="${old.costAmount || ''}"
        placeholder="0.00"></label><label>Estado Comercial<select id="tStatus"><option value="Em Cotação"
        ${initSt !== 'Adjudicado' ? 'selected' : ''}>Em Cotação / Reserva</option><option value="Adjudicado"
        ${initSt === 'Adjudicado' ? 'selected' : ''}>✓ Adjudicado (Lançar em Custos)</option></select>
        </label><label class="full">Notas<textarea id="tNotes"
        rows="2">${esc(old.notes || '')}</textarea></label>
      <label class="full">Passageiros<div class="person-grid" id="travelPeople">${workers
        .filter((w) => !w.archived)
        .map((w) => {
          const st = travelStatusNormalized((old.passengerStatus || {})[String(w.id)] || 'Por tratar');
          const bag = (old.passengerBaggage || {})[String(w.id)] || '';
          return `<div class="person-pick"><label><input type="checkbox" value="${esc(w.id)}"
            ${chosen.has(String(w.id)) ? 'checked' : ''}> ${esc(w.name)}</label><select
            data-bag-for="${esc(w.id)}"><option value="">Mala...</option>${BAGGAGE_OPTIONS.map(
              (b) => `<option value="${esc(b)}" ${bag === b ? 'selected' : ''}>${esc(b)}</option>`,
            ).join('')}</select><select
            data-status-for="${esc(w.id)}">${TRAVEL_STATUSES.map(
              (x) => `<option
            ${st === x ? 'selected' : ''}>${x}</option>`,
            ).join('')}</select></div>`;
        })
        .join('')}</div></label>
      <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
    // Origem/Destino sugerem sítios já usados (só mudam se a pessoa escolher uma sugestão).
    let placesCache;
    const getPlaces = () =>
      (placesCache ||= Promise.resolve(api('/travel/places'))
        .then((r) => r?.places || [])
        .catch(() => []));
    import('./place-suggest.js').then((m) => {
      for (const sel of ['#tFrom', '#tTo']) {
        const input = $(sel);
        if (input) m.attachPlaceSuggest(input, getPlaces);
      }
    });
    const refillProjects = () => {
      $('#tProject').innerHTML = selectOptions(
        projects.filter((p) => String(p.fairId) === String($('#tFair').value)),
        old.projectId,
        (x) => x.projectName || x.name,
        'Geral da Feira',
      );
    };
    $('#tFair').onchange = refillProjects;
    $('#travelForm').onsubmit = async (e) => {
      e.preventDefault();
      const ids = $$('#travelPeople input[type=checkbox]:checked').map((x) => x.value),
        status = {},
        baggage = { ...(old.passengerBaggage || {}) };
      if (!validateDateRange($('#tDate').value, $('#tEnd').value, 'Viagem')) return;
      if (!ids.length && !confirm('Guardar a viagem sem passageiros?')) return;
      ids.forEach((wid) => {
        status[wid] = $(`[data-status-for="${CSS.escape(wid)}"]`).value;
        const bVal = $(`[data-bag-for="${CSS.escape(wid)}"]`)?.value || '';
        if (bVal) baggage[wid] = bVal;
        else delete baggage[wid];
      });
      const costAmount = Number($('#tCost').value || 0),
        commStatus = $('#tStatus').value,
        company = $('#tCompany').value.trim(),
        fairId = $('#tFair').value,
        type = $('#tType').value;
      if (commStatus === 'Adjudicado' && !(costAmount > 0))
        return toast('Indica o valor (€) para adjudicar e lançar em Custos.');
      if (commStatus === 'Adjudicado')
        for (const k in status) if (status[k] === 'Por tratar') status[k] = 'Emitida';
      const orig = $('#tFrom').value.trim();
      const dest = $('#tTo').value.trim();
      const data = {
        ...old,
        fairId,
        projectId: $('#tProject').value,
        type,
        date: $('#tDate').value,
        time: $('#tTime').value,
        arrivalTime: $('#tArrivalTime')?.value || '',
        flightNumber: $('#tFlight').value.trim(),
        endDate: $('#tEnd').value,
        company,
        ref: $('#tRef').value.trim(),
        from: orig,
        to: dest,
        origin: orig,
        destination: dest,
        stopover: $('#tStop').value.trim(),
        costAmount,
        status: commStatus,
        notes: $('#tNotes').value.trim(),
        workerIds: ids,
        passengerStatus: status,
        passengerBaggage: baggage,
      };
      let savedId = id;
      if (id) await api('/records/travel/' + encodeURIComponent(id), { method: 'PATCH', json: data });
      else {
        const res = await api('/records/travel', { method: 'POST', json: data });
        savedId = res?.item?.id || '';
      }
      if (fairId && savedId) {
        const costs = await records('cost', { fairId, archived: 'all' });
        await syncEntityAdjudicationCost({
          fairId,
          rubricKey: 'travel',
          entityType: 'travel',
          entityId: savedId,
          vendor: company,
          description: `Viagem ${type} (${company})`,
          amount: costAmount,
          isAdjudicated: commStatus === 'Adjudicado',
          costs,
          api,
        });
      }
      closeModal();
      toast(commStatus === 'Adjudicado' ? 'Viagem adjudicada e sincronizada em Custos' : 'Viagem guardada');
      if (getCurrent() === 'fairs' && data.fairId) openFairDetail(data.fairId);
      else renderTravel();
    };
  }
  return { renderTravel, editTravel };
}
