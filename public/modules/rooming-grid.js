// Quadro de quartos na ficha da Feira (formato da folha Excel: NAME · VALOR · ROOM · CHECK-IN · CHECK-OUT).
// Edita-se diretamente e grava sozinho — substitui o caminho +Alojamento → Mapa de quartos → Rooming List.
import { formatMoney } from './money/currency.js';

export const ROOM_TYPES = ['SINGLE', 'TWIN', 'TRIPLE'];
export const roomSlots = (type) => ({ SINGLE: 1, TWIN: 2, TRIPLE: 3 })[String(type || '').toUpperCase()] || 1;

const nights = (a, b) => {
  const s = String(a || '').slice(0, 10),
    e = String(b || '').slice(0, 10);
  if (!s || !e) return 0;
  const n = Math.round((new Date(e + 'T12:00:00') - new Date(s + 'T12:00:00')) / 86400000);
  return n > 0 ? n : 0;
};

export function roomsTotal(rooms = []) {
  return Math.round(rooms.reduce((n, r) => n + (Number(r.price) || 0), 0) * 100) / 100;
}

// Datas de uma pessoa no quarto: as próprias, se tiverem sido alteradas, ou as do hotel.
export function personDates(stay = {}, room = {}, wid = '') {
  const own = (room.dates || {})[wid] || {};
  return { checkin: own.checkin || stay.checkin || '', checkout: own.checkout || stay.checkout || '' };
}

// Sugestão automática: pares em TWIN, um SINGLE ou TRIPLE para o resto.
export function suggestRooms(peopleIds = []) {
  const rooms = [];
  let i = 0,
    n = 1;
  while (i < peopleIds.length) {
    const left = peopleIds.length - i,
      type = left === 1 ? 'SINGLE' : left === 3 ? 'TRIPLE' : 'TWIN',
      cap = roomSlots(type);
    rooms.push({
      id: `room_${Date.now().toString(36)}_${n}`,
      type,
      label: `Quarto ${n}`,
      workerIds: peopleIds.slice(i, i + cap),
    });
    i += cap;
    n++;
  }
  return rooms;
}

