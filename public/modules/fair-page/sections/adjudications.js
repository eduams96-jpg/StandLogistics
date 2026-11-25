// Ficha da Feira: separador central "✓ Adjudicações" (Transporte, Voos, Hotel, Rent-a-car, Outros). Puro, sem DOM.
import { phaseAttr } from '../phases.js';
import { buildFreightQuotesModel } from '../../transport/quotes.js';

const sumBy = (list, fn) => list.reduce((s, x) => s + (Number(fn(x)) || 0), 0);
const isRentalCar = (x) =>
  !x.archived && x.docType === 'support_van' && /aluguer/i.test(String(x.ownership || ''));

function shortFileName(name = '') {
  const s = String(name || 'Ficheiro');
  return s.length > 22 ? `${s.slice(0, 19)}…` : s;
}

function rowAttachmentsHtml(entityType, entityId, label, files = [], { esc, canEdit } = {}) {
  const list = (files || []).filter(
    (a) => a.entity_type === entityType && String(a.entity_id) === String(entityId),
  );
  const chips = list
    .map(
      (f) =>
        `<span class="adj-file-chip">` +
        `<button type="button" class="link-btn adj-file-open" data-fair-file="${esc(f.id)}" ` +
        `title="Abrir / pré-visualizar ${esc(f.file_name)}">📄 ${esc(shortFileName(f.file_name))}</button>` +
        (canEdit
          ? `<button type="button" class="adj-file-del" data-fair-file-del="${esc(f.id)}" ` +
            `aria-label="Remover anexo ${esc(f.file_name)}" title="Arquivar anexo">×</button>`
          : '') +
        `</span>`,
    )
    .join('');
  const add = canEdit
    ? `<button type="button" class="btn compact adj-attach-btn" ` +
      `data-adj-attach="${esc(entityType)}|${esc(entityId)}" ` +
      `data-adj-attach-label="${esc(label)}" ` +
      `title="Anexar documento (sincronizado com a Central de Documentos)">📎 Anexar</button>`
    : list.length
      ? ''
      : '<span class="muted">—</span>';
  return `<div class="adj-files">${chips}${add}</div>`;
}

function flightRouteCell(t, esc, fmtDate) {
  const orig = t.origin || t.from || '';
  const dest = t.destination || t.to || '';
  const sd = t.stopoverDetail || {};
  const via = sd.airport || (t.stopover ? String(t.stopover).split('(')[0].trim() : '');
  const dt = t.date ? fmtDate(t.date) : '—';
  const mainT = [t.time, t.arrivalTime].filter(Boolean).join(' - ');
  if (!via) {
    const legLine = [orig, dest].filter(Boolean).join(' - ') || '—';
    return {
      routeHtml: `<span class="adj-line-2">${esc(legLine)}</span>`,
      whenHtml: `<span class="adj-line-2">${esc(dt)}${mainT ? ` · ${esc(mainT)}` : ''}</span>`,
    };
  }
  const leg1 = `${orig || '—'} - ${via}`;
  const leg2 = `${via} - ${dest || '—'}`;
  const t1 = mainT || '—';
  const t2 = [sd.time, sd.arrivalTime].filter(Boolean).join(' - ');
  return {
    routeHtml:
      `<span class="adj-line-2">${esc(leg1)}</span>` + `<span class="adj-line-2">${esc(leg2)}</span>`,
    whenHtml:
      `<span class="adj-line-2">${esc(dt)} · ${esc(t1)}</span>` +
      (t2 ? `<span class="adj-line-2">${esc(t2)}</span>` : ''),
  };
}

