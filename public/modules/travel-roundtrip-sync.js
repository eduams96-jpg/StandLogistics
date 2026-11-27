// Pré-carregamento e reconciliação persistente in-place do Quadro Único "✈️ Deslocações da Equipa".
import { syncEntityAdjudicationCost } from './money/adjudication.js';
import { suggestRooms } from './rooming-grid.js';
import { costHasInvoice } from './money/adjudication-plan.js';
import { cardKey, cardsFromTravels, flightChanged } from './flight-cards.js';

// Ao eliminar viagem/alojamento/rent-a-car, o servidor trata o custo ligado (apaga, ou mantém se faturado).

function matchRecord(list, usedIds, matcher) {
  const hit = list.find((x) => !usedIds.has(String(x.id)) && matcher(x));
  if (hit) usedIds.add(String(hit.id));
  return hit || null;
}

// Valor normalizado para comparar registos: vazio/null/false/0/{} iguais, números como números, chaves ordenadas.
function canon(v) {
  if (v == null || v === '' || v === false || v === 0) return '';
  if (Array.isArray(v)) return v.map(canon);
  if (typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) if (canon(v[k]) !== '') out[k] = canon(v[k]);
    return Object.keys(out).length ? out : '';
  }
  if (typeof v === 'string') {
    const t = v.trim();
    return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : t;
  }
  return v;
}
// O registo já tem tudo o que se ia gravar: não se reescreve (nem o custo ligado).
export function sameRecord(prev, body, skip = []) {
  if (!prev) return false;
  return Object.keys(body)
    .filter((k) => !skip.includes(k))
    .every((k) => JSON.stringify(canon(prev[k])) === JSON.stringify(canon(body[k])));
}

// Voos adjudicados cujo custo ligado já tem fatura (as pessoas e o preço deixam de poder mudar).
export function invoicedTravelIds({ travels = [], costs = [], invoices = [] } = {}) {
  const ids = new Set();
  for (const t of travels) {
    if (t.archived || t.status !== 'Adjudicado') continue;
    const cost = costs.find(
      (c) => !c.archived && c.linkedEntityType === 'travel' && String(c.linkedEntityId) === String(t.id),
    );
    if (cost && costHasInvoice(cost, invoices)) ids.add(String(t.id));
  }
  return ids;
}