export function roomingGridHtml(
  stay = {},
  {
    rooms = [],
    people = [],
    esc = (v) => String(v ?? ''),
    fmtDate = (v) => v || '',
    euro = (v) => formatMoney(v),
  } = {},
) {
  const nameOf = new Map(people.map((p) => [String(p.id), p.name || 'Trabalhador']));
  const assigned = new Set(rooms.flatMap((r) => r.workerIds.map(String)));
  const stayPeople = [...new Set((stay.workerIds || []).map(String))];
  const missing = stayPeople.filter((id) => !assigned.has(id));
  const isAdj = stay.status === 'Adjudicado';
  const total = roomsTotal(rooms);
  const options = (sel) =>
    `<option value="">—</option>${people
      .map(
        (p) => `<option value="${esc(p.id)}"
      ${String(p.id) === String(sel) ? 'selected' : ''}>${esc(p.name || 'Trabalhador')}${assigned.has(String(p.id)) && String(p.id) !== String(sel) ? ' ✓' : ''}</option>`,
      )
      .join('')}`;
  const totalRows = rooms.reduce((n, r) => n + Math.max(roomSlots(r.type), r.workerIds.length), 0) || 1;
  let firstHotelCell = true;
  const body = rooms
    .map((r, ri) => {
      const slots = Math.max(roomSlots(r.type), r.workerIds.length);
      return Array.from({ length: slots }, (_, si) => {
        const wid = r.workerIds[si] || '';
        const dt = personDates(stay, r, wid);
        const changed = wid && (dt.checkin !== (stay.checkin || '') || dt.checkout !== (stay.checkout || ''));
        const hotelCell = firstHotelCell
          ? `<td rowspan="${totalRows}" class="rg-hotel-cell">${esc(stay.hotel || 'Hotel')}</td>`
          : '';
        firstHotelCell = false;
        return `<tr class="${si === 0 ? 'rg-first' : ''} ${ri % 2 ? 'rg-odd' : ''}" data-rg-room="${esc(r.id)}" data-rg-slot="${si}">
        <td class="rg-name"><select data-rg-person aria-label="Pessoa">${options(wid)}</select></td>
        ${
          si === 0
            ? `<td rowspan="${slots}" class="rg-val"><input type="number" min="0" step="0.01" data-rg-price value="${r.price ?? ''}" placeholder="€" aria-label="Valor do quarto"></td>
        <td rowspan="${slots}" class="rg-type"><select data-rg-type
          aria-label="Tipo de quarto">${ROOM_TYPES.map(
            (t) => `<option
          ${t === r.type ? 'selected' : ''}>${t}</option>`,
          ).join('')}</select></td>`
            : ''
        }
        <td class="${changed ? 'rg-changed' : ''}"><input type="date" data-rg-in value="${esc(wid ? dt.checkin : '')}" ${wid ? '' : 'disabled'} aria-label="Check-in"></td>
        <td class="${changed ? 'rg-changed' : ''}"><input type="date" data-rg-out value="${esc(wid ? dt.checkout : '')}" ${wid ? '' : 'disabled'} aria-label="Check-out"></td>
        ${hotelCell}
        ${si === 0 ? `<td rowspan="${slots}" class="rg-del"><button type="button" class="icon-btn danger" data-rg-del title="Remover quarto">×</button></td>` : ''}
      </tr>`;
      }).join('');
    })
    .join('');
  const grandVal = total || Number(stay.costAmount) || 0;
  return (
    `<div class="rg-hotel" data-rg-stay="${esc(stay.id)}">
    <div class="rg-head">
      <div class="rg-title">
        <b>${esc(stay.hotel || 'Hotel')}</b><span>${fmtDate(stay.checkin)} ` +
    `→ ${fmtDate(stay.checkout)}${
      nights(stay.checkin, stay.checkout) ? ` · ${nights(stay.checkin, stay.checkout)} ` + `noites` : ''
    }</span>
        </div>
      <span class="tag ${isAdj ? 'ok' : 'warn'}">${isAdj ? 'Adjudicado' : 'Em cotação'}</span>
      <b class="rg-total" title="${total ? 'Soma dos quartos' : 'Valor do alojamento'}">${grandVal > 0 ? euro(grandVal) : ''}</b>
      <div class="row-actions">${
        !isAdj
          ? `<button class="btn compact primary"
        title="Adjudicar e lançar em Custos"
        data-stay-adjudicate="${esc(stay.id)}">✓ Adjudicar</button>`
          : ''
      }<button class="icon-btn"
        title="Rooming List para o hotel (e-mail / PDF)"
        data-stay-rooming="${esc(stay.id)}">🏨</button><button class="icon-btn"
        title="Editar hotel, datas e valor" data-fair-stay="${esc(stay.id)}">✎</button><button
        class="icon-btn danger" title="Apagar alojamento"
        data-fair-delete="accommodation|${esc(stay.id)}|Alojamento">×</button></div>
    </div>
    <table class="rg-table">
      <thead><tr><th>Name</th><th>Hotel (€)</th><th>Room</th><th>Check-in</th><th>Check-out</th><th>Hotel</th><th></th></tr></thead>
      <tbody>${
        body ||
        `<tr><td colspan="7"
        class="rg-empty">Sem quartos. ${
          stayPeople.length
            ? `Usa "Sugerir quartos" para ` +
              `distribuir ${stayPeople.length} ${stayPeople.length === 1 ? 'pessoa' : 'pessoas'}, ou`
            : 'Usa'
        } + Twin / + Single.</td>
        </tr>`
      }</tbody>
      <tfoot><tr class="rg-tfoot"><th scope="row">Hotel</th><td class="rg-tfoot-total">${grandVal > 0 ? euro(grandVal) : formatMoney(0)}</td><td colspan="5"></td></tr></tfoot>
    </table>
    <div class="rg-foot">
      <button type="button" class="btn compact" data-rg-add="TWIN">+ Twin</button>
      <button type="button" class="btn compact" data-rg-add="SINGLE">+ Single</button>
      <button type="button" class="btn compact" data-rg-add="TRIPLE">+ Triple</button>
      ${stayPeople.length ? `<button type="button" class="btn compact" data-rg-suggest>Sugerir quartos</button>` : ''}
      ${missing.length ? `<small class="bad">Sem quarto: ${missing.map((id) => esc(nameOf.get(id) || 'Trabalhador')).join(', ')}</small>` : ''}
    </div>
  </div>`
  );
}

