// Pré-carregamento e reconciliação persistente in-place do Quadro Único "✈️ Deslocações da Equipa".
import { syncEntityAdjudicationCost } from './money/adjudication.js';
import { suggestRooms } from './rooming-grid.js';

async function deleteLinkedCost(fairId, entityType, entityId, costs, api) {
  for (const c of (costs || []).filter(
    (x) =>
      !x.archived &&
      String(x.fairId) === String(fairId) &&
      x.linkedEntityType === entityType &&
      String(x.linkedEntityId) === String(entityId),
  )) {
    await api('/records/cost/' + encodeURIComponent(c.id), { method: 'DELETE' }).catch(() => {});
  }
}

function matchRecord(list, usedIds, matcher) {
  const hit = list.find((x) => !usedIds.has(String(x.id)) && matcher(x));
  if (hit) usedIds.add(String(hit.id));
  return hit || null;
}

export function fillFlightRowFromRecords({ tr, stopTr, wid, outRec, retRec, syncStopBadge }) {
  const fillLeg = (leg, rec) => {
    if (!rec) return 0;
    const sd = rec.stopoverDetail || {};
    const via = sd.airport || (rec.stopover ? String(rec.stopover).split('(')[0].trim() : '');
    const set = (f, val) => {
      const el = tr.querySelector(`[data-rt="${leg}.${f}"]`);
      if (el) el.value = val || '';
    };
    set('flight', rec.flightNumber || '');
    set('date', rec.date || '');
    set('from', rec.origin || rec.from || '');
    set('to', rec.destination || rec.to || '');
    set('time', rec.time || '');
    set('arrivalTime', rec.arrivalTime || '');
    set('bag', (rec.passengerBaggage || {})[wid] || '');
    if (stopTr) {
      const setSub = (f, val) => {
        const el = stopTr.querySelector(`[data-rt-sub="${leg}.${f}"]`);
        if (el) el.value = val || '';
      };
      setSub('via', via);
      setSub('viaFlight', sd.flight || '');
      setSub('viaTime', sd.time || '');
      setSub('viaArrival', sd.arrivalTime || '');
      const l1Arr = stopTr.querySelector(`[data-rt-sub-leg1-arr="${leg}"]`);
      if (l1Arr) l1Arr.value = rec.arrivalTime || '';
    }
    const pp = Number((rec.passengerPrices || {})[wid] || 0);
    const singlePaxCost =
      !Object.keys(rec.passengerPrices || {}).length &&
      (rec.workerIds || []).length === 1 &&
      Number(rec.costAmount) > 0
        ? Number(rec.costAmount)
        : 0;
    const val = pp || singlePaxCost;
    const priceEl = tr.querySelector(`[data-rt-price="${leg}"]`);
    if (priceEl && val > 0) {
      priceEl.value = val.toFixed(2);
      return val;
    }
    return 0;
  };
  const pOut = fillLeg('out', outRec);
  const pRet = fillLeg('ret', retRec);
  if (pOut + pRet > 0) {
    const totEl = tr.querySelector('[data-rt-price="total"]');
    if (totEl) totEl.value = (pOut + pRet).toFixed(2);
  }
  const adjEl = tr.querySelector('[data-rt-adj]');
  if (adjEl) {
    adjEl.checked = (outRec || retRec)?.status === 'Adjudicado';
    tr.classList.toggle('rt-row-adj', adjEl.checked);
  }
  if (stopTr) syncStopBadge(stopTr);
}