function transportBlock(v, quotesModel, awardedQuotes, standaloneTrucks) {
  const { d, esc, euro, canEdit } = v;
  const files = d.files || [];
  const rows = [];
  for (const q of quotesModel.quotes) {
    const isAdj = q.status === 'Adjudicada';
    const act = canEdit
      ? `<button type="button" class="btn compact" data-adj-open-transport-email="${esc(q.id)}">` +
        `✉️ E-mail / Quadro</button>` +
        (isAdj
          ? `<button type="button" class="btn compact danger" ` +
            `data-adj-unadjudicate-quote="${esc(q.id)}">Remover adjudicação</button>`
          : '')
      : '';
    const attach = rowAttachmentsHtml(
      'freight_quote',
      q.id,
      `Transporte · ${q.carrier || 'Cotação'}`,
      files,
      {
        esc,
        canEdit,
      },
    );
    rows.push(
      `<tr><td><b>${esc(q.carrier)}</b><small>${esc(q.vehicleType)}${
        q.ldm ? ` · ${esc(q.ldm)} LDM` : ''
      }</small></td>` +
        `<td>${esc(q.route || 'Ida / Volta')}</td>` +
        `<td><b>${euro(q.priceTotal)}</b></td>` +
        `<td><span class="tag ${isAdj ? 'ok' : q.status === 'Recusada' ? 'bad' : 'warn'}">${esc(
          q.status,
        )}</span></td>` +
        `<td>${attach}</td>` +
        `<td><div class="row-actions">${act}</div></td></tr>`,
    );
  }
  for (const t of standaloneTrucks) {
    const isAdj = t.status === 'Adjudicado';
    const act =
      canEdit && isAdj
        ? `<button type="button" class="btn compact danger" ` +
          `data-adj-unadjudicate-truck="${esc(t.id)}">Remover adjudicação</button>`
        : canEdit
          ? `<button type="button" class="btn compact" data-truck-adjudicate="${esc(t.id)}">` +
            `✓ Adjudicar</button>`
          : '';
    const attach = rowAttachmentsHtml(
      'truck',
      t.id,
      `Camião · ${t.company || t.plate || 'Transporte'}`,
      files,
      { esc, canEdit },
    );
    rows.push(
      `<tr><td><b>${esc(t.company || 'Camião direto')}</b><small>${esc(
        [t.plate, t.driver].filter(Boolean).join(' · ') || 'Sem matrícula',
      )}</small></td>` +
        `<td>${esc(v.fmtDate(t.date))} ${esc(t.time || '')}</td>` +
        `<td><b>${euro(t.costAmount || 0)}</b></td>` +
        `<td><span class="tag ${isAdj ? 'ok' : 'warn'}">${esc(t.status || 'Em Cotação')}</span></td>` +
        `<td>${attach}</td>` +
        `<td><div class="row-actions">${act}</div></td></tr>`,
    );
  }

  const headBtn = canEdit
    ? `<button type="button" class="btn compact" data-adj-open-transport-panel>🚚 Abrir Painel</button>` +
      `<button type="button" class="btn compact primary" data-adj-open-transport-email="">✉️ E-mail Adjudicação</button>`
    : '';
  const body = rows.length
    ? `<div class="adj-table-wrap"><table class="adj-table"><thead><tr>` +
      `<th>Transportadora / Veículo</th><th>Percurso / Data</th><th>Valor</th><th>Estado</th>` +
      `<th>Anexos</th><th>Ações</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : '<div class="adj-empty">Sem cotações ou camiões registados.</div>';

  const totalAwarded =
    sumBy(awardedQuotes, (q) => q.priceTotal) +
    sumBy(
      standaloneTrucks.filter((t) => t.status === 'Adjudicado'),
      (t) => t.costAmount,
    );
  return (
    `<div class="adj-block"><div class="adj-block-head"><h5>🚚 Transporte</h5>` +
    `<div class="adj-block-meta"><span>Adjudicado: <b>${euro(totalAwarded)}</b></span>${headBtn}</div>` +
    `</div>${body}</div>`
  );
}

function flightsBlock(v, travels) {
  const { d, esc, fmtDate, euro, wm, canEdit } = v;
  const files = d.files || [];
  const rows = travels
    .slice()
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .map((t) => {
      const isAdj = t.status === 'Adjudicado';
      const ids = (t.workerIds || [t.workerId]).filter(Boolean).map(String);
      const pax = ids.map((id) => wm.get(id)?.name || 'Trabalhador').join(', ') || '—';
      const bags = [...new Set(Object.values(t.passengerBaggage || {}).filter(Boolean))].join(', ');
      const { routeHtml, whenHtml } = flightRouteCell(t, esc, fmtDate);
      const dis = canEdit ? '' : ' disabled';
      const attach = rowAttachmentsHtml(
        'travel',
        t.id,
        `${t.type || 'Voo'} ${t.flightNumber || t.company || ''}`.trim(),
        files,
        { esc, canEdit },
      );
      return (
        `<tr><td><b>${esc(t.type || 'Voo')}${
          t.flightNumber ? ` · ${esc(t.flightNumber)}` : ''
        }</b><small>${esc(t.company || 'Companhia não indicada')}</small></td>` +
        `<td>${whenHtml}</td><td>${routeHtml}${bags ? `<small>🧳 ${esc(bags)}</small>` : ''}</td>` +
        `<td>${esc(pax)}</td>` +
        `<td><input type="number" step="0.01" min="0" class="adj-price-in" ` +
        `data-adj-price="travel|${esc(t.id)}" value="${Number(t.costAmount || 0) || ''}" placeholder="0.00"${dis}></td>` +
        `<td><label class="adj-chk"><input type="checkbox" data-adj-toggle="travel|${esc(t.id)}"` +
        `${isAdj ? ' checked' : ''}${dis}> ${isAdj ? 'Adjudicado' : 'Em cotação'}</label></td>` +
        `<td>${attach}</td></tr>`
      );
    });
  const totalAwarded = sumBy(
    travels.filter((t) => t.status === 'Adjudicado'),
    (t) => t.costAmount,
  );
  const editBtn = canEdit
    ? '<button type="button" class="btn compact" data-adj-open-rt>✏️ Editar quadro Voos</button>'
    : '';
  const body = rows.length
    ? `<div class="adj-table-wrap"><table class="adj-table"><thead><tr>` +
      `<th>Voo / Companhia</th><th>Data &amp; Horário</th><th>Aeroportos</th><th>Passageiros</th>` +
      `<th>Valor (€)</th><th>Adjudicação</th><th>Anexos</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : '<div class="adj-empty">Sem voos registados nesta feira.</div>';
  return (
    `<div class="adj-block"><div class="adj-block-head"><h5>✈️ Voos</h5>` +
    `<div class="adj-block-meta"><span>Adjudicado: <b>${euro(totalAwarded)}</b></span>${editBtn}</div>` +
    `</div>${body}</div>`
  );
}

