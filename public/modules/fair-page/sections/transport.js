// Ficha da Feira: Transportes por perna (ida = exportação, volta = importação). Puro: recebe `v`, devolve HTML.
// O modelo (v.transport = fairTransport) diz em que passo está cada perna; os dados crus (v.d.truck) dão
// os campos de edição. Camiões e documentos levam data-leg: Preparar mostra a ida, Fechar a volta.
import { phaseAttr } from '../phases.js';

const LEG_TITLE = { ida: ['↗ Ida', 'carga'], volta: ['↙ Volta', 'recolha'] };
const dm = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

function docRow(td, leg, v) {
  const { esc, canEdit } = v;
  const plate = td.matricula ? ` · <span class="mono-badge">${esc(td.matricula)}</span>` : '';
  const actions = canEdit
    ? `<div class="row-actions"><button class="icon-btn" data-transport-doc-edit="${esc(td.id)}">✎</button>` +
      `<button class="icon-btn danger" data-fair-delete="fair_transport_doc|${esc(td.id)}|Doc. Transporte">×</button></div>`
    : '';
  const legAttr = leg ? ` data-leg="${leg}"` : '';
  return (
    `<div class="mini-row action-row tr-doc"${legAttr}>` +
    `<small><b>${esc(td.tipo || 'Doc')}</b> · ${esc(td.ref || '—')}${plate}</small>${actions}</div>`
  );
}

function truckRow(c, leg, legAdjudicada, v) {
  const { esc, fmtDate, euro, canEdit } = v;
  const plate = c.matricula ? ` <span class="mono-badge tr-plate">${esc(c.matricula)}</span>` : '';
  const cost = c.valor > 0 ? ` · <b>${euro(c.valor)}</b>` : '';
  const state = c.viaCotacao
    ? '<span class="tag ok">✓ Adjudicado (cotação)</span>'
    : `<span class="tag ${c.adjudicado ? 'ok' : 'warn'}">${c.adjudicado ? 'Adjudicado' : 'Em Cotação'}</span>`;
  const docs = c.documentos.length
    ? ` · <small class="tr-docs">${v.pl(c.documentos.length, 'doc', 'docs')}</small>`
    : '';
  const id = esc(c.id);
  const adjudicate =
    canEdit && !legAdjudicada && !c.adjudicado
      ? `<button class="btn compact primary" title="Adjudicar Camião e lançar em Custos" data-truck-adjudicate="${id}">✓ Adjudicar</button>`
      : '';
  const addPlate =
    canEdit && !c.matricula ? `<button class="btn compact" data-fair-truck="${id}">+ matrícula</button>` : '';
  const addDoc = canEdit
    ? `<button class="btn compact" title="+ Doc. Transporte (CMR)" data-truck-add-doc="${id}">+ CMR</button>`
    : '';
  const tail = canEdit
    ? (c.matricula ? `<button class="icon-btn" data-fair-truck="${id}">✎</button>` : '') + // sem matrícula, "+ matrícula" edita
      `<button class="icon-btn danger" data-fair-delete="truck|${id}|Camião">×</button>`
    : '';
  return (
    `<div class="mini-row action-row tr-truck" data-leg="${leg}"><b>${esc(c.transportadora || 'Camião')}</b>${plate}` +
    `<span>${fmtDate(c.data)} ${esc(c.hora)} · ${esc(c.motorista)}${cost} · ${state}${docs}</span>` +
    `<div class="row-actions">${adjudicate}${addPlate}${addDoc}` +
    `<button class="icon-btn" title="Registar Dano/Sinistro deste Camião" data-truck-claim="${id}">⚠️</button>` +
    `<button class="icon-btn" title="Plano LDM 2D deste Camião" data-truck-cargo="${id}">📐</button>${tail}</div></div>` +
    c.documentos.map((td) => docRow(td, leg, v)).join('')
  );
}

function steps(p, v) {
  const { esc, euro } = v;
  const a = p.adjudicacao;
  const step = (name, cls, text) =>
    `<button class="tr-step ${cls}" data-transport-step="${name}" data-transport-leg="${p.perna}">${text}</button>`;
  const quotes = p.cotacoes
    ? `Cotações ${p.cotacoes}${p.melhorPreco > 0 ? ` (desde ${euro(p.melhorPreco)})` : ''}`
    : 'Pedir cotações';
  const award = a
    ? `✓ ${esc(a.transportadora || 'Adjudicado')} ${a.incluida ? 'incluída' : euro(a.valor)}`
    : 'Por adjudicar';
  const noPlate = p.camioes.some((c) => !c.matricula);
  const trucks = !p.camioes.length
    ? 'Sem camiões'
    : noPlate
      ? 'Camião: sem matrícula'
      : `Camiões ${p.camioes.length}`;
  return (
    `<div class="tr-steps">${step('cotacoes', p.cotacoes ? 'done' : 'todo', quotes)}` +
    `${step('adjudicacao', a ? 'done' : 'todo', award)}` +
    `${step('camioes', p.camioes.length && !noPlate ? 'done' : 'todo', trucks)}</div>`
  );
}