export function prefillRoundTripBoard({
  $,
  $$,
  activeTravels = [],
  activeStays = [],
  activeCars = [],
  hotelDraft,
  carDraft,
  syncStopBadge,
  addExtraFlightRow,
}) {
  if (activeTravels.length) {
    $('#rtCompany').value = activeTravels.find((t) => t.company)?.company || '';
    $('#rtRef').value = activeTravels.find((t) => t.ref)?.ref || '';
    const sumFlights = activeTravels.reduce((s, t) => s + (Number(t.costAmount) || 0), 0);
    if (sumFlights > 0) $('#rtCost').value = sumFlights.toFixed(2);
    const hasPerPaxPrices = activeTravels.some((t) => Object.keys(t.passengerPrices || {}).length > 0);
    if (!hasPerPaxPrices && sumFlights > 0) $('#rtCost').dataset.manual = '1';

    $$('[data-rt-worker]').forEach((tr) => {
      const wid = String(tr.dataset.rtWorker);
      const stopTr = $(`[data-rt-stop-row="${CSS.escape(wid)}"]`);
      const outs = activeTravels.filter(
        (t) =>
          (t.workerIds || [t.workerId]).map(String).includes(wid) && !/volta/i.test(String(t.type || '')),
      );
      const rets = activeTravels.filter(
        (t) => (t.workerIds || [t.workerId]).map(String).includes(wid) && /volta/i.test(String(t.type || '')),
      );
      const firstOut =
        outs.find((o) => rets.some((r) => (r.status || 'Em Cotação') === (o.status || 'Em Cotação'))) ||
        outs[0] ||
        null;
      const firstRet = firstOut
        ? rets.find((r) => (r.status || 'Em Cotação') === (firstOut.status || 'Em Cotação')) || null
        : rets[0] || null;
      fillFlightRowFromRecords({ tr, stopTr, wid, outRec: firstOut, retRec: firstRet, syncStopBadge });

      const extraPairs = [];
      const remOuts = outs.filter((o) => o !== firstOut);
      const remRets = rets.filter((r) => r !== firstRet);
      for (const o of remOuts) extraPairs.push({ outRec: o, retRec: null });
      for (const r of remRets) {
        const rSt = r.status || 'Em Cotação';
        const target = extraPairs.find((p) => !p.retRec && (p.outRec?.status || 'Em Cotação') === rSt);
        if (target) target.retRec = r;
        else extraPairs.push({ outRec: null, retRec: r });
      }
      for (const pair of extraPairs) {
        addExtraFlightRow?.({ workerId: wid, outRec: pair.outRec, retRec: pair.retRec });
      }
    });
  }

  hotelDraft.loadFromAccommodations(activeStays);
  carDraft.loadFromCars(activeCars);
}