// Soma dos custos Adjudicados por origem (camiao, cotacao_frete, viagem, alojamento, rent_a_car, outros).
export function adjudicatedByOrigin(money) {
  const out = { camiao: 0, cotacao_frete: 0, viagem: 0, alojamento: 0, rent_a_car: 0, outros: 0 };
  for (const r of money?.rubricas || [])
    for (const l of r.linhas || []) {
      if (l.estado !== 'Adjudicado') continue;
      const k = Object.hasOwn(out, l.origem) ? l.origem : 'outros';
      out[k] += Number(l.valor) || 0;
    }
  return out;
}

function stayAdjValue(s, accommodationRooms) {
  const rms = accommodationRooms ? accommodationRooms(s) : Array.isArray(s.rooms) ? s.rooms : [];
  const hasFlags = rms.some((r) => r.adjudicated !== undefined);
  const hasPrices = rms.some((r) => r.price != null && r.price !== '');
  if (hasFlags && hasPrices) {
    return (
      Math.round(
        sumBy(
          rms.filter((r) => r.adjudicated),
          (r) => r.price,
        ) * 100,
      ) / 100
    );
  }
  return s.status === 'Adjudicado' ? Number(s.adjudicatedAmount ?? s.costAmount ?? 0) : 0;
}

function hotelsBlock(v, stays) {
  const { d, esc, fmtDate, euro, wm, canEdit, accommodationRooms } = v;
  const files = d.files || [];
  const rows = stays.map((s) => {
    const isAdj = s.status === 'Adjudicado';
    const rooms = accommodationRooms(s);
    const adjCount = rooms.filter((r) => r.adjudicated).length;
    const roomSummary = rooms.length
      ? (adjCount && adjCount < rooms.length ? `[${adjCount}/${rooms.length} adj.] ` : '') +
        rooms
          .map((r) => {
            const p = (r.workerIds || []).map((id) => wm.get(String(id))?.name || '').filter(Boolean);
            return `${r.type || 'TWIN'}${r.adjudicated ? ' ✓' : ''}${p.length ? ` (${p.join(', ')})` : ''}`;
          })
          .join(' · ')
      : `${(s.workerIds || []).length} hóspedes`;
    const dis = canEdit ? '' : ' disabled';
    const attach = rowAttachmentsHtml('accommodation', s.id, `Hotel · ${s.hotel || 'Alojamento'}`, files, {
      esc,
      canEdit,
    });
    return (
      `<tr><td><b>${esc(s.hotel || 'Hotel')}</b><small>${esc(roomSummary)}</small></td>` +
      `<td>${esc(fmtDate(s.checkin))} → ${esc(fmtDate(s.checkout))}</td>` +
      `<td><input type="number" step="0.01" min="0" class="adj-price-in" ` +
      `data-adj-price="accommodation|${esc(s.id)}" value="${Number(s.costAmount || 0) || ''}" placeholder="0.00"${dis}></td>` +
      `<td><label class="adj-chk"><input type="checkbox" data-adj-toggle="accommodation|${esc(s.id)}"` +
      `${isAdj ? ' checked' : ''}${dis}> ${isAdj ? 'Adjudicado' : 'Em cotação'}</label></td>` +
      `<td>${attach}</td>` +
      `<td><button type="button" class="btn compact" data-stay-rooming="${esc(s.id)}">🏨 Rooming</button></td></tr>`
    );
  });
  const totalAwarded = sumBy(stays, (s) => stayAdjValue(s, accommodationRooms));
  const editBtn = canEdit
    ? '<button type="button" class="btn compact" data-adj-open-rt>✏️ Editar quadro Hotel</button>'
    : '';
  const body = rows.length
    ? `<div class="adj-table-wrap"><table class="adj-table"><thead><tr>` +
      `<th>Hotel &amp; Quartos</th><th>Check-in → Check-out</th><th>Valor (€)</th><th>Adjudicação</th>` +
      `<th>Anexos</th><th>Ações</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : '<div class="adj-empty">Sem hotéis registados nesta feira.</div>';
  return (
    `<div class="adj-block"><div class="adj-block-head"><h5>🏨 Hotel</h5>` +
    `<div class="adj-block-meta"><span>Adjudicado: <b>${euro(totalAwarded)}</b></span>${editBtn}</div>` +
    `</div>${body}</div>`
  );
}

function carsBlock(v, cars) {
  const { d, esc, fmtDate, euro, canEdit } = v;
  const files = d.files || [];
  const rows = cars.map((c) => {
    const isAdj = c.status === 'Adjudicado';
    const pick = [c.pickupDate ? fmtDate(c.pickupDate) : '', c.pickupTime || ''].filter(Boolean).join(' - ');
    const ret = [c.returnDate ? fmtDate(c.returnDate) : '', c.returnTime || ''].filter(Boolean).join(' - ');
    const locs = [
      c.pickupLocation,
      c.returnLocation && c.returnLocation !== c.pickupLocation ? c.returnLocation : '',
    ]
      .filter(Boolean)
      .join(' → ');
    const dis = canEdit ? '' : ' disabled';
    const attach = rowAttachmentsHtml(
      'support_van',
      c.id,
      `Rent-a-car · ${c.rentalCompany || 'Viatura'}`,
      files,
      { esc, canEdit },
    );
    return (
      `<tr><td><b>${esc(c.rentalCompany || 'Rent-a-car')}</b><small>${esc(
        [c.vanType, c.rentalRef ? `Ref: ${c.rentalRef}` : ''].filter(Boolean).join(' · ') || '—',
      )}</small></td>` +
      `<td>${esc(pick || '—')}${ret ? `<small>Entrega: ${esc(ret)}</small>` : ''}</td>` +
      `<td>${esc(locs || '—')}</td>` +
      `<td><input type="number" step="0.01" min="0" class="adj-price-in" ` +
      `data-adj-price="car|${esc(c.id)}" value="${Number(c.rentalCost || 0) || ''}" placeholder="0.00"${dis}></td>` +
      `<td><label class="adj-chk"><input type="checkbox" data-adj-toggle="car|${esc(c.id)}"` +
      `${isAdj ? ' checked' : ''}${dis}> ${isAdj ? 'Adjudicado' : 'Em cotação'}</label></td>` +
      `<td>${attach}</td></tr>`
    );
  });
  const totalAwarded = sumBy(
    cars.filter((c) => c.status === 'Adjudicado'),
    (c) => c.rentalCost,
  );
  const body = rows.length
    ? `<div class="adj-table-wrap"><table class="adj-table"><thead><tr>` +
      `<th>Empresa / Viatura</th><th>Levantamento / Entrega</th><th>Local</th><th>Valor (€)</th>` +
      `<th>Adjudicação</th><th>Anexos</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : '<div class="adj-empty">Sem rent-a-car registado nesta feira.</div>';
  const editBtn = canEdit
    ? '<button type="button" class="btn compact" data-adj-open-rt>✏️ Editar carros</button>'
    : '';
  return (
    `<div class="adj-block"><div class="adj-block-head"><h5>🚗 Rent-a-car</h5>` +
    `<div class="adj-block-meta"><span>Adjudicado: <b>${euro(totalAwarded)}</b></span>${editBtn}</div>` +
    `</div>${body}</div>`
  );
}