function legBlock(p, v) {
  const [title, word] = LEG_TITLE[p.perna];
  const date = dm(p.data) ? ` · ${word} ${dm(p.data)}` : '';
  const add = v.canEdit
    ? `<button class="btn compact" data-transport-add-truck="${p.perna}">+ camião</button>`
    : '';
  return (
    `<div class="tr-leg" data-transport-leg="${p.perna}" data-leg="${p.perna}">` +
    `<div class="tr-leg-head"><b>${title}${date}</b>${add}</div>${steps(p, v)}` +
    `${p.camioes.map((c) => truckRow(c, p.perna, !!p.adjudicacao, v)).join('')}</div>`
  );
}

function generalDocs(t, v) {
  if (!t.documentosGerais.length) return '';
  return (
    `<div class="tr-general" data-transport-general-docs><small class="tr-sub">Documentos gerais</small>` +
    `${t.documentosGerais.map((td) => docRow(td, '', v)).join('')}</div>`
  );
}

// Só com danos registados; abre a janela dos Danos (como #fairCargoClaimsBtn).
function claimsLine(t) {
  const { total, abertos } = t.danos;
  if (!total) return '';
  const text = `⚠️ Danos de carga: ${abertos} em aberto (${total} ${total === 1 ? 'registado' : 'registados'})`;
  return `<button type="button" class="tr-claims link-btn" data-transport-claims>${text}</button>`;
}

const btn = (id, label, title, cls = '') =>
  `<button class="btn${cls}" id="${id}" title="${title}">${label}</button>`;

function actions(canEdit) {
  const more =
    '<details class="fair-more"><summary class="btn">Mais ▾</summary><div class="fair-more-menu">' +
    btn('fairCargoPlannerBtn', '📐 Plano LDM', 'Calculador 2D de LDM, Metros de Chão e Estiva LIFO') +
    btn('fairVenueHandlingBtn', '🏗️ Empilhadores', 'Empilhadores, Time-Slots e Armazenamento de Vazios') +
    btn('fairCargoClaimsBtn', '⚠️ Danos Carga', 'Registo de Danos, Avarias e Reservas no CMR') +
    btn('fairFleetTimelineBtn', '📅 Frotas', 'Cronograma Global de Frotas & Trânsitos Multi-Feira') +
    btn('fairFreightQuotesBtn', '💶 Cotações Frete', 'Comparador de Cotações de Frete & Custos') +
    btn('fairSecAdjudicationBtn', '✉️ Adjudicação', 'Quadro e e-mail de adjudicação do transporte') +
    btn('fairSupportVansBtn', '🚐 Carrinhas de apoio', 'Gestão de Carrinhas de Apoio e Rotas de Equipa') +
    '</div></details>';
  const panel = btn(
    'fairTransportPanelBtn',
    '🚚 Transporte',
    'Cotações, adjudicação e camiões por perna',
    ' primary',
  );
  const adds = canEdit
    ? btn('fairAddTruck', '+ Camião', 'Novo camião') +
      btn('fairAddTransportDoc', '+ Doc. Transporte', 'Novo documento')
    : '';
  return panel + adds + more;
}

// Avisos para quando o separador esconde todas as pernas (Preparar: só ida; Fechar: só volta). O CSS
// mostra-os só nesse separador e só se a secção não tiver blocos dessa perna.
const LEG_EMPTY =
  '<div class="empty" data-leg-empty="ida">Sem transportes de ida.</div>' +
  '<div class="empty" data-leg-empty="volta">Sem transportes de volta.</div>';

export function transportSectionHtml(v) {
  const t = v.transport;
  const legs = ['ida', 'volta'].filter((l) => t.pernas[l].aplicavel).map((l) => legBlock(t.pernas[l], v));
  return (
    `<section class="card tr-section" id="fairSecTransport" ${phaseAttr('fairSecTransport')}><div class="card-head">` +
    `<h4>Transportes</h4><div class="actions">${actions(v.canEdit)}</div></div>` +
    `${legs.join('')}${generalDocs(t, v)}${claimsLine(t)}${LEG_EMPTY}</section>`
  );
}