// Cartões de voos faturados em que as pessoas ou o preço mudaram: gravar tem de ser bloqueado.
export function invoicedFlightChanges({ cards = [], travels = [], costs = [], invoices = [] } = {}) {
  const locked = invoicedTravelIds({ travels, costs, invoices });
  if (!locked.size) return [];
  const before = new Map(
    cardsFromTravels(travels.filter((t) => locked.has(String(t.id)))).map((c) => [c.recordId, c]),
  );
  return cards.filter(
    (c) => c.recordId && before.has(String(c.recordId)) && flightChanged(before.get(String(c.recordId)), c),
  );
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
  let written = 0;
  let removed = 0;
  const usedTravelIds = new Set();
  const staged = [];

  for (const l of legs) {
    for (const g of l.groups) {
      const wantStatus = g.adjudicated ? 'Adjudicado' : 'Em Cotação';
      // Cartões de voo: cada cartão é o seu registo (um cartão novo cria um registo novo).
      const prev = g.fromCards
        ? g.recordId
          ? matchRecord(activeTravels, usedTravelIds, (t) => String(t.id) === String(g.recordId))
          : null
        : matchRecord(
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
    // Cartão igual ao registo: não se reescreve o registo nem o custo ligado.
    const prevCard = g.fromCards && prev ? cardsFromTravels([prev])[0] : null;
    if (prevCard && g.cardKey && g.cardKey === cardKey(prevCard)) continue;
    written++;
    // Pessoas e preços iguais (mudou outro campo): o custo e os preços do registo ficam exatos (sem cêntimos a menos).
    const samePrice =
      prevCard &&
      !flightChanged(prevCard, { workerIds: g.workerIds, passengerPrices: g.passengerPrices, price: 0 });
    const cost = samePrice ? Number(prev.costAmount) || 0 : finalCost;
    const status = g.adjudicated ? 'Adjudicado' : 'Em Cotação';
    const isAdj = g.adjudicated;
    // Cartões: o estado escolhido por pessoa vale; só muda sozinho quando a adjudicação do voo muda.
    const wasAdj = prev?.status === 'Adjudicado';
    const passengerStatus = Object.fromEntries(
      g.workerIds.map((id) => {
        if (g.fromCards) {
          const st = g.passengerStatus?.[id] || 'Por tratar';
          if (isAdj && !wasAdj && st === 'Por tratar') return [id, 'Emitida'];
          if (!isAdj && wasAdj && st === 'Emitida') return [id, 'Por tratar'];
          return [id, st];
        }
        const oldSt = g.passengerStatus?.[id] ?? prev?.passengerStatus?.[id];
        if (isAdj) return [id, oldSt && oldSt !== 'Por tratar' ? oldSt : 'Emitida'];
        return [
          id,
          oldSt === 'Emitida' && prev?.status === 'Adjudicado' ? 'Por tratar' : oldSt || 'Por tratar',
        ];
      }),
    );
    const own = g.fromCards ? { supplierId: g.supplierId, company: g.company, ref: g.ref } : {};
    const body = {
      ...(prev || {}),
      fairId: fid,
      type,
      supplierId,
      company,
      ref,
      ...own,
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
      ...(g.fromCards || Object.keys(g.passengerPrices || {}).length
        ? { passengerPrices: samePrice ? prev.passengerPrices || {} : g.passengerPrices || {} }
        : {}),
      status,
      costAmount: cost,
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
        supplierId: body.supplierId,
        vendor: body.company,
        description: `${saved.type || 'Voo'} ${saved.flightNumber || body.company || ''}`.trim(),
        amount: cost,
        isAdjudicated: isAdj && cost > 0,
        costs,
        api,
      });
    }
  }
  for (const oldTr of activeTravels.filter((x) => !usedTravelIds.has(String(x.id)))) {
    await api('/records/travel/' + encodeURIComponent(oldTr.id), { method: 'DELETE' });
    removed++;
  }
  // Só conta o que foi mesmo escrito (cartões iguais ao registo não se gravam).
  if (written) done.push(written === 1 ? '1 voo' : `${written} voos`);
  if (removed) done.push(removed === 1 ? '1 voo eliminado' : `${removed} voos eliminados`);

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
  const flightsWritten = written;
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
    if (sameRecord(prev, body)) continue;
    written++;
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
  let staysRemoved = 0;
  for (const oldSt of activeStays.filter((x) => !usedStayIds.has(String(x.id)))) {
    await api('/records/accommodation/' + encodeURIComponent(oldSt.id), { method: 'DELETE' });
    staysRemoved++;
  }
  const hotelsWritten = written - flightsWritten;
  if (hotelsWritten) done.push(hotelsWritten > 1 ? `${hotelsWritten} hotéis` : 'hotel');
  if (staysRemoved) done.push(staysRemoved === 1 ? '1 hotel eliminado' : `${staysRemoved} hotéis eliminados`);

  let carsWritten = 0;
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
    // Passageiros do carro só se refrescam quando algum voo mudou (gravar sem mexer não escreve o carro).
    if (sameRecord(prevCar, body, flightsWritten || removed ? [] : ['passengerIds'])) continue;
    carsWritten++;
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
  let carsRemoved = 0;
  for (const oldCar of activeCars.filter((x) => !usedCarIds.has(String(x.id)))) {
    await api('/records/fair_transport_doc/' + encodeURIComponent(oldCar.id), { method: 'DELETE' });
    carsRemoved++;
  }
  if (carsWritten) done.push(carsWritten > 1 ? `${carsWritten} carros` : 'rent-a-car');
  if (carsRemoved) done.push(carsRemoved === 1 ? '1 carro eliminado' : `${carsRemoved} carros eliminados`);

  return done;
}