export async function persistRoundTripBoard({
  fid,
  api,
  costs,
  legs,
  rawRows,
  activeTravels,
  activeStays,
  activeCars,
  hotelSup,
  hotelPayloads,
  desiredCars,
  fields,
}) {
  const { costAmount, company, supplierId, ref, hotel, hotelIn, hotelOut, hotelCost } = fields;
  const ids = [...new Set(rawRows.map((r) => String(r.workerId)).filter(Boolean))];
  const done = [];
  const usedTravelIds = new Set();
  const staged = [];

  for (const l of legs) {
    for (const g of l.groups) {
      const wantStatus = g.adjudicated ? 'Adjudicado' : 'Em Cotação';
      const prev =
        matchRecord(
          activeTravels,
          usedTravelIds,
          (t) =>
            t.type === l.type &&
            t.date === g.date &&
            String(t.flightNumber || '') === String(g.flightNumber || '') &&
            (t.status || 'Em Cotação') === wantStatus,
        ) ||
        matchRecord(
          activeTravels,
          usedTravelIds,
          (t) => t.type === l.type && (t.date === g.date || t.origin === g.origin),
        ) ||
        matchRecord(activeTravels, usedTravelIds, (t) => t.type === l.type);
      staged.push({ type: l.type, g, prev, cost: g.legTotal > 0 ? g.legTotal : 0 });
    }
  }

  const allocatedByRows = staged.reduce((s, x) => s + x.cost, 0);
  let remainingTop = Math.max(0, Math.round((costAmount - allocatedByRows) * 100) / 100);
  for (const item of staged) {
    if (item.cost > 0 || remainingTop <= 0) continue;
    if (item.prev && Number(item.prev.costAmount) > 0) {
      const take = Math.min(Number(item.prev.costAmount), remainingTop);
      item.cost = take;
      remainingTop = Math.round((remainingTop - take) * 100) / 100;
    }
  }
  if (remainingTop > 0) {
    const firstZero = staged.find((x) => x.cost === 0) || staged[0];
    if (firstZero) firstZero.cost = Math.round((firstZero.cost + remainingTop) * 100) / 100;
  }

  for (const { type, g, prev, cost: finalCost } of staged) {
    const status = g.adjudicated ? 'Adjudicado' : 'Em Cotação';
    const isAdj = g.adjudicated;
    const passengerStatus = Object.fromEntries(
      g.workerIds.map((id) => {
        const oldSt = prev?.passengerStatus?.[id];
        if (isAdj) return [id, oldSt && oldSt !== 'Por tratar' ? oldSt : 'Emitida'];
        return [
          id,
          oldSt === 'Emitida' && prev?.status === 'Adjudicado' ? 'Por tratar' : oldSt || 'Por tratar',
        ];
      }),
    );
    const body = {
      ...(prev || {}),
      fairId: fid,
      type,
      supplierId,
      company,
      ref,
      date: g.date,
      time: g.time,
      arrivalTime: g.arrivalTime || '',
      flightNumber: g.flightNumber,
      origin: g.origin,
      stopover: g.stopover,
      ...(g.stopoverDetail ? { stopoverDetail: g.stopoverDetail } : {}),
      destination: g.destination,
      workerIds: g.workerIds,
      passengerStatus,
      passengerBaggage: g.baggage,
      ...(Object.keys(g.passengerPrices || {}).length ? { passengerPrices: g.passengerPrices } : {}),
      status,
      costAmount: finalCost,
    };
    if (!g.stopoverDetail) delete body.stopoverDetail;
    const saved = prev
      ? (await api('/records/travel/' + encodeURIComponent(prev.id), { method: 'PATCH', json: body }))
          ?.item || {
          ...body,
          id: prev.id,
        }
      : (await api('/records/travel', { method: 'POST', json: body }))?.item;
    if (saved?.id) {
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'travel',
        entityType: 'travel',
        entityId: saved.id,
        supplierId,
        vendor: company,
        description: `${saved.type || 'Voo'} ${saved.flightNumber || company || ''}`.trim(),
        amount: finalCost,
        isAdjudicated: isAdj && finalCost > 0,
        costs,
        api,
      });
    }
  }
  for (const oldTr of activeTravels.filter((x) => !usedTravelIds.has(String(x.id)))) {
    await api('/records/travel/' + encodeURIComponent(oldTr.id), { method: 'DELETE' });
    await deleteLinkedCost(fid, 'travel', oldTr.id, costs, api);
  }
  if (staged.length) done.push(staged.length === 1 ? '1 voo' : `${staged.length} voos`);

  const desiredHotels = hotelPayloads.length
    ? hotelPayloads
    : hotel
      ? [
          {
            hotel,
            checkin: hotelIn,
            checkout: hotelOut,
            costAmount: hotelCost,
            adjudicatedCost: 0,
            hasAdjudicated: false,
            allAdjudicated: false,
            workerIds: ids,
            rooms: suggestRooms(ids),
          },
        ]
      : [];
  const usedStayIds = new Set();
  for (const hp of desiredHotels) {
    const hs = hotelSup.find((s) => s.name === hp.hotel);
    const prev =
      (hp.stayId && matchRecord(activeStays, usedStayIds, (s) => String(s.id) === String(hp.stayId))) ||
      matchRecord(
        activeStays,
        usedStayIds,
        (s) => String(s.hotel || '').toLowerCase() === hp.hotel.toLowerCase(),
      ) ||
      matchRecord(activeStays, usedStayIds, () => true);
    const isAdj = Boolean(hp.hasAdjudicated);
    const adjCost =
      hp.adjudicatedCost > 0
        ? hp.adjudicatedCost
        : hp.allAdjudicated && hp.costAmount > 0
          ? hp.costAmount
          : 0;
    const status = isAdj ? 'Adjudicado' : 'Em Cotação';
    const body = {
      ...(prev || {}),
      fairId: fid,
      supplierId: hs?.id || prev?.supplierId || '',
      hotel: hp.hotel,
      checkin: hp.checkin,
      checkout: hp.checkout,
      costAmount: hp.costAmount,
      adjudicatedAmount: isAdj ? adjCost : 0,
      status,
      workerIds: hp.workerIds.length ? hp.workerIds : ids,
      rooms: hp.rooms,
    };
    const st = prev
      ? (
          await api('/records/accommodation/' + encodeURIComponent(prev.id), {
            method: 'PATCH',
            json: body,
          })
        )?.item || { ...body, id: prev.id }
      : (await api('/records/accommodation', { method: 'POST', json: body }))?.item;
    if (st?.id) {
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'hotel',
        entityType: 'accommodation',
        entityId: st.id,
        supplierId: body.supplierId,
        vendor: hp.hotel,
        description: `Alojamento ${hp.hotel}`,
        amount: adjCost,
        isAdjudicated: isAdj && adjCost > 0,
        costs,
        api,
      });
    }
  }
  for (const oldSt of activeStays.filter((x) => !usedStayIds.has(String(x.id)))) {
    await api('/records/accommodation/' + encodeURIComponent(oldSt.id), { method: 'DELETE' });
    await deleteLinkedCost(fid, 'accommodation', oldSt.id, costs, api);
  }
  if (desiredHotels.length) done.push(desiredHotels.length > 1 ? `${desiredHotels.length} hotéis` : 'hotel');

  const usedCarIds = new Set();
  const validCars = (desiredCars || []).filter((c) => c.company || c.vanType || c.cost > 0);
  for (let carIdx = 0; carIdx < validCars.length; carIdx++) {
    const c = validCars[carIdx];
    const prevCar = c.id
      ? matchRecord(activeCars, usedCarIds, (x) => String(x.id) === String(c.id))
      : matchRecord(
          activeCars,
          usedCarIds,
          (x) => String(x.rentalCompany || '').toLowerCase() === c.company.toLowerCase(),
        );
    const isAdj = Boolean(c.adjudicated);
    const body = {
      ...(prevCar || {}),
      fairId: fid,
      docType: 'support_van',
      ownership: 'Aluguer (Rent-a-Car)',
      sortOrder: carIdx,
      vanType: c.vanType,
      plate: prevCar?.plate || '',
      rentalCompany: c.company || 'Rent-a-car',
      rentalRef: c.ref,
      rentalCost: c.cost,
      pickupDate: c.pickupDate,
      pickupTime: c.pickupTime,
      pickupLocation: c.pickupLocation,
      returnDate: c.returnDate,
      returnTime: c.returnTime,
      returnLocation: c.returnLocation,
      passengerIds: ids.length ? ids : prevCar?.passengerIds || [],
      status: isAdj ? 'Adjudicado' : 'Em Cotação',
    };
    const savedCar = prevCar
      ? (
          await api('/records/fair_transport_doc/' + encodeURIComponent(prevCar.id), {
            method: 'PATCH',
            json: body,
          })
        )?.item || { ...body, id: prevCar.id }
      : (await api('/records/fair_transport_doc', { method: 'POST', json: body }))?.item;
    if (savedCar?.id) {
      await syncEntityAdjudicationCost({
        fairId: fid,
        rubricKey: 'mobility',
        entityType: 'support_van',
        entityId: savedCar.id,
        vendor: body.rentalCompany,
        description: `Rent-a-car ${body.rentalCompany}`,
        amount: c.cost,
        isAdjudicated: isAdj && c.cost > 0,
        costs,
        api,
      });
    }
  }
  for (const oldCar of activeCars.filter((x) => !usedCarIds.has(String(x.id)))) {
    await api('/records/fair_transport_doc/' + encodeURIComponent(oldCar.id), { method: 'DELETE' });
    await deleteLinkedCost(fid, 'support_van', oldCar.id, costs, api);
  }
  if (validCars.length) done.push(validCars.length > 1 ? `${validCars.length} carros` : 'rent-a-car');

  return done;
}
