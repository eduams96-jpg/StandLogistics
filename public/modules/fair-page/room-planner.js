const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;

export async function openRoomPlannerImpl(fid, stayId = '', ctx, openFairDetail) {
  const {
    $,
    $$,
    records,
    unique,
    accommodationIds,
    accommodationRooms,
    accommodationRoomStats,
    roomCapacity,
    esc,
    fmtDate,
    modal,
    closeModal,
    toast,
    api,
  } = ctx;
  const [stays, team, workers] = await Promise.all([
    records('accommodation', { fairId: fid, archived: 'all' }),
    records('fair_team', { fairId: fid, archived: 'all' }),
    records('worker', { archived: 'all' }),
  ]);
  if (!stays.length) return toast('Cria primeiro um alojamento para esta Feira.');
  const stay = stays.find((x) => String(x.id) === String(stayId)) || stays[0],
    teamIds = new Set(team.map((x) => String(x.workerId))),
    people = workers.filter((w) => teamIds.has(String(w.id))),
    wm = new Map(people.map((x) => [String(x.id), x]));
  let state = { ...stay, workerIds: unique(accommodationIds(stay)), rooms: accommodationRooms(stay) };
  modal(
    `<div class="modal-head"><div><h3>Mapa de quartos ` +
      `· ${esc(stay.hotel || 'Alojamento')}</h3>` +
      `<small>Arrasta pessoas entre a lista e os quartos. SINGLE 1 · TWIN 2 · TRIPLE 3.</small></div><button class="btn" data-close>Fechar</button>` +
      `</div><div class="room-planner"><div class="room-toolbar"><select id="roomStay">${stays
        .map(
          (x) =>
            `<option value="${esc(x.id)}" ${
              String(x.id) === String(stay.id) ? 'selected' : ''
            }>${esc(x.hotel || 'Alojamento')} · ${fmtDate(x.checkin)} → ${fmtDate(x.checkout)}</option>`,
        )
        .join(
          '',
        )}</select><div class="actions"><button class="btn" id="roomSuggest">Sugerir quartos</button>` +
      `<button class="btn" data-room-add="SINGLE">+ SINGLE</button><button class="btn" data-room-add="TWIN">+ TWIN</button>` +
      `<button class="btn" data-room-add="TRIPLE">+ TRIPLE</button></div></div><div id="roomPlannerHost"></div><div class="modal-actions">` +
      `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="roomSave">Guardar mapa de quartos</button></div></div>`,
  );
  const workerChip = (id, roomId = '') => {
    const w = wm.get(String(id));
    return `<span class="room-worker" draggable="true" data-worker-drag="${esc(id)}"><b>${esc(w?.name || 'Trabalhador')}</b><small>${esc(w?.role || '')}</small>${
      roomId ? `<button data-worker-unassign="${esc(id)}" title="Retirar do quarto">×</button>` : ''
    }</span>`;
  };
  const moveWorker = (wid, target) => {
    wid = String(wid || '');
    if (!wid) return;
    state.rooms = state.rooms.map((r) => ({ ...r, workerIds: r.workerIds.filter((x) => String(x) !== wid) }));
    if (target !== 'unassigned') {
      const r = state.rooms.find((x) => String(x.id) === String(target));
      if (!r) return;
      if (r.workerIds.length >= roomCapacity(r.type)) {
        toast('Este quarto já atingiu a capacidade.');
        return render();
      }
      r.workerIds.push(wid);
    }
    render();
  };
  const render = () => {
    const stats = accommodationRoomStats(state),
      allPeople = unique(state.workerIds),
      assigned = new Set(stats.assigned.map(String)),
      unassigned = allPeople.filter((id) => !assigned.has(String(id)));
    $('#roomPlannerHost').innerHTML =
      `<div class="room-summary"><div><span>Pessoas</span>` +
      `<b>${allPeople.length}</b></div><div><span>Quartos</span>` +
      `<b>${state.rooms.length}</b></div>` +
      `<div><span>Lugares</span><b>${stats.capacity}</b></div><div><span>Sem quarto</span>` +
      `<b class="${unassigned.length ? 'bad' : 'good'}">${unassigned.length}</b></div></div>` +
      `<section class="room-unassigned" data-room-drop="unassigned"><h4>Sem quarto atribuído</h4><div>${
        unassigned.map((id) => workerChip(id)).join('') ||
        '<span class="good">✓ Toda a gente tem quarto.</span>'
      }</div></section><div class="room-grid">${
        state.rooms
          .map((r, i) => {
            const cap = roomCapacity(r.type),
              free = cap - r.workerIds.length;
            return (
              `<article class="room-card ${free < 0 ? 'overbooked' : ''}" ` +
              `data-room-drop="${esc(r.id)}"><header><div>` +
              `<input class="room-label" ` +
              `data-room-label="${esc(r.id)}" ` +
              `value="${esc(r.label || `Quarto ${i + 1}`)}">` +
              `<span>${esc(r.type)} ` +
              `· ${r.workerIds.length}/${cap}</span></div><button class="icon-btn danger" data-room-remove="${esc(r.id)}">×</button></header><div class="room-occupants">${
                r.workerIds.map((id) => workerChip(id, r.id)).join('') ||
                '<small>Arrasta uma pessoa para aqui.</small>'
              }</div><div class="room-add-fallback"><select data-room-person="${esc(r.id)}"><option value="">Adicionar pessoa…</option>${unassigned
                .map(
                  (id) =>
                    `<option value="${esc(id)}">${esc(wm.get(String(id))?.name || 'Trabalhador')}</option>`,
                )
                .join(
                  '',
                )}</select><button class="btn" data-room-person-add="${esc(r.id)}" ${free <= 0 ? 'disabled' : ''}>Adicionar</button></div></article>`
            );
          })
          .join('') || '<div class="empty">Ainda não há quartos. Usa + SINGLE, + TWIN ou + TRIPLE.</div>'
      }</div>`;
    $$('[data-worker-drag]').forEach((ch) => {
      ch.ondragstart = (e) => {
        e.dataTransfer.setData('text/plain', ch.dataset.workerDrag);
        e.dataTransfer.effectAllowed = 'move';
      };
    });
    $$('[data-room-drop]').forEach((zone) => {
      zone.ondragover = (e) => {
        e.preventDefault();
        zone.classList.add('drag-over');
      };
      zone.ondragleave = () => zone.classList.remove('drag-over');
      zone.ondrop = (e) => {
        e.preventDefault();
        zone.classList.remove('drag-over');
        moveWorker(e.dataTransfer.getData('text/plain'), zone.dataset.roomDrop);
      };
    });
    $$('[data-worker-unassign]').forEach(
      (b) => (b.onclick = () => moveWorker(b.dataset.workerUnassign, 'unassigned')),
    );
    $$('[data-room-remove]').forEach(
      (b) =>
        (b.onclick = () => {
          const r = state.rooms.find((x) => String(x.id) === String(b.dataset.roomRemove));
          if (
            r?.workerIds.length &&
            !confirm(
              'Este quarto tem pessoas atribuídas. Remover o quarto e deixar essas pessoas sem quarto?',
            )
          )
            return;
          state.rooms = state.rooms.filter((x) => String(x.id) !== String(b.dataset.roomRemove));
          render();
        }),
    );
    $$('[data-room-label]').forEach(
      (i) =>
        (i.onchange = () => {
          const r = state.rooms.find((x) => String(x.id) === String(i.dataset.roomLabel));
          if (r) r.label = i.value.trim() || r.label;
        }),
    );
    $$('[data-room-person-add]').forEach(
      (b) =>
        (b.onclick = () => {
          const sel = $(`[data-room-person="${CSS.escape(b.dataset.roomPersonAdd)}"]`);
          if (sel?.value) moveWorker(sel.value, b.dataset.roomPersonAdd);
        }),
    );
  };
  $$('[data-room-add]').forEach(
    (b) =>
      (b.onclick = () => {
        const type = b.dataset.roomAdd,
          id = `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        state.rooms.push({ id, type, label: `Quarto ${state.rooms.length + 1}`, workerIds: [] });
        render();
      }),
  );
  $('#roomSuggest').onclick = () => {
    const people = unique(state.workerIds);
    if (
      state.rooms.some((r) => (r.workerIds || []).length) &&
      !confirm('Substituir o mapa atual por uma sugestão automática?')
    )
      return;
    state.rooms = [];
    let i = 0,
      n = 1;
    while (i < people.length) {
      const left = people.length - i,
        type = left === 1 ? 'SINGLE' : left === 3 ? 'TRIPLE' : 'TWIN',
        cap = roomCapacity(type);
      state.rooms.push({
        id: `room_${Date.now()}_${n}`,
        type,
        label: `Quarto ${n}`,
        workerIds: people.slice(i, i + cap),
      });
      i += cap;
      n++;
    }
    render();
  };
  $('#roomStay').onchange = () => {
    closeModal();
    openRoomPlannerImpl(fid, $('#roomStay').value, ctx, openFairDetail);
  };
  $('#roomSave').onclick = async () => {
    const stats = accommodationRoomStats(state);
    if (
      stats.unassigned.length &&
      !confirm(
        `${__pl(stats.unassigned.length, 'pessoa continua', 'pessoas continuam')} sem quarto. Guardar na mesma?`,
      )
    )
      return;
    await api('/records/accommodation/' + encodeURIComponent(state.id), {
      method: 'PATCH',
      json: { ...state, rooms: state.rooms, workerIds: unique(state.workerIds) },
    });
    closeModal();
    toast('Mapa de quartos guardado');
    openFairDetail(fid);
  };
  render();
}
