// Ficha da Feira: Transportes (camiões e documentos de transporte). Puro: recebe `v`, devolve HTML.
// Camiões e os seus documentos levam data-leg (ida/volta): Preparar mostra a ida, Fechar a volta.
import { phaseAttr, truckLeg } from '../phases.js';

const BADGE = 'font-size:11px;background:#e2e8f0;padding:1px 5px;border-radius:4px;margin-left:4px';

function docRow(td, leg, esc) {
  const plate = td.plate ? ` · <span class="mono-badge" style="font-size:10px">${esc(td.plate)}</span>` : '';
  return (
    `<div class="mini-row action-row" data-leg="${leg}" style="padding-left:28px;background:#f8fafc">` +
    `<small><b>${esc(td.docType || 'Doc')}</b> · ${esc(td.ref || '—')}${plate}</small><div class="row-actions">` +
    `<button class="icon-btn" data-transport-doc-edit="${esc(td.id)}">✎</button>` +
    `<button class="icon-btn danger" data-fair-delete="fair_transport_doc|${esc(td.id)}|Doc. Transporte">×</button>` +
    `</div></div>`
  );
}

function truckRow(x, { f, esc, fmtDate, euro, pl, transportDocs }) {
  const docs = transportDocs.filter((td) => String(td.truckId) === String(x.id)),
    isAdj = x.status === 'Adjudicado',
    leg = truckLeg(x, f);
  const plate = x.plate ? `<span class="mono-badge" style="${BADGE}">${esc(x.plate)}</span>` : '';
  const cost = Number(x.costAmount) > 0 ? ` · <b>${euro(x.costAmount)}</b>` : '';
  const docCount = docs.length
    ? ` · <small style="color:#2563eb">${pl(docs.length, 'doc', 'docs')}</small>`
    : '';
  const adjudicate = !isAdj
    ? `<button class="btn compact primary" title="Adjudicar Camião e lançar em Custos" data-truck-adjudicate="${esc(x.id)}">` +
      `✓ Adjudicar</button>`
    : '';
  return (
    `<div class="mini-row action-row" data-leg="${leg}"><b>${esc(x.company || 'Camião')}</b>${plate}` +
    `<span>${fmtDate(x.date)} ${esc(x.time || '')} · ${esc(x.driver || '')}${cost} · ` +
    `<span class="tag ${isAdj ? 'ok' : 'warn'}" style="font-size:10px">${isAdj ? 'Adjudicado' : 'Em Cotação'}</span>` +
    `${docCount}</span><div class="row-actions">${adjudicate}` +
    `<button class="icon-btn" title="Registar Dano/Sinistro deste Camião" data-truck-claim="${esc(x.id)}">⚠️</button>` +
    `<button class="icon-btn" title="Plano LDM 2D deste Camião" data-truck-cargo="${esc(x.id)}">📐</button>` +
    `<button class="icon-btn" title="+ Doc. Transporte" data-truck-add-doc="${esc(x.id)}">📄</button>` +
    `<button class="icon-btn" data-fair-truck="${esc(x.id)}">✎</button>` +
    `<button class="icon-btn danger" data-fair-delete="truck|${esc(x.id)}|Camião">×</button></div></div>` +
    docs.map((td) => docRow(td, leg, esc)).join('')
  );
}

const ACTIONS =
  '<button class="btn" id="fairSecAdjudicationBtn" title="Quadro e e-mail de adjudicação do transporte">' +
  '✉️ Adjudicação</button>' +
  '<button class="btn" id="fairCargoClaimsBtn" title="Registo de Danos, Avarias e Reservas no CMR">⚠️ Danos Carga</button>' +
  '<button class="btn" id="fairFleetTimelineBtn" title="Cronograma Global de Frotas & Trânsitos Multi-Feira">' +
  '📅 Frotas</button>' +
  '<button class="btn" id="fairFreightQuotesBtn" title="Comparador de Cotações de Frete & Custos">💶 Cotações Frete</button>' +
  '<button class="btn" id="fairCargoPlannerBtn" title="Calculador 2D de LDM, Metros de Chão e Estiva LIFO">' +
  '📐 Plano LDM</button>' +
  '<button class="btn" id="fairVenueHandlingBtn" title="Empilhadores, Time-Slots e Armazenamento de Vazios">' +
  '🏗️ Empilhadores</button>' +
  '<button class="btn" id="fairAddTruck">+ Camião</button>' +
  '<button class="btn" id="fairAddTransportDoc">+ Doc. Transporte</button>';

// Avisos para quando o separador esconde todos os camiões (Preparar: só ida; Fechar: só volta). O CSS
// mostra-os só nesse separador e só se a secção não tiver camiões dessa perna.
const LEG_EMPTY =
  '<div class="empty" data-leg-empty="ida">Sem transportes de ida.</div>' +
  '<div class="empty" data-leg-empty="volta">Sem transportes de volta.</div>';

export function transportSectionHtml(v) {
  const rows = v.d.truck.length
    ? v.d.truck.map((x) => truckRow(x, v)).join('') + LEG_EMPTY
    : '<div class="empty helpful">Sem camiões planeados. Usa "+ Camião" ou "💶 Cotações Frete" para registar e ' +
      'adjudicar transporte.</div>';
  return (
    `<section class="card" id="fairSecTransport" ${phaseAttr('fairSecTransport')}><div class="card-head">` +
    `<h4>Transportes</h4><div class="actions">${ACTIONS}</div></div>${rows}</section>`
  );
}
