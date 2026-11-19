import { createRenderWindow } from './render-window.js';
import { measureUi } from './ui-performance.js';
import { normalizeSearch, withSearch } from './search-index.js';
import { syncEntityAdjudicationCost } from './money/adjudication.js';
import { renderTravelOverview, travelHead } from './area-overview/travel-block.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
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
  async function renderTravel(scope = null) {
    const opt = scope?.signal ? { signal: scope.signal } : {},
      [
        { bulkActionBar, syncVisibleSelection, bindBulkSelection },
        { loadTableState, tableToolsHtml, bindTableTools, sortRows },
        { TRAVEL_COLUMNS, travelTable },
        workspace,
      ] = await Promise.all([
        loadUiModule('bulkTable'),
        loadUiModule('tableTools'),
        loadUiModule('logisticsTables'),
        api('/ui/workspace/travel', opt),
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
    $('#view').innerHTML = `${travelHead(canEdit)}<div class="toolbar"><input id="travelQ"
        placeholder="Pesquisar Feira, pessoa, companhia..."><select id="travelFair"><option
        value="">Todas as Feiras</option>${fs
          .map(
            (f) => `<option
        value="${esc(f.id)}">${esc(f.name)}</option>`,
          )
          .join('')}</select><select id="travelStatus"><option
        value="">Todos os estados</option>${TRAVEL_STATUSES.map((x) => `<option>${x}</option>`).join('')}</select>
        </div><div id="travelTableTools"></div>${canEdit ? '<div id="travelBulkHost"></div>' : ''}<div
        class="table" id="travelTable"></div><div id="travelWindow"></div>`;
    $('#travelQ').value = uiFilter('travelQ', '');
    $('#travelFair').value = uiFilter('travelFair', '');
    $('#travelStatus').value = uiFilter('travelStatus', '');
    const filters = () => ({
        q: $('#travelQ').value,
        fair: $('#travelFair').value,
        status: $('#travelStatus').value,
      }),
      setFilters = (f) => {
        $('#travelQ').value = f.q || '';
        $('#travelFair').value = f.fair || '';
        $('#travelStatus').value = f.status || '';
      };
    let paint = () => {};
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
              if (!confirm(`Eliminar ${__pl(selected.size, 'viagem', 'viagens')}?`)) return;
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
    paint = () => {
      const q = normalizeSearch($('#travelQ').value),
        fid = $('#travelFair').value,
        st = $('#travelStatus').value;
      setUiFilter('travelQ', $('#travelQ').value);
      setUiFilter('travelFair', fid);
      setUiFilter('travelStatus', st);
      let xs = ts.filter(
        (t) =>
          (!fid || String(t.fairId) === fid) &&
          (!st || t._statuses.includes(st)) &&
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
      lastRows = xs;
      const windowKey = JSON.stringify([
          q,
          fid,
          st,
          tableState.sortKey,
          tableState.sortDir,
          (tableState.visible || []).join(','),
        ]),
        shown = renderWindow.slice(xs, windowKey);
      $('#travelTable').innerHTML = measureUi(
        'travel:table',
        () =>
          travelTable(shown, {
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
        { rows: shown.length, total: xs.length },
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
        const edit = e.target.closest('[data-travel-edit]'),
          del = e.target.closest('[data-travel-del]');
        if (edit) return editTravel(edit.dataset.travelEdit, fs, ws, ps);
        if (del && confirm('Eliminar esta viagem?')) {
          await api('/records/travel/' + encodeURIComponent(del.dataset.travelDel), { method: 'DELETE' });
          return renderTravel();
        }
      };
    };
    paintOnInput($('#travelQ'), paint);
    $('#travelFair').onchange = paint;
    $('#travelStatus').onchange = paint;
    if ($('#newTravel')) $('#newTravel').onclick = () => editTravel('', fs, ws, ps);
    refreshTools();
    paint();
    renderTravelOverview($('#areaOverviewHost'), ctx, { selectedFairId: $('#travelFair').value });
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
        id="tDate" type="date" value="${esc(old.date || '')}"></label><label>Hora<input id="tTime"
        type="time" value="${esc(old.time || '')}"></label><label>Data fim<input id="tEnd" type="date"
        value="${esc(old.endDate || '')}"></label><label>Companhia / Fornecedor<input id="tCompany"
        value="${esc(old.company || '')}"></label><label>Referência<input id="tRef"
        value="${esc(old.ref || '')}"></label><label>Origem<input id="tFrom"
        value="${esc(old.from || '')}"></label><label>Destino<input id="tTo"
        value="${esc(old.to || '')}"></label><label>Valor Total Viagem (€)<input id="tCost" type="number"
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
          return `<div class="person-pick"><label><input type="checkbox" value="${esc(w.id)}"
            ${chosen.has(String(w.id)) ? 'checked' : ''}> ${esc(w.name)}</label><select
            data-status-for="${esc(w.id)}">${TRAVEL_STATUSES.map(
              (x) => `<option
            ${st === x ? 'selected' : ''}>${x}</option>`,
            ).join('')}</select></div>`;
        })
        .join('')}</div></label>
      <div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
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
        status = {};
      if (!validateDateRange($('#tDate').value, $('#tEnd').value, 'Viagem')) return;
      if (!ids.length && !confirm('Guardar a viagem sem passageiros?')) return;
      ids.forEach((wid) => (status[wid] = $(`[data-status-for="${CSS.escape(wid)}"]`).value));
      const costAmount = Number($('#tCost').value || 0),
        commStatus = $('#tStatus').value,
        company = $('#tCompany').value.trim(),
        fairId = $('#tFair').value,
        type = $('#tType').value;
      if (commStatus === 'Adjudicado' && !(costAmount > 0))
        return toast('Indica o valor (€) para adjudicar e lançar em Custos.');
      if (commStatus === 'Adjudicado')
        for (const k in status) if (status[k] === 'Por tratar') status[k] = 'Emitida';
      const data = {
        ...old,
        fairId,
        projectId: $('#tProject').value,
        type,
        date: $('#tDate').value,
        time: $('#tTime').value,
        endDate: $('#tEnd').value,
        company,
        ref: $('#tRef').value.trim(),
        from: $('#tFrom').value.trim(),
        to: $('#tTo').value.trim(),
        costAmount,
        status: commStatus,
        notes: $('#tNotes').value.trim(),
        workerIds: ids,
        passengerStatus: status,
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
