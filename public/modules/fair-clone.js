const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
// Stand Logistics — Duplicar / Clonar Feira para Nova Edição ("Repetir Feira em 10 Segundos")

export function suggestNextFairName(name = '') {
  const trimmed = String(name || 'Feira').trim();
  const yearMatch = trimmed.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    const nextYear = Number(yearMatch[1]) + 1;
    return trimmed.replace(/\b20\d{2}\b/, String(nextYear));
  }
  return `${trimmed} · Nova Edição`;
}

export function suggestNextFairStartDate(dateStr = '', mode = 'calendar') {
  const s = String(dateStr || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const d = new Date(s + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return '';
  if (mode === 'weekday') {
    d.setDate(d.getDate() + 364); // 52 semanas exatas (mantém dia da semana)
  } else {
    d.setFullYear(d.getFullYear() + 1);
  }
  return d.toISOString().slice(0, 10);
}

// O d0 da aplicação (core-ui.js) devolve um Date; aqui trabalha-se sempre com "AAAA-MM-DD".
// (Antes comparava-se o Date com uma expressão de texto e o desvio ficava a 0: a cópia mantinha as datas antigas.)
const pad2 = (n) => String(n).padStart(2, '0');
export function toIsoDay(v, d0 = null) {
  if (v instanceof Date)
    return Number.isNaN(v.getTime())
      ? ''
      : `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())}`;
  const s = String(v || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return d0 && v ? toIsoDay(d0(v)) : '';
}

export function shiftIsoDate(val, deltaDays, { d0 } = {}) {
  if (!val) return '';
  const raw = String(val);
  const baseDate = toIsoDay(val, d0);
  if (!baseDate) return raw;
  let shifted = baseDate;
  if (deltaDays) {
    const dt = new Date(baseDate + 'T12:00:00');
    dt.setDate(dt.getDate() + Number(deltaDays));
    shifted = toIsoDay(dt);
  }
  const timeMatch = raw.match(/[T ](\d{2}:\d{2})/);
  return timeMatch ? `${shifted}T${timeMatch[1]}` : shifted;
}

export function buildClonedFairPayload(f, { newName, newStart, d0 } = {}) {
  const base = toIsoDay(f.eventStart || f.buildStart || f.anticipationStart || '', d0);
  const target = toIsoDay(newStart || '', d0);
  let delta = 0;
  if (base && target)
    delta = Math.round((new Date(target + 'T12:00:00') - new Date(base + 'T12:00:00')) / 86400000);
  const shift = (v) => shiftIsoDate(v, delta, { d0 });
  const nf = {
    ...f,
    id: undefined,
    name: String(newName || suggestNextFairName(f.name)).trim(),
    state: 'Em Orçamentação',
    isClosed: false,
    closedAt: '',
    reopenedAt: '',
    anticipationStart: shift(f.anticipationStart),
    anticipationEnd: shift(f.anticipationEnd),
    buildStart: shift(f.buildStart),
    buildEnd: shift(f.buildEnd),
    eventStart: shift(f.eventStart) || target,
    eventEnd: shift(f.eventEnd),
    dismantleStart: shift(f.dismantleStart),
    dismantleEnd: shift(f.dismantleEnd),
  };
  delete nf.createdAt;
  delete nf.updatedAt;
  return { payload: nf, delta, shift };
}

export function isRentACarDoc(td = {}) {
  return td.docType === 'support_van' && /rent|aluguer/i.test(String(td.ownership || ''));
}

// Viagens / quartos / rent-a-car da edição anterior: mesmas pessoas, voos e quartos, datas deslocadas,
// mas sem valores, referências nem estados de adjudicação (a nova edição volta a "Em Cotação").
export function cloneTravelRecord(t, newFid, shift, projectMap = new Map()) {
  const ids = (t.workerIds || [t.workerId]).filter(Boolean).map(String);
  const copy = {
    ...t,
    id: undefined,
    fairId: newFid,
    projectId: projectMap.get(String(t.projectId)) || '',
    date: shift(t.date),
    endDate: shift(t.endDate),
    ref: '',
    costAmount: 0,
    status: 'Em Cotação',
    passengerStatus: Object.fromEntries(ids.map((id) => [id, 'Por tratar'])),
  };
  delete copy.createdAt;
  delete copy.updatedAt;
  delete copy.costId;
  delete copy.adjudicatedAt;
  return copy;
}

export function cloneAccommodationRecord(st, newFid, shift, { keepRooms = true } = {}) {
  const rooms = keepRooms
    ? (Array.isArray(st.rooms) ? st.rooms : Array.isArray(st.roomRows) ? st.roomRows : []).map((r) => {
        const room = { ...r };
        delete room.price;
        if (r.dates && typeof r.dates === 'object')
          room.dates = Object.fromEntries(
            Object.entries(r.dates).map(([wid, v]) => [
              wid,
              { ...v, checkin: shift(v?.checkin), checkout: shift(v?.checkout) },
            ]),
          );
        return room;
      })
    : [];
  const copy = {
    ...st,
    id: undefined,
    fairId: newFid,
    checkin: shift(st.checkin),
    checkout: shift(st.checkout),
    bookingRef: '',
    costAmount: 0,
    status: 'Em Cotação',
    workerIds: keepRooms ? [...(st.workerIds || [])] : [],
    rooms,
    roomRows: [],
  };
  delete copy.createdAt;
  delete copy.updatedAt;
  delete copy.costId;
  delete copy.adjudicatedAt;
  return copy;
}

export function cloneRentACarDoc(td, newFid, shift) {
  const copy = {
    ...td,
    id: undefined,
    fairId: newFid,
    truckId: '',
    plate: '',
    rentalRef: '',
    rentalCost: 0,
    status: 'Em Cotação',
    pickupDate: shift(td.pickupDate),
    returnDate: shift(td.returnDate),
    validFrom: shift(td.validFrom),
    validUntil: shift(td.validUntil),
  };
  delete copy.createdAt;
  delete copy.updatedAt;
  delete copy.costId;
  delete copy.adjudicatedAt;
  return copy;
}

export async function executeFairClone(d, opts, ctx) {
  const { api, daysBetween, addDays, isoDay, d0 } = ctx;
  const f = d.fair || {};
  const { payload: nf, shift } = buildClonedFairPayload(f, {
    newName: opts.newName,
    newStart: opts.newStart,
    daysBetween,
    addDays,
    isoDay,
    d0,
  });

  const created = (await api('/records/fair', { method: 'POST', json: nf })).item;
  const newFid = created.id;
  const projectMap = new Map();

  if (opts.cloneProjects !== false) {
    const projList = await Promise.all(
      (d.project || []).map(async (p) => {
        const copy = { ...p, id: undefined, fairId: newFid };
        delete copy.createdAt;
        delete copy.updatedAt;
        const np = (await api('/records/project', { method: 'POST', json: copy })).item;
        return [String(p.id), np.id];
      }),
    );
    for (const [oldId, newId] of projList) projectMap.set(oldId, newId);

    await Promise.all(
      (d.budget || []).map((b) => {
        const copy = {
          ...b,
          id: undefined,
          fairId: newFid,
          projectId: projectMap.get(String(b.projectId)) || '',
        };
        delete copy.createdAt;
        delete copy.updatedAt;
        return api('/records/budget', { method: 'POST', json: copy });
      }),
    );
  }

  const opsPromises = [];

  if (opts.cloneChecklist !== false) {
    for (const k of d.fair_checklist || []) {
      const copy = { ...k, id: undefined, fairId: newFid, checked: false, checkedAt: '' };
      delete copy.createdAt;
      delete copy.updatedAt;
      opsPromises.push(api('/records/fair_checklist', { method: 'POST', json: copy }));
    }
  }

  if (opts.cloneTasksAndDocs !== false) {
    for (const t of d.task || []) {
      const copy = {
        ...t,
        id: undefined,
        fairId: newFid,
        due: shift(t.due),
        state: t.state === 'Concluído' ? 'Por fazer' : t.state,
        completedAt: '',
      };
      delete copy.createdAt;
      delete copy.updatedAt;
      opsPromises.push(api('/records/task', { method: 'POST', json: copy }));
    }
    for (const r of d.requirement || []) {
      const copy = {
        ...r,
        id: undefined,
        fairId: newFid,
        due: shift(r.due),
        state: r.state === 'Concluído' ? 'Por tratar' : r.state,
        completedAt: '',
      };
      delete copy.createdAt;
      delete copy.updatedAt;
      opsPromises.push(api('/records/requirement', { method: 'POST', json: copy }));
    }
    for (const td of d.fair_transport_doc || []) {
      if (isRentACarDoc(td)) continue; // vai com "Viagens & Alojamento"
      const copy = {
        ...td,
        id: undefined,
        fairId: newFid,
        truckId: '',
        validFrom: shift(td.validFrom),
        validUntil: shift(td.validUntil),
        ...(td.pickupDate ? { pickupDate: shift(td.pickupDate) } : {}),
        ...(td.returnDate ? { returnDate: shift(td.returnDate) } : {}),
      };
      delete copy.createdAt;
      delete copy.updatedAt;
      opsPromises.push(api('/records/fair_transport_doc', { method: 'POST', json: copy }));
    }
  }

  if (opts.cloneTeam !== false) {
    for (const x of d.fair_team || []) {
      opsPromises.push(
        api('/records/fair_team', {
          method: 'POST',
          json: { fairId: newFid, workerId: x.workerId, role: x.role || '' },
        }),
      );
    }
  }

  if (opts.cloneLogistics !== false) {
    for (const c of d.contact || []) {
      const copy = { ...c, id: undefined, fairId: newFid };
      delete copy.createdAt;
      delete copy.updatedAt;
      opsPromises.push(api('/records/contact', { method: 'POST', json: copy }));
    }
    for (const tr of d.truck || []) {
      const copy = { ...tr, id: undefined, fairId: newFid, date: shift(tr.date), plate: '', driver: '' };
      delete copy.createdAt;
      delete copy.updatedAt;
      opsPromises.push(api('/records/truck', { method: 'POST', json: copy }));
    }
  }

  if (opts.cloneTravel !== false) {
    for (const t of d.travel || [])
      opsPromises.push(
        api('/records/travel', { method: 'POST', json: cloneTravelRecord(t, newFid, shift, projectMap) }),
      );
    for (const st of d.accommodation || [])
      opsPromises.push(
        api('/records/accommodation', { method: 'POST', json: cloneAccommodationRecord(st, newFid, shift) }),
      );
    for (const td of d.fair_transport_doc || [])
      if (isRentACarDoc(td))
        opsPromises.push(
          api('/records/fair_transport_doc', { method: 'POST', json: cloneRentACarDoc(td, newFid, shift) }),
        );
  }

  await Promise.all(opsPromises);
  return { newFairId: newFid, fair: created };
}

export async function openFairCloneModal(fid, fairDataFn, ctx) {
  const {
    $,
    esc,
    modal,
    closeModal,
    toast,
    fmtDate,
    fairBounds,
    d0,
    addDays,
    daysBetween,
    isoDay,
    renderFairs,
    openFairDetail,
  } = ctx;
  const d = await fairDataFn(fid);
  const f = d.fair || {};
  const b = fairBounds ? fairBounds(f) : { start: f.eventStart || '', end: f.eventEnd || '' };
  const baseStart = toIsoDay(f.eventStart || f.buildStart || b.start, d0);
  const defaultName = suggestNextFairName(f.name);
  const defaultNextDate = suggestNextFairStartDate(baseStart, 'calendar');

  modal(
    `
    <div class="modal-head">
      <div>
        <h3>🔄 Duplicar Feira para Nova Edição</h3>
        <small>Clona a estrutura operacional de <b>${esc(f.name || 'Feira')}</b> ajustando automaticamente todas as datas.</small>
      </div>
      <button class="btn" data-close>Fechar</button>
    </div>
    <form id="fairCloneForm" class="form">
      <label class="full">
        <span>Nome da Nova Edição</span>
        <input id="cloneFairName" value="${esc(defaultName)}" required placeholder="Ex: ${esc(defaultName)}">
      </label>
      <label>
        <span>Nova Data de Início (Evento)</span>
        <input type="date" id="cloneFairStart" value="${esc(defaultNextDate)}">
      </label>
      <div style="display:flex;align-items:flex-end;gap:6px;padding-bottom:2px">
        <button type="button" class="btn" id="cloneShift1Year" title="Avançar exatamente 1 ano civil">+1 Ano Civil</button>
        <button type="button" class="btn" id="cloneShift52Weeks" title="Avançar 52 semanas (mantém o mesmo dia da semana)">+52 Semanas (Mesmo Dia)</button>
      </div>

      <div id="cloneTimelinePreview" class="full" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;font-size:12px"></div>

      <div class="full" style="margin-top:4px">
        <span style="display:block;font-weight:700;font-size:12px;margin-bottom:8px;color:#334155">O que desejas copiar para a nova edição?</span>
        <div class="bulk-list compact" style="max-height:220px">
          <label><input type="checkbox" id="cloneOptProjects"
            checked> <span><b>Stands / Projetos & Orçamentos Base</b>` +
      `<small>${__pl((d.project || []).length, 'projeto', 'projetos')} ` +
      `e ${__pl((d.budget || []).length, 'orçamento', 'orçamentos')} planeados</small></span></label>
          <label><input type="checkbox" id="cloneOptChecklist"
            checked> <span><b>Checklist de Carga & Material</b><small>${__pl((d.fair_checklist || []).length, 'item', 'itens')} de conferência (reiniciados como pendentes)</small></span></label>
          <label><input type="checkbox" id="cloneOptTasks"
            checked> <span><b>Requisitos, Tarefas & Docs de Transporte</b>` +
      `<small>${__pl((d.requirement || []).length + (d.task || []).length + (d.fair_transport_doc || []).filter((x) => !isRentACarDoc(x)).length, 'registo', 'registos')} ` +
      `com prazos ajustados</small></span></label>
          <label><input type="checkbox" id="cloneOptTeam"
            checked> <span><b>Equipa Habitual & Plano de Funções</b><small>${__pl((d.fair_team || []).length, 'elemento', 'elementos')} atribuídos à feira</small></span></label>
          <label><input type="checkbox" id="cloneOptLogistics"
            checked> <span><b>Transportadoras & Contactos</b><small>${__pl((d.truck || []).length, 'camião', 'camiões')} ` +
      `e ${__pl((d.contact || []).length, 'contacto', 'contactos')}</small></span></label>
          <label><input type="checkbox" id="cloneOptTravel"
            checked> <span><b>Viagens & Alojamento</b>` +
      `<small>${__pl((d.travel || []).length, 'voo', 'voos')}, ${__pl((d.accommodation || []).length, 'hotel', 'hotéis')} ` +
      `com quartos e ${__pl((d.fair_transport_doc || []).filter(isRentACarDoc).length, 'rent-a-car', 'rent-a-cars')} — ` +
      `mesmas pessoas, datas ajustadas, sem valores nem adjudicação</small></span></label>
        </div>
      </div>

      <div class="modal-actions full">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" class="btn primary" id="cloneSubmitBtn">🚀 Criar Nova Edição</button>
      </div>
    </form>
  `,
  );

  const updatePreview = () => {
    const previewEl = $('#cloneTimelinePreview');
    if (!previewEl) return;
    const newStart = $('#cloneFairStart')?.value || '';
    const { payload, delta } = buildClonedFairPayload(f, {
      newName: $('#cloneFairName')?.value,
      newStart,
      daysBetween,
      addDays,
      isoDay,
      d0,
    });
    const phases = [
      ['Antecipação', payload.anticipationStart, payload.anticipationEnd],
      ['Montagem', payload.buildStart, payload.buildEnd],
      ['Evento / Feira', payload.eventStart, payload.eventEnd],
      ['Desmontagem', payload.dismantleStart, payload.dismantleEnd],
    ].filter(([, a, z]) => a || z);
    const fmt = (v) => (fmtDate ? fmtDate(String(v || '').slice(0, 10)) : String(v || '').slice(0, 10));
    previewEl.innerHTML =
      `<div
        style="font-weight:700;color:#1e293b;margin-bottom:4px">📅 Pré-visualização de Datas ${
          delta
            ? `<span
        style="color:#2563eb;font-weight:600">(${delta > 0 ? '+' : ''}${delta} dias)</span>`
            : ''
        }</div>` +
      (phases.length
        ? `<div
          style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:6px">${phases
            .map(
              ([lbl, a, z]) => `<div>
          <small
          style="color:#64748b;display:block">${esc(lbl)}</small><b>${fmt(a)}${z && z !== a ? ` → ${fmt(z)}` : ''}</b>
          </div>`,
            )
            .join('')}</div>`
        : `<div style="color:#64748b">Início previsto: <b>${newStart ? fmt(newStart) : 'Sem data definida'}</b></div>`);
  };

  if ($('#cloneFairStart')) $('#cloneFairStart').oninput = updatePreview;
  if ($('#cloneShift1Year')) {
    $('#cloneShift1Year').onclick = () => {
      if ($('#cloneFairStart')) {
        $('#cloneFairStart').value = suggestNextFairStartDate(baseStart, 'calendar');
        updatePreview();
      }
    };
  }
  if ($('#cloneShift52Weeks')) {
    $('#cloneShift52Weeks').onclick = () => {
      if ($('#cloneFairStart')) {
        $('#cloneFairStart').value = suggestNextFairStartDate(baseStart, 'weekday');
        updatePreview();
      }
    };
  }
  updatePreview();

  const form = $('#fairCloneForm');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#cloneSubmitBtn');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'A clonar estrutura…';
      }
      try {
        const res = await executeFairClone(
          d,
          {
            newName: $('#cloneFairName')?.value,
            newStart: $('#cloneFairStart')?.value,
            cloneProjects: !!$('#cloneOptProjects')?.checked,
            cloneChecklist: !!$('#cloneOptChecklist')?.checked,
            cloneTasksAndDocs: !!$('#cloneOptTasks')?.checked,
            cloneTeam: !!$('#cloneOptTeam')?.checked,
            cloneLogistics: !!$('#cloneOptLogistics')?.checked,
            cloneTravel: !!$('#cloneOptTravel')?.checked,
          },
          ctx,
        );
        closeModal();
        toast('Nova edição criada com toda a estrutura operacional!');
        if (renderFairs) await renderFairs();
        if (openFairDetail) openFairDetail(res.newFairId);
      } catch (err) {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🚀 Criar Nova Edição';
        }
        toast('Erro ao duplicar feira: ' + err.message);
      }
    };
  }
}
