// Tabela interativa de Hotel no formato Excel com adjudicação individual por quarto
// Colunas: NAME | HOTEL (€) | ROOM | CHECK-IN | CHECK-OUT | NOME DO HOTEL | ADJ. | ×
import { ROOM_TYPES, roomSlots, suggestRooms } from './rooming-grid.js';
import { formatMoney } from './money/currency.js';
import { hasPricing, nightlyBreakdown, roomCost } from './hotel-rates.js';

export function buildHotelDraftController({
  host,
  people = [],
  defaultHotelInput,
  defaultInInput,
  defaultOutInput,
  totalCostInput,
  readFlightRows,
  esc,
  euro,
  getRates = () => null,
  onRoomsChanged = () => {},
}) {
  let rooms = [];
  const nextId = () => `hr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const workerFlightDates = (wid) => {
    const r = readFlightRows(false).find((x) => String(x.workerId) === String(wid));
    return {
      checkin: r?.out?.date || defaultInInput?.value || '',
      checkout: r?.ret?.date || defaultOutInput?.value || '',
    };
  };

  const formatEur = (n) => (euro ? euro(n) : formatMoney(n));

  const adjudicatedRoomSum = () =>
    Math.round(rooms.filter((r) => r.adjudicated).reduce((s, r) => s + (Number(r.price) || 0), 0) * 100) /
    100;

  const syncCostTotal = () => {
    const sum = rooms.reduce((s, r) => s + (Number(r.price) || 0), 0);
    if (rooms.length && totalCostInput && totalCostInput.dataset.manual !== '1') {
      totalCostInput.value = sum > 0 ? sum.toFixed(2) : '';
    }
    const totCell = host?.querySelector('.rth-tfoot-total');
    if (totCell) {
      const displayVal = sum > 0 ? sum : Number(totalCostInput?.value || 0);
      totCell.textContent = formatEur(displayVal);
    }
    const adjNote = host?.querySelector('.rth-tfoot-adj');
    if (adjNote) {
      const n = rooms.filter((r) => r.adjudicated).length;
      adjNote.textContent = n ? `${n}/${rooms.length} adj. · ${formatEur(adjudicatedRoomSum())}` : '';
    }
  };

  const render = () => {
    if (!host) return;
    const activeSet = new Set(
      rooms.flatMap((r) => r.slots.map((s) => String(s.workerId || '')).filter(Boolean)),
    );
    const personOpts = (selId) =>
      `<option value="">— Selecionar pessoa —</option>` +
      people
        .map(
          (w) =>
            `<option value="${esc(w.id)}" ${String(w.id) === String(selId) ? 'selected' : ''}>` +
            `${esc(w.name)}${activeSet.has(String(w.id)) && String(w.id) !== String(selId) ? ' ✓' : ''}</option>`,
        )
        .join('');

    const totalSlots = rooms.reduce((n, r) => n + Math.max(roomSlots(r.type), r.slots.length), 0) || 1;
    let firstRow = true;

    const bodyHtml = rooms.length
      ? rooms
          .map((r, ri) => {
            const count = Math.max(roomSlots(r.type), r.slots.length);
            while (r.slots.length < count) {
              r.slots.push({
                workerId: '',
                checkin: defaultInInput?.value || '',
                checkout: defaultOutInput?.value || '',
              });
            }
            return Array.from({ length: count }, (_, si) => {
              const slot = r.slots[si];
              const isMergedFirst = si === 0;
              const hotelCell =
                r.hotelName !== undefined
                  ? isMergedFirst
                    ? `<td rowspan="${count}" class="rth-hotel-cell">` +
                      `<input type="text" list="rtHotelList" data-rth-hotel value="${esc(r.hotelName || '')}" ` +
                      `placeholder="${esc(defaultHotelInput?.value || 'Nome do hotel')}"></td>`
                    : ''
                  : firstRow
                    ? `<td rowspan="${totalSlots}"></td>`
                    : '';
              firstRow = false;
              return (
                `<tr class="${isMergedFirst ? 'rg-first' : ''} ${ri % 2 ? 'rg-odd' : ''} ${
                  r.adjudicated ? 'rth-adj-on' : ''
                }" data-rth-room="${esc(r.id)}" data-rth-slot="${si}">` +
                `<td class="rg-name"><select data-rth-person>${personOpts(slot.workerId)}</select></td>` +
                (isMergedFirst
                  ? `<td rowspan="${count}" class="rg-val"><input type="number" min="0" step="0.01" ` +
                    `data-rth-price value="${r.price ?? ''}" placeholder="0.00"></td>` +
                    `<td rowspan="${count}" class="rg-type"><select data-rth-type>${ROOM_TYPES.map(
                      (t) => `<option value="${t}" ${t === r.type ? 'selected' : ''}>${t}</option>`,
                    ).join('')}</select></td>`
                  : '') +
                `<td><input type="date" data-rth-in value="${esc(slot.checkin || '')}"></td>` +
                `<td><input type="date" data-rth-out value="${esc(slot.checkout || '')}"></td>` +
                hotelCell +
                (isMergedFirst
                  ? `<td rowspan="${count}" class="rth-adj"><input type="checkbox" data-rth-adj ` +
                    `aria-label="Adjudicar quarto" title="Adjudicar este quarto" ${
                      r.adjudicated ? 'checked' : ''
                    }></td>` +
                    `<td rowspan="${count}" class="rg-del"><button type="button" class="icon-btn danger" ` +
                    `data-rth-del title="Remover quarto">×</button></td>`
                  : '') +
                `</tr>`
              );
            }).join('');
          })
          .join('')
      : `<tr><td colspan="8" class="rg-empty">Sem quartos adicionados — usa <b>+ TWIN</b>, <b>+ SINGLE</b> ` +
        `ou <b>Sugerir quartos</b> acima.</td></tr>`;

    const sum = rooms.reduce((s, r) => s + (Number(r.price) || 0), 0);
    const totalShown = sum > 0 ? sum : Number(totalCostInput?.value || 0);
    const adjCount = rooms.filter((r) => r.adjudicated).length;
    const adjSummary = adjCount
      ? `${adjCount}/${rooms.length} adj. · ${formatEur(adjudicatedRoomSum())}`
      : '';

    host.innerHTML =
      `<table class="rg-table rth-table">` +
      `<thead><tr><th>NAME</th><th>HOTEL (€)</th><th>ROOM</th><th>CHECK-IN</th><th>CHECK-OUT</th>` +
      `<th>NOME DO HOTEL</th><th title="Adjudicado">ADJ.</th><th></th></tr></thead>` +
      `<tbody>${bodyHtml}</tbody>` +
      `<tfoot><tr class="rth-tfoot"><th scope="row">Hotel</th>` +
      `<td class="rth-tfoot-total">${esc(formatEur(totalShown))}</td>` +
      `<td colspan="6" class="rth-tfoot-adj">${esc(adjSummary)}</td></tr></tfoot>` +
      `</table>`;
    onRoomsChanged();
  };

  // Preço automático de um quarto quando há tarifa por noite e o preço não foi escrito à mão.
  const autoPrice = (room) => {
    const rates = getRates();
    if (!room || room.priceManual || !hasPricing(rates)) return;
    const c = roomCost(room, rates);
    if (!c.nights || !c.stay) return;
    room.price = c.total;
    const inp = host?.querySelector(`[data-rth-room="${CSS.escape(room.id)}"] [data-rth-price]`);
    if (inp) inp.value = c.total;
    syncCostTotal();
  };

  const addRoom = (type = 'TWIN') => {
    const slots = Array.from({ length: roomSlots(type) }, () => ({
      workerId: '',
      checkin: defaultInInput?.value || '',
      checkout: defaultOutInput?.value || '',
    }));
    rooms.push({
      id: nextId(),
      type,
      price: '',
      hotelName: defaultHotelInput?.value?.trim() || '',
      adjudicated: false,
      slots,
    });
    autoPrice(rooms[rooms.length - 1]);
    render();
    syncCostTotal();
  };

  const suggestFromChecked = () => {
    const checkedIds = readFlightRows(true).map((r) => String(r.workerId));
    const list = checkedIds.length ? checkedIds : people.map((w) => String(w.id));
    if (!list.length) return;
    const baseHotel = defaultHotelInput?.value?.trim() || '';
    rooms = suggestRooms(list).map((r) => ({
      id: nextId(),
      type: r.type,
      price: '',
      hotelName: baseHotel,
      adjudicated: false,
      slots: Array.from({ length: Math.max(roomSlots(r.type), r.workerIds.length) }, (_, idx) => {
        const wid = r.workerIds[idx] || '';
        const fd = wid
          ? workerFlightDates(wid)
          : { checkin: defaultInInput?.value || '', checkout: defaultOutInput?.value || '' };
        return { workerId: wid, checkin: fd.checkin, checkout: fd.checkout };
      }),
    }));
    rooms.forEach(autoPrice);
    render();
    syncCostTotal();
  };

  host?.addEventListener('change', (e) => {
    const el = e.target;
    const tr = el.closest('[data-rth-room]');
    if (!tr) return;
    const room = rooms.find((r) => r.id === tr.dataset.rthRoom);
    if (!room) return;
    const si = Number(tr.dataset.rthSlot || 0);
    if (el.matches('[data-rth-person]')) {
      const wid = el.value;
      if (wid) {
        const fd = workerFlightDates(wid);
        if (!room.slots[si].checkin) room.slots[si].checkin = fd.checkin;
        if (!room.slots[si].checkout) room.slots[si].checkout = fd.checkout;
      }
      room.slots[si].workerId = wid;
      autoPrice(room);
      render();
    } else if (el.matches('[data-rth-type]')) {
      room.type = el.value;
      const needed = roomSlots(room.type);
      while (room.slots.length < needed) {
        room.slots.push({
          workerId: '',
          checkin: defaultInInput?.value || '',
          checkout: defaultOutInput?.value || '',
        });
      }
      if (room.slots.length > needed) room.slots = room.slots.slice(0, needed);
      autoPrice(room);
      render();
    } else if (el.matches('[data-rth-in]')) {
      room.slots[si].checkin = el.value;
      autoPrice(room);
      onRoomsChanged();
    } else if (el.matches('[data-rth-out]')) {
      room.slots[si].checkout = el.value;
      autoPrice(room);
      onRoomsChanged();
    } else if (el.matches('[data-rth-hotel]')) {
      room.hotelName = el.value.trim();
    } else if (el.matches('[data-rth-adj]')) {
      room.adjudicated = el.checked;
      tr.classList.toggle('rth-adj-on', room.adjudicated);
      syncCostTotal();
    }
  });

  host?.addEventListener('input', (e) => {
    const el = e.target;
    const tr = el.closest('[data-rth-room]');
    if (!tr) return;
    const room = rooms.find((r) => r.id === tr.dataset.rthRoom);
    if (!room) return;
    if (el.matches('[data-rth-price]')) {
      room.price = el.value === '' ? '' : Number(el.value);
      room.priceManual = el.value !== '';
      syncCostTotal();
    } else if (el.matches('[data-rth-hotel]')) {
      room.hotelName = el.value.trim();
    }
  });

  host?.addEventListener('click', (e) => {
    const del = e.target.closest('[data-rth-del]');
    if (!del) return;
    const tr = del.closest('[data-rth-room]');
    if (!tr) return;
    rooms = rooms.filter((r) => r.id !== tr.dataset.rthRoom);
    render();
    syncCostTotal();
  });

  const buildPayloads = (fallbackHotel = '', fallbackIn = '', fallbackOut = '') => {
    if (!rooms.length) return [];
    const byHotel = new Map();
    rooms.forEach((r, idx) => {
      const hName = (r.hotelName || fallbackHotel || '').trim();
      if (!hName) return;
      if (!byHotel.has(hName)) byHotel.set(hName, []);
      byHotel.get(hName).push({ r, idx });
    });
    const out = [];
    for (const [hotelName, entries] of byHotel.entries()) {
      const mappedRooms = entries.map(({ r }, i) => {
        const wids = r.slots.map((s) => s.workerId).filter(Boolean);
        const dates = {};
        for (const s of r.slots) {
          if (s.workerId && (s.checkin || s.checkout)) {
            dates[String(s.workerId)] = { checkin: s.checkin || '', checkout: s.checkout || '' };
          }
        }
        const rid =
          r.id && !String(r.id).startsWith('hr_') ? r.id : `room_${Date.now().toString(36)}_${i + 1}`;
        return {
          id: rid,
          type: r.type,
          label: `Quarto ${i + 1}`,
          workerIds: wids,
          adjudicated: !!r.adjudicated,
          ...(r.price !== '' && r.price !== undefined ? { price: Number(r.price) || 0 } : {}),
          ...(Object.keys(dates).length ? { dates } : {}),
        };
      });
      const allDates = entries
        .flatMap(({ r }) => r.slots)
        .flatMap((s) => [s.checkin, s.checkout])
        .filter(Boolean);
      const ins = entries
        .flatMap(({ r }) => r.slots.map((s) => s.checkin))
        .filter(Boolean)
        .sort();
      const outs = entries
        .flatMap(({ r }) => r.slots.map((s) => s.checkout))
        .filter(Boolean)
        .sort();
      const workerIds = [...new Set(mappedRooms.flatMap((r) => r.workerIds))];
      const total = Math.round(mappedRooms.reduce((n, r) => n + (Number(r.price) || 0), 0) * 100) / 100;
      const adjudicatedCost =
        Math.round(
          mappedRooms.filter((r) => r.adjudicated).reduce((n, r) => n + (Number(r.price) || 0), 0) * 100,
        ) / 100;
      const hasAdjudicated = mappedRooms.some((r) => r.adjudicated);
      const allAdjudicated = mappedRooms.length > 0 && mappedRooms.every((r) => r.adjudicated);
      const stayId = entries.map(({ r }) => r.stayId).find(Boolean) || '';
      out.push({
        stayId,
        hotel: hotelName,
        checkin: ins[0] || fallbackIn || '',
        checkout: outs[outs.length - 1] || fallbackOut || (allDates.length ? '' : ''),
        rooms: mappedRooms,
        workerIds,
        costAmount: total,
        adjudicatedCost,
        hasAdjudicated,
        allAdjudicated,
      });
    }
    return out;
  };

  const applyHotelToAll = (name = '') => {
    const clean = String(name || defaultHotelInput?.value || '').trim();
    if (!clean || !rooms.length) return false;
    rooms.forEach((r) => {
      r.hotelName = clean;
    });
    render();
    return true;
  };

  const loadFromAccommodations = (stays = []) => {
    const active = (stays || []).filter((s) => !s.archived);
    if (!active.length) return false;
    const first = active[0];
    if (defaultHotelInput && !defaultHotelInput.value) defaultHotelInput.value = first.hotel || '';
    if (defaultInInput && !defaultInInput.value) defaultInInput.value = first.checkin || '';
    if (defaultOutInput && !defaultOutInput.value) defaultOutInput.value = first.checkout || '';
    const sumCosts = active.reduce((s, x) => s + (Number(x.costAmount) || 0), 0);
    if (totalCostInput && sumCosts > 0) totalCostInput.value = sumCosts.toFixed(2);
    rooms = [];
    for (const s of active) {
      const list =
        Array.isArray(s.rooms) && s.rooms.length ? s.rooms : suggestRooms((s.workerIds || []).map(String));
      const useList = list.length ? list : [{ type: 'TWIN', workerIds: [] }];
      useList.forEach((rm, ri) => {
        const type = String(rm.type || 'TWIN').toUpperCase();
        const wids = Array.isArray(rm.workerIds) ? rm.workerIds.map(String) : [];
        const slotsCount = Math.max(roomSlots(type), wids.length);
        const fallbackPrice =
          rm.price != null && rm.price !== ''
            ? Number(rm.price)
            : useList.length === 1 && Number(s.costAmount) > 0
              ? Number(s.costAmount)
              : '';
        rooms.push({
          id: rm.id || nextId(),
          stayId: ri === 0 ? s.id : '',
          type,
          price: fallbackPrice,
          priceManual: fallbackPrice !== '',
          hotelName: s.hotel || '',
          adjudicated: rm.adjudicated !== undefined ? !!rm.adjudicated : s.status === 'Adjudicado',
          slots: Array.from({ length: slotsCount }, (_, idx) => {
            const wid = wids[idx] || '';
            const own = (rm.dates || {})[wid] || {};
            return {
              workerId: wid,
              checkin: own.checkin || s.checkin || '',
              checkout: own.checkout || s.checkout || '',
            };
          }),
        });
      });
    }
    render();
    syncCostTotal();
    return true;
  };

  // Tarifa por noite: preço de cada quarto = noites × tarifa do tipo + taxa turística × pessoas × noites.
  // Quartos com preço escrito à mão (priceManual) não mudam.
  const applyRates = ({ force = false } = {}) => {
    const rates = getRates();
    if (!hasPricing(rates)) return 0;
    let n = 0;
    for (const r of rooms) {
      if (r.priceManual && !force) continue;
      const c = roomCost(r, rates);
      if (!c.nights || !c.stay) continue;
      r.price = c.total;
      if (force) r.priceManual = false;
      n++;
    }
    render();
    syncCostTotal();
    return n;
  };
  const breakdown = () => nightlyBreakdown(rooms, getRates() || {});

  render();
  return {
    addRoom,
    applyRates,
    breakdown,
    suggestFromChecked,
    applyHotelToAll,
    loadFromAccommodations,
    syncCostTotal,
    hasRooms: () => rooms.length > 0,
    buildPayloads,
  };
}
