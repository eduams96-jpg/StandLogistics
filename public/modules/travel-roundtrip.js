// Quadro de Deslocações da Equipa: barra de resumo e separadores Voos · Hotel · Carro · Quadro final.
// Voos: um cartão por voo com as pessoas que vão nele (flight-cards-ui.js); hotel em formato Excel
// (adjudicação por quarto) e multi rent-a-car com horários e adjudicação por carro.
import { groupTravelLegs } from './travel-leg-groups.js';
import { buildHotelDraftController } from './travel-hotel-draft.js';
import { setupHotelRates } from './hotel-rates-ui.js';
import { buildCarDraftController } from './travel-car-draft.js';
import { persistRoundTripBoard, invoicedFlightChanges, invoicedTravelIds } from './travel-roundtrip-sync.js';
import {
  boardSummary,
  cardKey,
  cardTotal,
  cardsFromTravels,
  legsFromCards,
  shownTotal,
} from './flight-cards.js';
import {
  FC_INVOICED_WARN,
  addFlightCard,
  focusFlightCard,
  readFlightCards,
  renderFlightCards,
} from './flight-cards-ui.js';
import { boardFinalHtml, personMapRows } from './travel-person-map.js';
import { euro as formatEuro, fmtDate } from './core-ui.js';

export { groupTravelLegs };

export function hotelDatesFromLegs(rows = []) {
  const outs = rows
    .map((r) => r.out?.date)
    .filter(Boolean)
    .sort();
  const rets = rows
    .map((r) => r.ret?.date)
    .filter(Boolean)
    .sort();
  return { checkin: outs[0] || '', checkout: rets[rets.length - 1] || '' };
}

// Uma linha por pessoa com a ida mais cedo e a volta mais tarde (hotel e rent-a-car leem as datas daqui).
function rowsFromCards(cards, people, onlyOn) {
  const legOf = (leg, wid, last) => {
    const list = cards
      .filter((c) => c.leg === leg && c.workerIds.includes(wid))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const c = last ? list[list.length - 1] : list[0];
    return c ? { date: c.date, time: c.time, from: c.origin, to: c.destination } : {};
  };
  return people
    .map((w) => String(w.id))
    .filter((wid) => !onlyOn || cards.some((c) => c.workerIds.includes(wid)))
    .map((wid) => ({ workerId: wid, out: legOf('out', wid, false), ret: legOf('ret', wid, true) }));
}

const emptyCard = (c) =>
  !c.recordId && !c.workerIds.length && !c.flightNumber && !c.date && !c.origin && !c.destination;

const TABS = [
  ['voos', '✈️ Voos'],
  ['hotel', '🏨 Hotel'],
  ['carro', '🚗 Carro'],
  ['final', '📋 Quadro final'],
];

