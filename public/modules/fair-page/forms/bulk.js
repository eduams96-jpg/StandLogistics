import { __pl } from '../pl.js';
export function createBulkForms(ctx, h) {
  const {
    $,
    $$,
    records,
    esc,
    toast,
    api,
    fmtDate,
    modal,
    closeModal,
    TRAVEL_STATUSES,
    travelStatusDone,
    paintOnInput,
  } = ctx;
  const openFairDetail = (...args) => h.openFairDetail(...args);
  async function fairBulkModal(fid) {
    modal(
      `<div class="modal-head"><h3>Operações em massa</h3><button class="btn" data-close>Fechar</button></div><div class="bulk-menu"><button class="bulk-choice"
        id="bulkTeamChoice"><b>👷 Equipa</b><span>Adicionar/remover vários trabalhadores</span></button><button class="bulk-choice"
        id="bulkTravelChoice"><b>✈️ Viagens</b><span>Alterar o estado de vários passageiros</span></button><button class="bulk-choice"
        id="bulkDoneChoice"><b>✓ Tarefas/Requisitos</b><span>Concluir vários pontos de uma vez</span></button></div>`,
    );
    $('#bulkTeamChoice').onclick = () => {
      closeModal();
      fairBulkTeam(fid);
    };
    $('#bulkTravelChoice').onclick = () => {
      closeModal();
      fairBulkTravel(fid);
    };
    $('#bulkDoneChoice').onclick = () => {
      closeModal();
      fairBulkComplete(fid);
    };
  }
  async function editFairTeamRole(fid, wid) {
    const [rows, worker] = await Promise.all([
        records('fair_team', { fairId: fid, archived: 'all' }),
        api('/records/worker/' + encodeURIComponent(wid)).then((x) => x.item),
      ]),
      row = rows.find((x) => String(x.workerId) === String(wid));
    if (!row) return;
    modal(
      `<div class="modal-head"><div><h3>Função na Feira</h3><small>${esc(worker.name || 'Trabalhador')} · a função específica substitui a função-base apenas nesta Feira.</small></div>
        <button class="btn" data-close>Fechar</button></div><form id="fairTeamRoleForm" class="form"><label class="full">Função nesta Feira<input id="fairTeamRole"
        value="${esc(row.role || '')}" placeholder="${esc(worker.role || 'Função-base do trabalhador')}"></label><div class="modal-actions full"><button type="button" class="btn"
        data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
    );
    $('#fairTeamRoleForm').onsubmit = async (e) => {
      e.preventDefault();
      await api('/records/fair_team/' + encodeURIComponent(row.id), {
        method: 'PATCH',
        json: { ...row, role: $('#fairTeamRole').value.trim() },
      });
      closeModal();
      toast('Função na Feira atualizada');
      openFairDetail(fid);
    };
  }
  async function fairBulkTeam(fid) {
    const [workers, team] = await Promise.all([
        records('worker', { archived: 'all' }),
        records('fair_team', { fairId: fid, archived: 'all' }),
      ]),
      assigned = new Set(team.map((x) => String(x.workerId))),
      active = workers.filter((w) => !w.archived);
    modal(
      `<div class="modal-head"><div><h3>Equipa em massa</h3><small>Pesquisa, seleciona e aplica uma ação.</small></div><button class="btn" data-close>Fechar</button></div>
        <form id="bulkTeamForm"><div class="bulk-toolbar">
        <select id="bulkTeamAction"><option value="add">Adicionar à Feira</option><option value="remove">Remover da Feira</option></select><input id="bulkTeamRole"
        placeholder="Função na Feira (opcional)"><input id="bulkTeamQ" placeholder="Pesquisar pessoa..."><button type="button" class="btn"
        id="bulkSelectAll">Todos visíveis</button><button type="button" class="btn" id="bulkClearAll">Limpar</button></div><div id="bulkTeamList" class="bulk-list"></div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Aplicar</button></div></form>`,
    );
    const paint = () => {
      const q = $('#bulkTeamQ').value.toLowerCase(),
        action = $('#bulkTeamAction').value;
      const rows = active.filter(
        (w) =>
          `${w.name || ''} ${w.role || ''} ${w.company || ''}`.toLowerCase().includes(q) &&
          (action === 'add' ? !assigned.has(String(w.id)) : assigned.has(String(w.id))),
      );
      $('#bulkTeamList').innerHTML =
        rows
          .map(
            (w) =>
              `<label><input type="checkbox"
                value="${esc(w.id)}"> <span><b>${esc(w.name)}</b><small>${esc(w.role || '')} · ${assigned.has(String(w.id)) ? 'Já na equipa' : 'Disponível'}</small></span></label>`,
          )
          .join('') || '<div class="empty">Sem pessoas para esta ação.</div>';
    };
    paintOnInput($('#bulkTeamQ'), paint);
    $('#bulkTeamAction').onchange = () => {
      $('#bulkTeamRole').classList.toggle('hidden', $('#bulkTeamAction').value !== 'add');
      paint();
    };
    $('#bulkSelectAll').onclick = () =>
      $$('#bulkTeamList input[type=checkbox]').forEach((x) => (x.checked = true));
    $('#bulkClearAll').onclick = () =>
      $$('#bulkTeamList input[type=checkbox]').forEach((x) => (x.checked = false));
    paint();
    $('#bulkTeamForm').onsubmit = async (e) => {
      e.preventDefault();
      const ids = $$('#bulkTeamList input[type=checkbox]:checked').map((x) => x.value),
        action = $('#bulkTeamAction').value;
      if (!ids.length) return toast('Seleciona pelo menos uma pessoa.');
      if (action === 'add') {
        const role = $('#bulkTeamRole').value.trim();
        for (const wid of ids.filter((x) => !assigned.has(String(x))))
          await api('/records/fair_team', { method: 'POST', json: { fairId: fid, workerId: wid, role } });
      } else {
        for (const row of team.filter((x) => ids.includes(String(x.workerId))))
          await api('/records/fair_team/' + encodeURIComponent(row.id), { method: 'DELETE' });
      }
      closeModal();
      toast(`${__pl(ids.length, 'pessoa processada', 'pessoas processadas')}`);
      openFairDetail(fid);
    };
  }
  async function fairBulkTravel(fid) {
    const [travels, workers] = await Promise.all([
        records('travel', { fairId: fid, archived: 'all' }),
        records('worker', { archived: 'all' }),
      ]),
      wm = new Map(workers.map((x) => [String(x.id), x]));
    if (!travels.length) return toast('Esta Feira não tem viagens.');
    modal(
      `<div class="modal-head"><h3>Estados de viagem em massa</h3><button class="btn" data-close>Fechar</button></div><form id="bulkTravelForm" class="form">
        <label class="full">Viagem<select id="bulkTravelId">${travels
          .map(
            (t) =>
              `<option value="${esc(t.id)}">${esc(t.type || 'Viagem')} · ${fmtDate(t.date)} ` +
              `· ${esc(t.company || '')}</option>`,
          )
          .join('')}</select></label><label class="full">Novo estado<select ` +
        `id="bulkTravelStatus">${TRAVEL_STATUSES.map((x) => `<option>${x}</option>`).join('')}</select></label>
        <div class="bulk-toolbar full"><button type="button" class="btn" id="bulkPassengersAll">Todos</button><button type="button" class="btn"
        id="bulkPassengersPending">Só pendentes</button><button type="button" class="btn" id="bulkPassengersClear">Limpar</button><button type="button" class="btn primary"
        id="bulkConfirmAll">Confirmar todos</button></div><label class="full">Passageiros<div id="bulkPassengerList" class="bulk-list compact"></div></label><div class="modal-actions full">
        <button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Aplicar estado</button></div></form>`,
    );
    const paint = () => {
      const t = travels.find((x) => String(x.id) === String($('#bulkTravelId').value)),
        ids = (t?.workerIds || [t?.workerId]).filter(Boolean);
      $('#bulkPassengerList').innerHTML = ids
        .map(
          (id) =>
            `<label><input type="checkbox" value="${esc(id)}"
              checked> <span><b>${esc(wm.get(String(id))?.name || 'Trabalhador')}</b><small>${esc((t.passengerStatus || {})[String(id)] || 'Por tratar')}</small></span></label>`,
        )
        .join('');
    };
    $('#bulkTravelId').onchange = paint;
    paint();
    $('#bulkPassengersAll').onclick = () => $$('#bulkPassengerList input').forEach((x) => (x.checked = true));
    $('#bulkPassengersClear').onclick = () =>
      $$('#bulkPassengerList input').forEach((x) => (x.checked = false));
    $('#bulkPassengersPending').onclick = () => {
      const t = travels.find((x) => String(x.id) === String($('#bulkTravelId').value));
      $$('#bulkPassengerList input').forEach(
        (x) => (x.checked = !travelStatusDone((t.passengerStatus || {})[String(x.value)] || 'Por tratar')),
      );
    };
    $('#bulkConfirmAll').onclick = async () => {
      const t = travels.find((x) => String(x.id) === String($('#bulkTravelId').value)),
        ids = (t.workerIds || [t.workerId]).filter(Boolean),
        status = { ...(t.passengerStatus || {}) };
      ids.forEach((id) => (status[id] = 'Emitida'));
      await api('/records/travel/' + encodeURIComponent(t.id), {
        method: 'PATCH',
        json: { ...t, passengerStatus: status },
      });
      closeModal();
      toast('Todos os passageiros marcados como Emitida');
      openFairDetail(fid);
    };
    $('#bulkTravelForm').onsubmit = async (e) => {
      e.preventDefault();
      const t = travels.find((x) => String(x.id) === String($('#bulkTravelId').value)),
        ids = $$('#bulkPassengerList input:checked').map((x) => x.value),
        st = $('#bulkTravelStatus').value,
        status = { ...(t.passengerStatus || {}) };
      if (!ids.length) return toast('Seleciona pelo menos um passageiro.');
      ids.forEach((id) => (status[id] = st));
      await api('/records/travel/' + encodeURIComponent(t.id), {
        method: 'PATCH',
        json: { ...t, passengerStatus: status },
      });
      closeModal();
      toast(`${__pl(ids.length, 'passageiro atualizado', 'passageiros atualizados')}`);
      openFairDetail(fid);
    };
  }
  async function fairBulkComplete(fid) {
    const [tasks, reqs] = await Promise.all([
        records('task', { fairId: fid, archived: 'all' }),
        records('requirement', { fairId: fid, archived: 'all' }),
      ]),
      rows = [
        ...tasks.map((x) => ({ ...x, _type: 'task' })),
        ...reqs.map((x) => ({ ...x, _type: 'requirement' })),
      ].filter((x) => x.state !== 'Concluído' && x.state !== 'Não aplicável');
    if (!rows.length) return toast('Não existem pontos abertos.');
    modal(
      `<div class="modal-head"><h3>Concluir em massa</h3><button class="btn" data-close>Fechar</button></div><form id="bulkDoneForm"><div class="bulk-toolbar"><button type="button"
        class="btn" id="bulkDoneAll">Selecionar todos</button></div>
        <div class="bulk-list">${rows
          .map(
            (x) =>
              `<label><input type="checkbox" value="${esc(x._type + '|' + x.id)}"> <span><b>${esc(x.title || 'Ponto')}</b>` +
              `<small>${x._type === 'task' ? 'Tarefa' : 'Requisito'} · ${fmtDate(x.due)}</small></span></label>`,
          )
          .join('')}</div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Marcar concluídos</button></div></form>`,
    );
    $('#bulkDoneAll').onclick = () =>
      $$('#bulkDoneForm input[type=checkbox]').forEach((x) => (x.checked = true));
    $('#bulkDoneForm').onsubmit = async (e) => {
      e.preventDefault();
      const vals = $$('#bulkDoneForm input:checked').map((x) => x.value);
      for (const v of vals) {
        const [type, id] = v.split('|'),
          src = (type === 'task' ? tasks : reqs).find((x) => String(x.id) === id);
        if (src)
          await api('/records/' + type + '/' + encodeURIComponent(id), {
            method: 'PATCH',
            json: { ...src, state: 'Concluído', completedAt: new Date().toISOString() },
          });
      }
      closeModal();
      toast(`${__pl(vals.length, 'ponto concluído', 'pontos concluídos')}`);
      openFairDetail(fid);
    };
  }
  return { fairBulkModal, editFairTeamRole, fairBulkTeam, fairBulkTravel, fairBulkComplete };
}