function otherCostsBlock(v, otherCosts) {
  const { d, esc, euro, canEdit } = v;
  const files = d.files || [];
  const rows = otherCosts.map((c) => {
    const attach = rowAttachmentsHtml(
      'cost',
      c.id,
      `${c.category || 'Custo'} · ${c.description || c.vendor || ''}`.trim(),
      files,
      { esc, canEdit },
    );
    return (
      `<tr><td><b>${esc(c.category || 'Outras despesas')}</b><small>${esc(
        c.description || '—',
      )}</small></td>` +
      `<td>${esc(c.vendor || '—')}</td>` +
      `<td><b>${euro(c.amount || 0)}</b></td>` +
      `<td><span class="tag ${c.costStage === 'Cotação' ? 'warn' : 'ok'}">${esc(
        c.costStage || 'Adjudicado',
      )}</span></td>` +
      `<td>${attach}</td></tr>`
    );
  });
  const total = sumBy(otherCosts, (c) => c.amount);
  const body = rows.length
    ? `<div class="adj-table-wrap"><table class="adj-table"><thead><tr>` +
      `<th>Rubrica / Descrição</th><th>Fornecedor</th><th>Valor</th><th>Estado</th><th>Anexos</th>` +
      `</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : '<div class="adj-empty">Sem custos adicionais (empilhadores, eletricidade, vazios, etc.).</div>';
  return (
    `<div class="adj-block"><div class="adj-block-head"><h5>🏗️ Outros Serviços &amp; Custos</h5>` +
    `<div class="adj-block-meta"><span>Total: <b>${euro(total)}</b></span>` +
    `<button type="button" class="btn compact" id="adjOpenFinanceBtn">💶 Apuramento de Custos</button>` +
    `</div></div>${body}</div>`
  );
}

export function adjudicationsSectionHtml(v) {
  const { d, f, euro, money, canEdit } = v;
  const docs = d.fair_transport_doc || [];
  const quotesModel = buildFreightQuotesModel({
    transportDocs: docs,
    fair: f,
    budget: d.budget || [],
  });
  const awardedQuotes = quotesModel.quotes.filter((q) => q.status === 'Adjudicada');
  const standaloneTrucks = (d.truck || []).filter((t) => !t.quoteId);
  const travels = d.travel || [];
  const stays = d.accommodation || [];
  const cars = docs.filter(isRentalCar);
  const linkedTypes = new Set(['freight_quote', 'truck', 'travel', 'accommodation', 'support_van']);
  const otherCosts = (d.cost || []).filter((c) => !linkedTypes.has(c.linkedEntityType || ''));

  // Valores adjudicados: dos custos reais (fairMoney), como no Dinheiro e no Apuramento.
  // O "por adjudicar" continua a vir das entidades (cotações e valores ainda sem custo).
  const adjBy = adjudicatedByOrigin(money);
  const adjTransport = adjBy.camiao + adjBy.cotacao_frete;
  const pendTransport =
    (!awardedQuotes.length ? quotesModel.minPrice || 0 : 0) +
    sumBy(
      standaloneTrucks.filter((t) => t.status !== 'Adjudicado'),
      (t) => t.costAmount,
    );
  const adjFlights = adjBy.viagem;
  const pendFlights = sumBy(
    travels.filter((t) => t.status !== 'Adjudicado'),
    (t) => t.costAmount,
  );
  const adjHotel = adjBy.alojamento;
  const pendHotel = Math.max(
    0,
    sumBy(stays, (s) => s.costAmount) - sumBy(stays, (s) => stayAdjValue(s, v.accommodationRooms)),
  );
  const adjCar = adjBy.rent_a_car;
  const pendCar = sumBy(
    cars.filter((c) => c.status !== 'Adjudicado'),
    (c) => c.rentalCost,
  );
  const adjOther = adjBy.outros;
  const pendOther = 0;

  const totalBudget = money?.totais?.orcamentado || 0;
  const totalAdj = money?.totais?.adjudicado || 0;
  const totalSpent = money?.totais?.gasto || 0;
  const totalPend = pendTransport + pendFlights + pendHotel + pendCar + pendOther;
  const diff = totalBudget - totalAdj - totalSpent;
  const diffCls = !totalBudget ? '' : diff < 0 ? 'is-bad' : 'is-ok';

  const headActions =
    `<button type="button" class="btn" id="adjAgencyBtn">📩 Cotação / Agência</button>` +
    `<button type="button" class="btn" id="adjTripMapBtn">🧾 Mapa Voos/Hotel/Carro</button>` +
    (canEdit
      ? `<button type="button" class="btn primary" id="adjAwardAllTripsBtn">✓ Adjudicar Deslocações Pendentes</button>`
      : '');

  return (
    `<section class="card fair-span2" id="fairSecAdjudications" ${phaseAttr('fairSecAdjudications')}>` +
    `<div class="card-head"><div><h4>✓ Central de Adjudicações</h4>` +
    `<small>Transporte, voos, hotel, rent-a-car e custos sincronizados com Apuramento e Capa</small></div>` +
    `<div class="actions">${headActions}</div></div>` +
    `<div class="adj-kpis">` +
    `<div class="adj-kpi is-budget"><span>Orçamento da Feira</span><b>${euro(totalBudget)}</b></div>` +
    `<div class="adj-kpi is-ok"><span>Total Adjudicado</span><b>${euro(totalAdj)}</b></div>` +
    `<div class="adj-kpi ${totalPend > 0 ? 'is-warn' : ''}"><span>Por Adjudicar</span><b>${euro(
      totalPend,
    )}</b></div>` +
    `<div class="adj-kpi ${diffCls}"><span>Margem / Desvio</span><b>${
      totalBudget ? euro(diff) : '—'
    }</b></div></div>` +
    `<div class="adj-breakdown">` +
    `<span class="adj-chip">🚚 Transporte<b>${euro(adjTransport)}</b></span>` +
    `<span class="adj-chip">✈️ Voos<b>${euro(adjFlights)}</b></span>` +
    `<span class="adj-chip">🏨 Hotel<b>${euro(adjHotel)}</b></span>` +
    `<span class="adj-chip">🚗 Rent-a-car<b>${euro(adjCar)}</b></span>` +
    `<span class="adj-chip">🏗️ Outros<b>${euro(adjOther)}</b></span>` +
    (totalSpent ? `<span class="adj-chip">💶 Gasto direto<b>${euro(totalSpent)}</b></span>` : '') +
    `</div>` +
    transportBlock(v, quotesModel, awardedQuotes, standaloneTrucks) +
    flightsBlock(v, travels) +
    hotelsBlock(v, stays) +
    carsBlock(v, cars) +
    otherCostsBlock(v, otherCosts) +
    `</section>`
  );
}