function boardHtml({ esc, hotelSup }) {
  const tab = ([k, label], i) =>
    `<button type="button" role="tab" id="rtTab-${k}" aria-controls="rtPanel-${k}" data-rt-tab="${k}" ` +
    `aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${label}</button>`;
  const panel = (k, html) =>
    `<section role="tabpanel" id="rtPanel-${k}" aria-labelledby="rtTab-${k}" data-rt-panel="${k}"` +
    `${k === 'voos' ? '' : ' hidden'}>${html}</section>`;
  const hotel = `<fieldset class="rt-box rt-hotel-box" id="rtHotelBox">
        <legend>🏨 Hotel <small>formato Excel · adjudicação por quarto</small></legend>
        <div class="rth-top">
          <label class="rth-wide">Hotel padrão<input id="rtHotel" list="rtHotelList" placeholder="Nome do hotel">
            <datalist id="rtHotelList">${hotelSup.map((s) => `<option value="${esc(s.name)}"></option>`).join('')}</datalist></label>
          <label>Check-in padrão<input id="rtHotelIn" type="date"></label>
          <label>Check-out padrão<input id="rtHotelOut" type="date"></label>
          <label>Total Hotel (€)<input id="rtHotelCost" type="number" step="0.01" min="0" placeholder="0.00"></label>
          <div class="rth-btns">
            <button type="button" class="btn compact" id="rtApplyHotelAll" title="Copiar hotel padrão para todos os quartos">Aplicar hotel a todos</button>
            <button type="button" class="btn compact" id="rtAddTwin">+ TWIN</button>
            <button type="button" class="btn compact" id="rtAddSingle">+ SINGLE</button>
            <button type="button" class="btn compact" id="rtAddTriple">+ TRIPLE</button>
            <button type="button" class="btn compact" id="rtSuggestRooms">Sugerir quartos</button>
          </div>
        </div>
        <div class="rth-rates">
          <div class="rth-rates-title"><b>💶 Tarifa por noite</b><small>contrato direto com o hotel · guarda-se nesta feira e passa para a próxima edição</small></div>
          <label>SINGLE €/noite<input id="rtRateSINGLE" type="number" step="0.01" min="0" placeholder="65.00"></label>
          <label>TWIN €/noite<input id="rtRateTWIN" type="number" step="0.01" min="0" placeholder="130.00"></label>
          <label>TRIPLE €/noite<input id="rtRateTRIPLE" type="number" step="0.01" min="0" placeholder="0.00"></label>
          <label>Taxa turística €/pessoa/noite<input id="rtRateTax" type="number" step="0.01" min="0" placeholder="0.00"></label>
          <label>Máx. noites com taxa<input id="rtRateTaxMax" type="number" step="1" min="0" placeholder="todas" title="Vazio = todas as noites; senão só as primeiras N noites de cada pessoa"></label>
          <div class="rth-btns">
            <button type="button" class="btn compact primary" id="rtApplyRates" title="Preço de cada quarto = noites × tarifa + taxa turística">Calcular preços dos quartos</button>
            <button type="button" class="btn compact" id="rtShowNights">📅 Noite a noite</button>
          </div>
          <small class="rth-rates-note" id="rtRatesStale" role="status"></small>
          <small class="rth-rates-note" id="rtRatesNote"></small>
        </div>
        <div id="rtNightsHost" class="rth-nights hidden"></div>
        <div id="rtHotelTableHost" class="rth-host"></div>
      </fieldset>`;
  const car = `<fieldset class="rt-box rt-car-box" id="rtCarBox">
        <legend>🚗 Rent-a-car <small>opcional · múltiplas viaturas com adjudicação individual</small></legend>
        <div class="rtc-toolbar"><button type="button" class="btn compact" id="rtAddCarBtn">+ Adicionar carro</button></div>
        <div id="rtCarListHost" class="rtc-list"></div>
      </fieldset>`;
  return `<div class="modal-head"><div><h3>✈️ Deslocações da Equipa</h3>
    <small>Um cartão por voo, com as pessoas que vão nele. Hotel, rent-a-car e o quadro por pessoa nos separadores.</small>
    </div><button class="btn" data-close>Fechar</button></div>
  <form id="rtForm" class="rt-form">
    <div class="rt-summary" id="rtSummary" role="status" aria-live="polite"></div>
    <div class="rt-tabs" role="tablist" aria-label="Partes da deslocação">${TABS.map(tab).join('')}</div>
    ${panel('voos', '<div id="rtFlightCards" class="fc-host"></div>')}
    ${panel('hotel', hotel)}
    ${panel('carro', car)}
    ${panel('final', '<div id="rtFinalHost" class="rt-final-host"></div>')}
    <p class="rt-save-msg" id="rtSaveMsg" role="alert" hidden></p>
    <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar deslocação</button></div>
  </form>`;
}