// Liga o quadro. ctx: { stays, people, api, toast, esc, fmtDate, euro, accommodationRooms, onSaved(stay, previous) }
export function bindRoomingGrid(root, ctx) {
  if (!root) return;
  const { api, toast, accommodationRooms } = ctx;
  const state = new Map(
    ctx.stays.map((s) => [
      String(s.id),
      { stay: { ...s }, rooms: accommodationRooms(s).map((r) => ({ ...r, workerIds: [...r.workerIds] })) },
    ]),
  );
  const timers = new Map();

  const rerender = (id) => {
    const st = state.get(id),
      host = root.querySelector(`[data-rg-stay="${CSS.escape(id)}"]`);
    if (!st || !host) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = roomingGridHtml(st.stay, {
      rooms: st.rooms,
      people: ctx.people,
      esc: ctx.esc,
      fmtDate: ctx.fmtDate,
      euro: ctx.euro,
    });
    host.replaceWith(tmp.firstElementChild);
  };

  const save = (id) => {
    clearTimeout(timers.get(id));
    timers.set(
      id,
      setTimeout(async () => {
        const st = state.get(id);
        const previous = { ...st.stay };
        const rooms = st.rooms.map((r) => {
          const keep = new Set(r.workerIds.map(String));
          const dates = Object.fromEntries(
            Object.entries(r.dates || {}).filter(([w, v]) => keep.has(w) && (v.checkin || v.checkout)),
          );
          const out = { id: r.id, type: r.type, label: r.label, workerIds: r.workerIds.filter(Boolean) };
          if (r.price !== undefined && r.price !== '') out.price = Number(r.price) || 0;
          if (Object.keys(dates).length) out.dates = dates;
          return out;
        });
        const workerIds = [
          ...new Set([
            ...(st.stay.workerIds || []).map(String),
            ...rooms.flatMap((r) => r.workerIds.map(String)),
          ]),
        ];
        const total = roomsTotal(rooms);
        const json = { ...st.stay, rooms, workerIds, ...(total > 0 ? { costAmount: total } : {}) };
        try {
          const res = await api('/records/accommodation/' + encodeURIComponent(id), {
            method: 'PATCH',
            json,
          });
          st.stay = { ...json, ...(res?.item || {}) };
          if (ctx.onSaved) await ctx.onSaved(st.stay, previous);
          root.querySelector(`[data-rg-stay="${CSS.escape(id)}"]`)?.classList.add('rg-saved');
          setTimeout(
            () => root.querySelector(`[data-rg-stay="${CSS.escape(id)}"]`)?.classList.remove('rg-saved'),
            900,
          );
        } catch (e) {
          toast('Não foi possível gravar os quartos: ' + (e?.message || e));
        }
      }, 450),
    );
  };

  const locate = (el) => {
    const hotel = el.closest('[data-rg-stay]');
    if (!hotel) return {};
    const id = hotel.dataset.rgStay,
      st = state.get(id);
    const tr = el.closest('[data-rg-room]');
    const room = tr ? st?.rooms.find((r) => String(r.id) === tr.dataset.rgRoom) : null;
    return { id, st, room, slot: tr ? Number(tr.dataset.rgSlot) : -1 };
  };

  root.addEventListener('change', (e) => {
    const el = e.target;
    const { id, st, room, slot } = locate(el);
    if (!st) return;
    if (el.matches('[data-rg-person]')) {
      const wid = el.value;
      if (wid)
        st.rooms.forEach((r) => {
          r.workerIds = r.workerIds.filter((x) => String(x) !== String(wid));
        });
      const list = [...room.workerIds];
      if (wid) {
        if (slot < list.length) list[slot] = wid;
        else list.push(wid);
      } else list.splice(slot, 1);
      room.workerIds = list.slice(0, Math.max(roomSlots(room.type), list.length));
      if (wid && !(st.stay.workerIds || []).map(String).includes(String(wid)))
        st.stay.workerIds = [...(st.stay.workerIds || []), wid];
      rerender(id);
      save(id);
    } else if (el.matches('[data-rg-type]')) {
      room.type = el.value;
      if (room.workerIds.length > roomSlots(room.type))
        toast(`${room.type}: ficam pessoas a mais neste quarto — retira quem não fica.`);
      rerender(id);
      save(id);
    } else if (el.matches('[data-rg-price]')) {
      room.price = el.value === '' ? '' : Number(el.value);
      const t = roomsTotal(st.rooms);
      const box = root.querySelector(`[data-rg-stay="${CSS.escape(id)}"]`);
      const totalEl = box?.querySelector('.rg-total');
      if (totalEl) totalEl.textContent = t ? ctx.euro(t) : '';
      const tfootEl = box?.querySelector('.rg-tfoot-total');
      if (tfootEl) tfootEl.textContent = ctx.euro(t);
      save(id);
    } else if (el.matches('[data-rg-in],[data-rg-out]')) {
      const wid = room.workerIds[slot];
      if (!wid) return;
      const tr = el.closest('tr');
      const ci = tr.querySelector('[data-rg-in]').value,
        co = tr.querySelector('[data-rg-out]').value;
      if (ci && co && co < ci) {
        toast('O check-out não pode ser antes do check-in.');
        return rerender(id);
      }
      room.dates = { ...(room.dates || {}) };
      if (ci === (st.stay.checkin || '') && co === (st.stay.checkout || '')) delete room.dates[wid];
      else room.dates[wid] = { checkin: ci, checkout: co };
      rerender(id);
      save(id);
    }
  });

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rg-add],[data-rg-del],[data-rg-suggest]');
    if (!b) return;
    const { id, st, room } = locate(b);
    if (!st) return;
    if (b.dataset.rgAdd) {
      st.rooms.push({
        id: `room_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        type: b.dataset.rgAdd,
        label: `Quarto ${st.rooms.length + 1}`,
        workerIds: [],
      });
    } else if (b.hasAttribute('data-rg-del')) {
      if (room.workerIds.length && !confirm('Remover este quarto? As pessoas ficam sem quarto.')) return;
      st.rooms = st.rooms.filter((r) => r !== room);
    } else if (b.hasAttribute('data-rg-suggest')) {
      if (
        st.rooms.some((r) => r.workerIds.length) &&
        !confirm('Substituir os quartos atuais por uma sugestão automática?')
      )
        return;
      st.rooms = suggestRooms([...new Set((st.stay.workerIds || []).map(String))]);
    }
    rerender(id);
    save(id);
  });
}
