const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
export function createBulkOperationsPage(ctx) {
  const {
    $,
    $$,
    loadOpsData,
    fairActive,
    travelStatusDone,
    records,
    modal,
    esc,
    fmtDate,
    toast,
    api,
    closeModal,
    renderToday,
    go,
    getCurrent,
  } = ctx;
  async function globalBulkModal() {
    const d = await loadOpsData(),
      activeIds = new Set(d.fairs.filter(fairActive).map((x) => String(x.id))),
      rows = [
        ...d.tasks
          .filter((x) => activeIds.has(String(x.fairId)) && x.state !== 'Concluído')
          .map((x) => ({ ...x, _type: 'task' })),
        ...d.requirements
          .filter(
            (x) => activeIds.has(String(x.fairId)) && x.state !== 'Concluído' && x.state !== 'Não aplicável',
          )
          .map((x) => ({ ...x, _type: 'requirement' })),
      ],
      travelRows = [];
    for (const t of d.travels.filter((x) => activeIds.has(String(x.fairId))))
      for (const wid of (t.workerIds || [t.workerId]).filter(Boolean)) {
        const st = (t.passengerStatus || {})[String(wid)] || 'Por tratar';
        if (!travelStatusDone(st)) travelRows.push({ travel: t, workerId: wid, status: st });
      }
    const fm = new Map(d.fairs.map((x) => [String(x.id), x])),
      wm = new Map(d.workers.map((x) => [String(x.id), x])),
      suppliers = await records('supplier', { archived: 'all' }),
      workers = d.workers;
    modal(
      `<div class="modal-head"><div><h3>Operações em massa</h3>
        <small>Processa vários registos sem abrir um a um.</small></div><button class="btn"
        data-close>Fechar</button></div><form id="globalBulkForm"><div class="proc-tabs"><button
        type="button" class="active" data-gb-tab="points">Pontos (${rows.length})</button><button
        type="button" data-gb-tab="travel">Viagens (${travelRows.length})</button><button type="button"
        data-gb-tab="workers">Trabalhadores (${workers.length})</button><button type="button"
        data-gb-tab="suppliers">Fornecedores (${suppliers.length})</button></div><div id="globalBulkHost">
        </div><div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button
        class="btn primary" id="globalBulkApply">Aplicar aos selecionados</button></div></form>`,
    );
    let tab = 'points';
    const checks = (arr, fn) => arr.map(fn).join('') || '<div class="empty">Sem registos.</div>';
    const paint = () => {
      $$('[data-gb-tab]').forEach((b) => b.classList.toggle('active', b.dataset.gbTab === tab));
      if (tab === 'points')
        $('#globalBulkHost').innerHTML =
          `<div class="bulk-toolbar"><button type="button" class="btn" id="gbAll">Selecionar todos</button>
            <select id="gbPointState"><option>Concluído</option><option>Em curso</option></select></div><div
            class="bulk-list">${checks(
              rows,
              (x) =>
                `<label><input type="checkbox"
            value="${esc(x._type + '|' + x.id)}"><span><b>${esc(x.title || 'Ponto')}</b>` +
                `<small>${esc(fm.get(String(x.fairId))?.name || 'Feira')} · ${x._type === 'task' ? 'Tarefa' : 'Requisito'} ` +
                `· ${fmtDate(x.due)}</small></span></label>`,
            )}</div>`;
      else if (tab === 'travel')
        $('#globalBulkHost').innerHTML =
          `<div class="bulk-toolbar"><button type="button" class="btn" id="gbAll">Selecionar todos</button>
            <select
            id="gbTravelState">${['Emitida', 'Confirmada', 'Em espera', 'Por tratar'].map((x) => `<option>${x}</option>`).join('')}</select>
            </div><div class="bulk-list">${checks(
              travelRows,
              (x, i) =>
                `<label><input type="checkbox"
            value="${i}"><span><b>${esc(wm.get(String(x.workerId))?.name || 'Trabalhador')}</b>` +
                `<small>${esc(fm.get(String(x.travel.fairId))?.name || 'Feira')} · ${esc(x.travel.type || 'Viagem')} ` +
                `· ${esc(x.status)}</small></span></label>`,
            )}</div>`;
      else if (tab === 'workers')
        $('#globalBulkHost').innerHTML =
          `<div class="bulk-toolbar"><button type="button" class="btn" id="gbAll">Selecionar todos</button>
            <select id="gbArchiveState"><option value="0">Marcar ativos</option><option
            value="1">Arquivar</option></select></div><div
            class="bulk-list">${checks(
              workers,
              (x) => `<label><input type="checkbox"
            value="${esc(x.id)}"><span><b>${esc(x.name || 'Trabalhador')}</b><small>${esc(x.role || '')} · ${x.archived ? 'Arquivado' : 'Ativo'}</small></span></label>`,
            )}</div>`;
      else
        $('#globalBulkHost').innerHTML =
          `<div class="bulk-toolbar"><button type="button" class="btn" id="gbAll">Selecionar todos</button>
            <select id="gbArchiveState"><option value="0">Marcar ativos</option><option
            value="1">Arquivar</option></select></div><div
            class="bulk-list">${checks(
              suppliers,
              (x) => `<label><input type="checkbox"
            value="${esc(x.id)}"><span><b>${esc(x.name || 'Fornecedor')}</b><small>${esc((x.categories || []).join(' · '))} · ${x.archived ? 'Arquivado' : 'Ativo'}</small></span></label>`,
            )}</div>`;
      if ($('#gbAll'))
        $('#gbAll').onclick = () =>
          $$('#globalBulkHost input[type=checkbox]').forEach((x) => (x.checked = true));
    };
    $$('[data-gb-tab]').forEach(
      (b) =>
        (b.onclick = () => {
          tab = b.dataset.gbTab;
          paint();
        }),
    );
    paint();
    $('#globalBulkForm').onsubmit = async (e) => {
      e.preventDefault();
      const selected = $$('#globalBulkHost input:checked').map((x) => x.value);
      if (!selected.length) return toast('Seleciona pelo menos um registo.');
      if (tab === 'points') {
        const st = $('#gbPointState').value;
        for (const v of selected) {
          const [type, id] = v.split('|'),
            src = (type === 'task' ? d.tasks : d.requirements).find((x) => String(x.id) === id);
          if (src)
            await api('/records/' + type + '/' + encodeURIComponent(id), {
              method: 'PATCH',
              json: { ...src, state: st, completedAt: st === 'Concluído' ? new Date().toISOString() : '' },
            });
        }
      } else if (tab === 'travel') {
        const st = $('#gbTravelState').value,
          byTravel = new Map();
        for (const i of selected.map(Number)) {
          const x = travelRows[i];
          if (!x) continue;
          const a = byTravel.get(String(x.travel.id)) || { travel: x.travel, ids: [] };
          a.ids.push(x.workerId);
          byTravel.set(String(x.travel.id), a);
        }
        for (const { travel, ids } of byTravel.values()) {
          const passengerStatus = { ...(travel.passengerStatus || {}) };
          ids.forEach((id) => (passengerStatus[String(id)] = st));
          await api('/records/travel/' + encodeURIComponent(travel.id), {
            method: 'PATCH',
            json: { ...travel, passengerStatus },
          });
        }
      } else {
        const archived = $('#gbArchiveState').value === '1',
          source = tab === 'workers' ? workers : suppliers,
          type = tab === 'workers' ? 'worker' : 'supplier';
        for (const id of selected) {
          const x = source.find((v) => String(v.id) === String(id));
          if (x)
            await api('/records/' + type + '/' + encodeURIComponent(id), {
              method: 'PATCH',
              json: { ...x, archived, archivedAt: archived ? x.archivedAt || new Date().toISOString() : '' },
            });
        }
      }
      closeModal();
      toast(`${__pl(selected.length, 'registo processado', 'registos processados')}`);
      if (getCurrent() === 'today') renderToday();
      else go(getCurrent());
    };
  }
  return { globalBulkModal };
}
