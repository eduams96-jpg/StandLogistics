// Ficha da Feira: cartão unificado Deslocações · Voos, Rent-a-car e Alojamento (#fairSecStayTravel).
// Mantém #fairSecStay e #fairSecTravel juntos num único bloco visual largo para não apertar a tabela Excel.
import { phaseAttr } from '../phases.js';
import { TRAVEL_DONE, passengerStatus } from '../../people/legs.js';

function stayHtml({ d, esc, fmtDate, euro, stayPeople, roomingGridHtml, accommodationRooms, canEdit }) {
  const grids =
    d.accommodation
      .map((x) =>
        roomingGridHtml(x, { rooms: accommodationRooms(x), people: stayPeople, esc, fmtDate, euro }),
      )
      .join('') ||
    '<div class="empty helpful">Sem alojamento. Preenche no Quadro de Deslocações ou usa + Alojamento.</div>';
  return (
    `<div class="stv-part" id="fairSecStay">` +
    `<div class="stv-part-head"><h5>🏨 Alojamento · Mapa de Quartos</h5><div class="actions">` +
    `<button class="btn compact" id="fairRoomingList" title="Gerar Rooming List para o Hotel (Email / PDF)">🏨 Rooming List</button>` +
    `${canEdit === false ? '' : '<button class="btn compact" id="fairAddStay">+ Alojamento</button>'}</div></div>` +
    `<div id="fairRoomingGrids">${grids}</div></div>`
  );
}

// Até 3 nomes (+N) e o pior estado entre os passageiros.
function passengersText(t, wm, esc) {
  const ids = (t.workerIds || [t.workerId]).filter(Boolean).map(String);
  if (!ids.length) return 'sem passageiros';
  const names = ids.map((id) => esc(wm.get(id)?.name || 'Trabalhador'));
  const shown = names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '');
  const states = ids.map((id) => passengerStatus(t, id));
  const open = states.filter((s) => !TRAVEL_DONE.includes(s));
  const worst = open.find((s) => s === 'Por tratar') || open[0] || states[0];
  return `${shown} · <span class="${open.length ? 'people-pending' : 'people-done'}">${esc(worst)}</span>`;
}

function baggageSummary(t, esc) {
  const bags = [
    ...new Set(
      Object.values(t.passengerBaggage || {})
        .map((x) => String(x || '').trim())
        .filter(Boolean),
    ),
  ];
  return bags.length ? ` · 🧳 ${bags.map(esc).join(', ')}` : '';
}

function travelRow(t, { esc, fmtDate, euro, wm }) {
  const isAdj = t.status === 'Adjudicado';
  const orig = t.origin || t.from || '';
  const dest = t.destination || t.to || '';
  const sd = t.stopoverDetail || {};
  const via = sd.airport || (t.stopover ? String(t.stopover).split('(')[0].trim() : '');
  const route = via
    ? [orig, via, dest].filter(Boolean).join(' - ')
    : [orig, dest].filter(Boolean).join(' - ');
  const where = [t.flightNumber, route].filter(Boolean).map(esc).join(' · ');
  const sep = where ? ' · ' : '';
  const people = passengersText(t, wm, esc);
  const bag = baggageSummary(t, esc);
  const mainTimes = [t.time, t.arrivalTime].filter(Boolean).join('-');
  const when = [fmtDate(t.date), mainTimes].filter(Boolean).map(esc).join(' ');
  const stopTimes = sd.time ? ` (+ ${esc(sd.time)}${sd.arrivalTime ? `-${esc(sd.arrivalTime)}` : ''})` : '';
  const cost = Number(t.costAmount) > 0 ? ` · <b>${euro(t.costAmount)}</b>` : '';
  const adjudicate = !isAdj
    ? `<button class="btn compact primary" title="Adjudicar Viagem e lançar em Custos" data-travel-adjudicate="${esc(t.id)}">` +
      `✓ Adjudicar</button>`
    : '';
  return (
    `<div class="mini-row action-row"><b>✈️ ${esc(t.type || 'Viagem')} · ${when}${stopTimes}</b>` +
    `<span>${where}${sep}${esc(t.company || '')} · ${people}${bag}${cost} · ` +
    `<span class="tag ${isAdj ? 'ok' : 'warn'} stv-state">${isAdj ? 'Adjudicado' : 'Em Cotação'}</span></span>` +
    `<div class="row-actions">${adjudicate}<button class="icon-btn" data-fair-travel="${esc(t.id)}">✎</button>` +
    `<button class="icon-btn danger" data-fair-delete="travel|${esc(t.id)}|Viagem">×</button></div></div>`
  );
}

