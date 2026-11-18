// Ficha da Feira: par Alojamento + Viagens (#fairSecStayTravel). Puro: recebe `v`, devolve HTML.
// O data-phases fica no contentor do par; #fairSecStay e #fairSecTravel vivem dentro dele.
import { phaseAttr } from '../phases.js';
import { TRAVEL_DONE, passengerStatus } from '../../people/legs.js';

function stayHtml({ d, esc, fmtDate, euro, stayPeople, roomingGridHtml, accommodationRooms }) {
  const grids =
    d.accommodation
      .map((x) =>
        roomingGridHtml(x, { rooms: accommodationRooms(x), people: stayPeople, esc, fmtDate, euro }),
      )
      .join('') ||
    '<div class="empty helpful">Sem alojamento. Cria um em + Alojamento: os quartos ficam logo sugeridos aqui.</div>';
  return (
    `<section class="card ${d.accommodation.length ? '' : 'fair-empty-section'}" id="fairSecStay">` +
    `<div class="card-head"><h4>Alojamento</h4><div class="actions">` +
    `<button class="btn" id="fairRoomingList" title="Gerar Rooming List para o Hotel (Email / PDF)">🏨 Rooming List</button>` +
    `<button class="btn" id="fairAddStay">+ Alojamento</button></div></div>` +
    `<div id="fairRoomingGrids">${grids}</div></section>`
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

function travelRow(t, { esc, fmtDate, euro, wm }) {
  const isAdj = t.status === 'Adjudicado';
  const route = [t.origin, t.stopover ? `via ${t.stopover}` : '', t.destination].filter(Boolean).join(' → ');
  const where = [t.flightNumber, route].filter(Boolean).map(esc).join(' · ');
  const sep = t.flightNumber || t.origin || t.destination ? ' · ' : '';
  const people = passengersText(t, wm, esc);
  const cost = Number(t.costAmount) > 0 ? ` · <b>${euro(t.costAmount)}</b>` : '';
  const adjudicate = !isAdj
    ? `<button class="btn compact primary" title="Adjudicar Viagem e lançar em Custos" data-travel-adjudicate="${esc(t.id)}">` +
      `✓ Adjudicar</button>`
    : '';
  return (
    `<div class="mini-row action-row"><b>${esc(t.type || 'Viagem')} · ${fmtDate(t.date)}</b>` +
    `<span>${where}${sep}${esc(t.company || '')} · ${people}${cost} · ` +
    `<span class="tag ${isAdj ? 'ok' : 'warn'}" style="font-size:10px">${isAdj ? 'Adjudicado' : 'Em Cotação'}</span></span>` +
    `<div class="row-actions">${adjudicate}<button class="icon-btn" data-fair-travel="${esc(t.id)}">✎</button>` +
    `<button class="icon-btn danger" data-fair-delete="travel|${esc(t.id)}|Viagem">×</button></div></div>`
  );
}

const TRAVEL_ACTIONS =
  '<button class="btn" id="fairSupportVansBtn" title="Gestão de Carrinhas de Apoio e Rotas de Equipa">' +
  '🚐 Carrinhas & Rotas</button>' +
  '<button class="btn" id="fairTravelAgencyBtn" title="Lista para Agência de Viagens & Itinerários Individuais">' +
  '✈️ Agência & Itinerários</button>' +
  '<button class="btn" id="fairTripAdjMap" title="Voos, hotel e rent-a-car num só quadro de adjudicação">' +
  '🧾 Mapa de adjudicação</button>' +
  '<button class="btn primary" id="fairAddTravel">+ Viagem / Hotel / Carro</button>' +
  '<button class="btn" id="fairTravelBulk">Estados em massa</button>';

function travelHtml(v) {
  const { d } = v;
  const rows =
    d.travel.map((t) => travelRow(t, v)).join('') ||
    '<div class="empty helpful">Sem viagens. Cria a primeira quando definires deslocações.</div>';
  return (
    `<section class="card ${d.travel.length ? '' : 'fair-empty-section'}" id="fairSecTravel">` +
    `<div class="card-head"><h4>Viagens</h4><div class="actions">${TRAVEL_ACTIONS}</div></div>${rows}</section>`
  );
}

export function staySectionHtml(v) {
  return (
    `<div class="fair-span2 fair-pair" id="fairSecStayTravel" ${phaseAttr('fairSecStayTravel')}>` +
    stayHtml(v) +
    travelHtml(v) +
    '</div>'
  );
}