export async function openRoundTripTravelModal(fid, ctx, { onlyWorkerIds, leg } = {}) {
  const { $, $$, esc, api, records, modal, closeModal, toast, openFairDetail } = ctx;
  const euro = ctx.euro || formatEuro;
  const [workers, team, suppliers, costs, existingTravels, existingStays, existingDocs] = await Promise.all([
    records('worker', { archived: 'all' }),
    records('fair_team', { fairId: fid, archived: 'all' }),
    records('supplier', { archived: 'all' }),
    records('cost', { fairId: fid, archived: 'all' }),
    records('travel', { fairId: fid, archived: 'all' }),
    records('accommodation', { fairId: fid, archived: 'all' }),
    records('fair_transport_doc', { fairId: fid, archived: 'all' }),
  ]);

  const activeTravels = (existingTravels || []).filter((x) => !x.archived);
  const activeStays = (existingStays || []).filter((x) => !x.archived);
  const activeCars = (existingDocs || []).filter(
    (x) => !x.archived && x.docType === 'support_van' && /aluguer/i.test(String(x.ownership || '')),
  );
  // Faturas só são precisas se houver voos adjudicados com custo ligado (bloqueio de voos faturados).
  const linkedTravel = new Set(
    costs.filter((c) => !c.archived && c.linkedEntityType === 'travel').map((c) => String(c.linkedEntityId)),
  );
  const needsInvoices = () =>
    activeTravels.some((t) => t.status === 'Adjudicado' && linkedTravel.has(String(t.id)));
  const invoices = needsInvoices() ? await records('invoice') : [];
  const originalCards = new Map(cardsFromTravels(activeTravels).map((c) => [c.recordId, c]));
  const originalKeys = new Map([...originalCards].map(([id, c]) => [id, cardKey(c)]));

  const assigned = new Set(team.filter((x) => !x.archived).map((x) => String(x.workerId)));
  const people = workers
    .filter((w) => assigned.has(String(w.id)))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt'));
  const names = new Map(workers.map((w) => [String(w.id), w.name || 'Trabalhador']));
  const travelSup = suppliers.filter(
    (s) => !s.archived && (s.categories || []).some((c) => /viagen|rent|agênc|agenc/i.test(String(c))),
  );
  const hotelSup = suppliers.filter(
    (s) => !s.archived && (s.categories || []).some((c) => /hotel|aloja/i.test(String(c))),
  );

  modal(boardHtml({ esc, hotelSup }));
  const box = document.getElementById('modalContainer');
  const flightsHost = $('#rtFlightCards');
  const cardsNow = () => readFlightCards(flightsHost);
  const readRows = (onlyOn = true) => rowsFromCards(cardsNow(), people, onlyOn);
  let ready = false; // o resumo só se desenha depois de o hotel e o rent-a-car estarem montados

  const hotelRates = setupHotelRates({ $, api, records, esc, toast, fid, euro });
  const hotelDraft = buildHotelDraftController({
    host: $('#rtHotelTableHost'),
    people,
    defaultHotelInput: $('#rtHotel'),
    defaultInInput: $('#rtHotelIn'),
    defaultOutInput: $('#rtHotelOut'),
    totalCostInput: $('#rtHotelCost'),
    readFlightRows: readRows,
    esc,
    euro,
    getRates: () => hotelRates.readRates(),
    onRoomsChanged: () => {
      hotelRates.paintNights();
      refreshSummary();
    },
  });
  hotelRates.attach(hotelDraft);
  const carDraft = buildCarDraftController({ host: $('#rtCarListHost'), esc });

  const roomCount = () =>
    hotelDraft.buildPayloads($('#rtHotel').value.trim() || 'Hotel').reduce((n, p) => n + p.rooms.length, 0);
  function refreshSummary(cards = cardsNow()) {
    if (!ready) return;
    const s = boardSummary(cards, [...assigned], roomCount());
    const hotelCost = Number($('#rtHotelCost')?.value || 0);
    const carCost = carDraft.readCars().reduce((n, c) => n + c.cost, 0);
    // Voos: o valor do registo enquanto pessoas e preços não mudam (100 € / 3 pessoas mostra 100, não 99,99).
    const flights =
      Math.round(cards.reduce((n, c) => n + shownTotal(c, originalCards.get(c.recordId)), 0) * 100) / 100;
    const total = Math.round((flights + hotelCost + carCost) * 100) / 100;
    const item = (txt, bad) => `<span class="rt-sum-item${bad ? ' is-bad' : ''}">${txt}</span>`;
    $('#rtSummary').innerHTML =
      item(`<b>${s.people}</b> ${s.people === 1 ? 'pessoa' : 'pessoas'}`) +
      item(`<b>${s.withOut}</b> com ida`) +
      item(`<b>${s.withoutOut.length}</b> sem ida`, s.withoutOut.length) +
      item(`<b>${s.withoutRet.length}</b> sem volta`, s.withoutRet.length) +
      item(`<b>${s.rooms}</b> ${s.rooms === 1 ? 'quarto' : 'quartos'}`) +
      item(`Voos ${euro(flights)}`) +
      `<span class="rt-sum-item rt-sum-total" title="Voos + hotel + rent-a-car">Total <b>${euro(total)}</b></span>`;
  }

  const touchedHotel = new Set(activeStays.length ? ['#rtHotelIn', '#rtHotelOut'] : []);
  ['#rtHotelIn', '#rtHotelOut'].forEach((sel) =>
    $(sel).addEventListener('input', () => touchedHotel.add(sel)),
  );
  const syncDates = () => {
    const activeRows = readRows();
    const { checkin, checkout } = hotelDatesFromLegs(activeRows);
    const outTime = activeRows.map((r) => r.out?.time).find(Boolean) || '';
    const retTime = activeRows.map((r) => r.ret?.time).find(Boolean) || '';
    if (!touchedHotel.has('#rtHotelIn')) $('#rtHotelIn').value = checkin;
    if (!touchedHotel.has('#rtHotelOut')) $('#rtHotelOut').value = checkout;
    const dest = activeRows.map((r) => r.out?.to).find(Boolean) || '';
    carDraft.syncDatesFromFlights({ checkin, checkout, outTime, retTime, dest });
  };

  // Sítios já usados em viagens (pedidos uma vez por quadro) para sugerir em De/Para.
  let placesCache;
  const getPlaces = () =>
    (placesCache ||= Promise.resolve(api('/travel/places'))
      .then((r) => r?.places || [])
      .catch(() => []));
  renderFlightCards(flightsHost, {
    getPlaces,
    cards: cardsFromTravels(activeTravels),
    team: people,
    workers,
    suppliers: travelSup,
    allSuppliers: suppliers,
    locked: invoicedTravelIds({ travels: activeTravels, costs, invoices }),
    notify: toast,
    onChange: (cards) => {
      refreshSummary(cards);
      syncDates();
    },
  });
  // Botões que mudam os voos sem escrever num campo também contam como alterações por gravar.
  flightsHost.addEventListener('click', (e) => {
    if (
      e.target.closest(
        '[data-fc-add],[data-fc-inverse],[data-fc-merge],[data-fc-dup],[data-fc-del],[data-fc-mark]',
      )
    )
      box.dataset.dirty = '1';
  });

  const finalHtml = () => {
    const cards = cardsNow();
    const travels = cards.map((c) => ({
      ...c,
      id: c.id,
      fairId: fid,
      type: c.leg === 'out' ? 'Voo Ida' : 'Voo Volta',
    }));
    const hotelName = $('#rtHotel').value.trim() || 'Hotel';
    const stays = hotelDraft
      .buildPayloads(hotelName, $('#rtHotelIn').value, $('#rtHotelOut').value)
      .map((p) => ({ ...p, fairId: fid }));
    const teamRows = people.map((w) => ({ fairId: fid, workerId: String(w.id) }));
    const rows = personMapRows({ fair: { id: fid }, travels, team: teamRows, stays });
    return boardFinalHtml({ rows, names, cars: carDraft.readCars(), esc, fmtDate });
  };
  const setTab = (key) => {
    $$('#rtForm [data-rt-tab]').forEach((b) => {
      const on = b.dataset.rtTab === key;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      b.classList.toggle('active', on);
    });
    $$('#rtForm [data-rt-panel]').forEach((p) => (p.hidden = p.dataset.rtPanel !== key));
    if (key === 'final') $('#rtFinalHost').innerHTML = finalHtml();
    refreshSummary();
  };
  const tabList = $('#rtForm [role=tablist]');
  tabList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rt-tab]');
    if (b) setTab(b.dataset.rtTab);
  });
  tabList.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const keys = TABS.map((t) => t[0]);
    const at = keys.indexOf(e.target.dataset.rtTab);
    const next = keys[(at + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
    setTab(next);
    $(`#rtTab-${next}`).focus();
  });
  $('#rtFinalHost').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fc-open]');
    if (!b) return;
    setTab('voos');
    focusFlightCard(flightsHost, b.dataset.fcOpen);
  });

  $('#rtApplyHotelAll').onclick = () => {
    const val = $('#rtHotel').value.trim();
    if (!val) return toast('Escreve primeiro o nome no campo "Hotel padrão".');
    if (!hotelDraft.applyHotelToAll(val)) return toast('Adiciona pelo menos um quarto à tabela primeiro.');
    toast(`Hotel "${val}" aplicado a todos os quartos`);
  };
  $('#rtAddTwin').onclick = () => hotelDraft.addRoom('TWIN');
  $('#rtAddSingle').onclick = () => hotelDraft.addRoom('SINGLE');
  $('#rtAddTriple').onclick = () => hotelDraft.addRoom('TRIPLE');
  $('#rtSuggestRooms').onclick = () => hotelDraft.suggestFromChecked();
  $('#rtHotelCost').addEventListener('input', () => {
    $('#rtHotelCost').dataset.manual = $('#rtHotelCost').value === '' ? '0' : '1';
    hotelDraft.syncCostTotal();
    refreshSummary();
  });
  $('#rtCarListHost').addEventListener('change', () => refreshSummary());
  $('#rtAddCarBtn').onclick = () => {
    const activeRows = readRows();
    const { checkin, checkout } = hotelDatesFromLegs(activeRows);
    const outTime = activeRows.map((r) => r.out?.time).find(Boolean) || '';
    const retTime = activeRows.map((r) => r.ret?.time).find(Boolean) || '';
    const dest = activeRows.map((r) => r.out?.to).find(Boolean) || '';
    carDraft.addCar({ checkin, checkout, outTime, retTime, dest });
  };

  hotelDraft.loadFromAccommodations(activeStays);
  carDraft.loadFromCars(activeCars);
  ready = true;
  // Vindo do quadro da equipa («+ ida» / «+ volta» de uma pessoa): um cartão novo só com essa pessoa.
  if (onlyWorkerIds?.length) {
    const want = /volta|ret/i.test(String(leg || '')) ? 'ret' : 'out';
    const ids = onlyWorkerIds.map(String);
    const outCard = cardsNow().find((c) => c.leg === 'out' && ids.some((w) => c.workerIds.includes(w)));
    const from =
      want === 'ret' && outCard
        ? {
            origin: outCard.destination,
            destination: outCard.origin,
            company: outCard.company,
            supplierId: outCard.supplierId,
            price: outCard.price,
          }
        : undefined;
    addFlightCard(flightsHost, want, { workerIds: ids, from });
  }
  refreshSummary();
  delete box.dataset.dirty;

  const say = (msg) => {
    const p = $('#rtSaveMsg');
    p.textContent = msg;
    p.hidden = !msg;
    if (msg) toast(msg);
  };
  $('#rtForm').onsubmit = async (e) => {
    e.preventDefault();
    say('');
    let cards = cardsNow().filter((c) => !emptyCard(c));
    // Voo faturado primeiro: um voo faturado não pode ser oferecido para eliminar por ter ficado sem pessoas.
    const fresh = needsInvoices() ? await records('invoice') : [];
    const blocked = invoicedFlightChanges({ cards, travels: activeTravels, costs, invoices: fresh });
    if (blocked.length) {
      setTab('voos');
      focusFlightCard(flightsHost, blocked[0].id);
      return say(FC_INVOICED_WARN);
    }
    // Um voo sem ninguém marcado não se grava vazio: pergunta se é para eliminar.
    const nobody = cards.filter((c) => !c.workerIds.length);
    if (nobody.length) {
      const what = nobody.length === 1 ? 'Eliminar este voo?' : `Eliminar estes ${nobody.length} voos?`;
      const list = nobody.map(
        (c) =>
          [c.flightNumber, [c.origin, c.destination].filter(Boolean).join(' → ')]
            .filter(Boolean)
            .join(' · ') || 'voo sem dados',
      );
      if (!confirm(`${what} Não tem ninguém marcado (${list.join('; ')}).`)) {
        setTab('voos');
        focusFlightCard(flightsHost, nobody[0].id);
        return say('Marca as pessoas do voo ou elimina-o (×).');
      }
      cards = cards.filter((c) => c.workerIds.length);
    }
    const legs = legsFromCards(cards);
    const hotel = $('#rtHotel').value.trim();
    const desiredCars = carDraft.readCars();
    const hasCar = desiredCars.some((c) => c.company || c.vanType || c.cost > 0);
    const hasHotel = Boolean(hotel || hotelDraft.hasRooms());
    if (
      !cards.length &&
      !hasHotel &&
      !hasCar &&
      !activeTravels.length &&
      !activeStays.length &&
      !activeCars.length
    ) {
      return say('Acrescenta um voo, um hotel ou um rent-a-car.');
    }
    // Só se pede o preço a voos novos ou mexidos: um voo antigo adjudicado sem valor não impede gravar o resto.
    const noPrice = cards.find(
      (c) => c.adjudicated && !(cardTotal(c) > 0) && originalKeys.get(String(c.recordId)) !== cardKey(c),
    );
    if (noPrice) {
      setTab('voos');
      focusFlightCard(flightsHost, noPrice.id);
      return say('Indica o preço por pessoa (€) nos voos adjudicados.');
    }

    const hotelIn = $('#rtHotelIn').value;
    const hotelOut = $('#rtHotelOut').value;
    const hotelCost = Number($('#rtHotelCost').value || 0);
    const hotelPayloads = hotelDraft.buildPayloads(hotel, hotelIn, hotelOut);
    if (hotelDraft.hasRooms() && !hotelPayloads.length) {
      return say('Indica o nome do Hotel no topo ou na tabela de quartos.');
    }
    if (hotelPayloads.length === 1 && !(hotelPayloads[0].costAmount > 0) && hotelCost > 0) {
      hotelPayloads[0].costAmount = hotelCost;
      if (hotelPayloads[0].hasAdjudicated) hotelPayloads[0].adjudicatedCost = hotelCost;
    }
    if (
      hotelPayloads.some(
        (hp) => hp.hasAdjudicated && !(hp.adjudicatedCost > 0) && !(hp.allAdjudicated && hp.costAmount > 0),
      )
    ) {
      return say('Indica o valor (€) nos quartos marcados como adjudicados.');
    }
    if (hotel && hotelIn && hotelOut && hotelOut < hotelIn)
      return say('O check-out do hotel é antes do check-in.');
    if (desiredCars.some((c) => c.adjudicated && !(c.cost > 0))) {
      return say('Indica o valor (€) do rent-a-car para adjudicar.');
    }

    // Passageiros do rent-a-car e do hotel por omissão: quem tem voo (ou toda a equipa, sem voos).
    const onFlights = [...new Set(cards.flatMap((c) => c.workerIds))];
    const rawRows = (onFlights.length ? onFlights : [...assigned]).map((workerId) => ({ workerId }));
    const done = await persistRoundTripBoard({
      fid,
      api,
      costs,
      legs,
      rawRows,
      // Só os voos (Ida/Volta) são cartões: outras viagens da feira (comboio, «Voo» sem sentido) ficam intactas.
      activeTravels: activeTravels.filter((t) => t.type === 'Voo Ida' || t.type === 'Voo Volta'),
      activeStays,
      activeCars,
      hotelSup,
      hotelPayloads,
      desiredCars,
      fields: { costAmount: 0, company: '', supplierId: '', ref: '', hotel, hotelIn, hotelOut, hotelCost },
    });
    delete box.dataset.dirty;
    closeModal();
    toast(done.length ? `Guardado: ${done.join(', ')}` : 'Nada para gravar');
    openFairDetail(fid);
  };
}