function carRow(v, { esc, fmtDate, euro, wm, canEdit }) {
  const isAdj = v.status === 'Adjudicado';
  const pNames = (v.passengerIds || [])
    .map((id) => esc(wm.get(String(id))?.name || 'Trabalhador'))
    .slice(0, 3)
    .join(', ');
  const extraPax = (v.passengerIds || []).length > 3 ? ` +${(v.passengerIds || []).length - 3}` : '';
  const pick = [fmtDate(v.pickupDate), v.pickupTime].filter(Boolean).join(' ');
  const ret = [fmtDate(v.returnDate), v.returnTime].filter(Boolean).join(' ');
  const locs = [
    v.pickupLocation,
    v.returnLocation && v.returnLocation !== v.pickupLocation ? v.returnLocation : '',
  ]
    .filter(Boolean)
    .map(esc)
    .join(' → ');
  const cost = Number(v.rentalCost) > 0 ? ` · <b>${euro(v.rentalCost)}</b>` : '';
  const adjBtn =
    canEdit !== false && !isAdj
      ? `<button type="button" class="btn compact primary" data-car-adjudicate="${esc(v.id)}" ` +
        `title="Adjudicar Rent-a-car no Mapa de Adjudicação">✓ Adjudicar</button>`
      : '';
  const delBtn =
    canEdit !== false
      ? `<button type="button" class="icon-btn danger" data-fair-delete="fair_transport_doc|${esc(v.id)}|Rent-a-car">×</button>`
      : '';
  return (
    `<div class="mini-row action-row"><b>🚗 ${esc(v.rentalCompany || 'Rent-a-car')}${
      v.vanType ? ` · ${esc(v.vanType)}` : ''
    }</b><span>${pick}${ret ? ` → ${ret}` : ''}${locs ? ` · ${locs}` : ''}${
      pNames ? ` · ${pNames}${extraPax}` : ''
    }${cost} · <span class="tag ${isAdj ? 'ok' : 'warn'}">${isAdj ? 'Adjudicado' : 'Em Cotação'}</span></span>` +
    `<div class="row-actions">${adjBtn}${delBtn}</div></div>`
  );
}

const travelActions = (canEdit) =>
  '<button class="btn" id="fairTravelAgencyBtn" title="Pedido de Cotação, Agência e Itinerários Individuais">' +
  '✈️ Agência, Cotação & Itinerários</button>' +
  '<button class="btn" id="fairTripAdjMap" title="Voos, hotel e rent-a-car num só quadro de adjudicação">' +
  '🧾 Mapa de adjudicação</button>' +
  (canEdit === false
    ? ''
    : '<button class="btn primary" id="fairAddTravel">✈️ Quadro de Deslocações</button>') +
  '<button class="btn" id="fairTravelBulk">Estados em massa</button>';

function travelHtml(v) {
  const { d } = v;
  const cars = (d.fair_transport_doc || []).filter(
    (x) => !x.archived && x.docType === 'support_van' && String(x.ownership || '').includes('Aluguer'),
  );
  const items = [
    ...d.travel.map((t) => ({ awarded: t.status === 'Adjudicado', html: travelRow(t, v) })),
    ...cars.map((c) => ({ awarded: c.status === 'Adjudicado', html: carRow(c, v) })),
  ];
  const pending = items.filter((x) => !x.awarded);
  const confirmed = items.filter((x) => x.awarded);
  let body = '';
  if (!items.length) {
    body =
      '<div class="empty helpful">Sem viagens. Abre o Quadro de Deslocações para registar voos, quartos e rent-a-car.</div>';
  } else {
    if (pending.length) {
      body +=
        `<div class="stv-group-head quote"><span>Em Cotação / Por adjudicar</span>` +
        `<span class="stv-group-cnt">${pending.length}</span></div>` +
        pending.map((x) => x.html).join('');
    }
    if (confirmed.length) {
      body +=
        `<div class="stv-group-head awarded"><span>✓ Confirmadas / Adjudicadas</span>` +
        `<span class="stv-group-cnt">${confirmed.length}</span></div>` +
        confirmed.map((x) => x.html).join('');
    }
  }
  return (
    `<div class="stv-part" id="fairSecTravel">` +
    `<div class="stv-part-head"><h5>✈️ Voos &amp; Rent-a-car</h5></div>${body}</div>`
  );
}

export function staySectionHtml(v) {
  const { d } = v;
  const cars = (d.fair_transport_doc || []).filter(
    (x) => !x.archived && x.docType === 'support_van' && String(x.ownership || '').includes('Aluguer'),
  );
  const all = [...(d.travel || []), ...cars];
  const quoteCount = all.filter((x) => x.status !== 'Adjudicado').length;
  const adjCount = all.length - quoteCount;
  const stayCount = (d.accommodation || []).length;
  // Voos, rent-a-car e alojamento no mesmo cartão (uma só zona), separados por subtítulos.
  return (
    `<section class="card fair-span2 stv-card" id="fairSecStayTravel" ${phaseAttr('fairSecStayTravel')}>` +
    `<div class="card-head stv-unified-head"><div><h4>✈️ Deslocações da Equipa</h4>` +
    `<small>${quoteCount} em cotação · ${adjCount} adjudicadas · ${stayCount} ${stayCount === 1 ? 'hotel' : 'hotéis'}</small></div>` +
    `<div class="actions">${travelActions(v.canEdit)}</div></div>` +
    travelHtml(v) +
    stayHtml(v) +
    '</section>'
  );
}
