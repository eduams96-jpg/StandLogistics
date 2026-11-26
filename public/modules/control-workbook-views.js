import { __pl } from './fair-page/pl.js';
import { buildControlWallHtml } from './control-wall-html.js';

const STATUSES = ['Por confirmar', 'Pendente', 'Pago', 'Cancelado'];

export const ctrlSummary = (row) => row.subject || row.service || row.supplier || '—';
export const ctrlDateOf = (row) => row.eventDate || row.dueDate || '';
export const ctrlMoney = (row, euro) => (row.amount == null ? row.marker || '—' : euro(row.amount));
export const ctrlOverdue = (row, today) => row.status === 'Pendente' && row.dueDate && row.dueDate < today;

function weekdayPt(iso = '') {
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(iso))) return '';
  const d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-PT', { weekday: 'short' }).replace('.', '');
}

function movementBadge(row, esc) {
  if (row.kind === 'Camião') {
    const isDescarga = /descarga|chegada/i.test(String(row.operation || row.subject || ''));
    return isDescarga
      ? `<span class="ctrl-op-pill truck-unload">📥 Descarga Camião</span>`
      : `<span class="ctrl-op-pill truck-load">📤 Carga Camião</span>`;
  }
  if (row.kind === 'Carrinha') {
    return `<span class="ctrl-op-pill van">🚐 Carrinha Apoio</span>`;
  }
  const sub = String(row.subType || '');
  if (/volta|regresso/i.test(sub)) return `<span class="ctrl-op-pill flight-ret">🛬 ${esc(sub)}</span>`;
  if (/carro|rent|aluguer/i.test(sub)) return `<span class="ctrl-op-pill car">🚗 ${esc(sub)}</span>`;
  return `<span class="ctrl-op-pill flight-out">✈️ ${esc(sub || 'Voo Ida')}</span>`;
}

export function renderQuotesHtml(rows, { esc, euro }) {
  const suppliers = [...new Set(rows.map((row) => row.supplier || 'Transportadora'))];
  const groups = new Map();
  for (const row of rows) {
    const key = [row.year, row.fairName].filter(Boolean).join(' · ') || 'Feira';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const adjRows = rows.filter((r) => /adjudic/i.test(String(r.status || '')) || r.visualMark);
  const adjTotal = adjRows.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  const heads = suppliers.map((s) => `<th>🚛 ${esc(s)}</th>`).join('');
  const body = [...groups]
    .map(([key, group]) => {
      const numericVals = group.map((r) => Number(r.amount)).filter((v) => Number.isFinite(v) && v > 0);
      const minVal = numericVals.length > 1 ? Math.min(...numericVals) : null;
      const cells = suppliers
        .map((supplier) => {
          const items = group
            .filter((row) => (row.supplier || 'Transportadora') === supplier)
            .map((row) => {
              const isAdj = /adjudic/i.test(String(row.status || '')) || !!row.visualMark;
              const isCheapest = minVal !== null && Number(row.amount) === minVal;
              const subBits = [
                row.legsLabel || '',
                row.ldm ? `${row.ldm}m` : '',
                row.plate || '',
                row.status || row.visualMark || '',
              ]
                .filter(Boolean)
                .map(esc)
                .join(' · ');
              return (
                `<div class="ctrl-quote-cell ${isAdj ? 'is-adj' : isCheapest ? 'is-best' : ''}">` +
                `<b>${isAdj ? '✓ ' : ''}${esc(String(ctrlMoney(row, euro)))}</b>` +
                `${subBits ? `<small>${subBits}</small>` : ''}</div>`
              );
            })
            .join('');
          return `<td>${items || '<span class="ctrl-muted">—</span>'}</td>`;
        })
        .join('');
      return `<tr><th scope="row" class="ctrl-quote-fair-th">🌍 ${esc(key)}</th>${cells}</tr>`;
    })
    .join('');

  return (
    `<div class="ctrl-pay-summary ctrl-quotes-summary">` +
    `<div><span>Fretes & Propostas</span><b>${rows.length}</b></div>` +
    `<div class="warn"><span>Feiras em Mapa</span><b>${groups.size}</b></div>` +
    `<div><span>Transportadoras</span><b>${suppliers.length}</b></div>` +
    `<div class="good"><span>Total Adjudicado</span><b>${euro(adjTotal)}</b></div>` +
    `</div>` +
    `<div class="card ctrl-table-card"><header class="ctrl-board-banner">` +
    `<div><h4>🚛 Mapa Comparativo de Transportes & Fretes</h4>` +
    `<small>Matriz por Feira × Transportadora · células a verde identificam os fretes adjudicados.</small></div>` +
    `</header><div class="ctrl-table-wrap"><table class="ctrl-table ctrl-quote-table">` +
    `<thead><tr><th>Feira / Edição</th>${heads}</tr></thead><tbody>${body}</tbody></table></div></div>`
  );
}

export function renderAgendaWallHtml(rows, { esc, fmtDate }) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.fairName || 'Sem feira indicada';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const legendHtml =
    `<div class="ctrl-agenda-guide">` +
    `<span><b>Mapa Operacional Automático:</b></span>` +
    `<span class="ctrl-guide-item">✈️ Voos & Rent-a-Car (partida → chegada, escala, mala e hotel)</span>` +
    `<span class="ctrl-guide-item">🚛 Camiões (datas/horas de carga e descarga, locais, matrícula e motorista)</span>` +
    `<span class="ctrl-guide-item">🚐 Carrinhas de apoio</span>` +
    `</div>`;

  const groupsHtml = [...groups.entries()]
    .map(([fairName, list]) => {
      const pax = list.filter((r) => r.kind === 'Passageiro').length;
      const trk = list.filter((r) => r.kind === 'Camião').length;
      const van = list.filter((r) => r.kind === 'Carrinha').length;
      const body = list
        .map((row) => {
          const kmCls = row.kind === 'Camião' ? 'truck' : row.kind === 'Carrinha' ? 'van' : 'passenger';
          const wk = weekdayPt(ctrlDateOf(row));
          const whoExtras = [
            row.flightNumber ? `<span class="ctrl-flight-badge">✈️ ${esc(row.flightNumber)}</span>` : '',
            row.plate ? `<span class="ctrl-plate-badge">${esc(row.plate)}</span>` : '',
            row.driver ? `<small class="ctrl-driver-tag">👤 ${esc(row.driver)}</small>` : '',
            row.passengerStatus ? `<small class="ctrl-pax-st">${esc(row.passengerStatus)}</small>` : '',
          ]
            .filter(Boolean)
            .join(' ');

          const routeBits = [
            row.route ? `<span class="ctrl-route-chip">📍 ${esc(row.route)}</span>` : '',
            row.luggage ? `<span class="ctrl-luggage-chip">🧳 ${esc(row.luggage)}</span>` : '',
          ]
            .filter(Boolean)
            .join(' ');
          const notes = row.notes ? `<p class="ctrl-row-notes">${esc(row.notes)}</p>` : '';
          const stayAgency = [
            row.hotel ? `<span class="ctrl-checkin-pill">🏨 ${esc(row.hotel)}</span>` : '',
            row.checkInDate
              ? `<span class="ctrl-checkin-pill">Check-in ${fmtDate(row.checkInDate)}</span>`
              : '',
            row.agency ? `<small class="ctrl-agency-lbl">${esc(row.agency)}</small>` : '',
          ]
            .filter(Boolean)
            .join(' ');

          return `<tr class="ctrl-wall-row kind-${kmCls}">
            <td class="ctrl-date-col">${wk ? `<span class="ctrl-wk">${esc(wk)}</span>` : ''}<b>${fmtDate(
              ctrlDateOf(row),
            )}</b></td>
            <td class="ctrl-schedule-col">${
              row.time
                ? `<span class="ctrl-time-pill">🕒 ${esc(row.time)}</span>`
                : '<span class="ctrl-muted">—</span>'
            }</td>
            <td>${movementBadge(row, esc)}</td>
            <td><div class="ctrl-who-cell"><b class="ctrl-subject-name">${esc(
              row.carrier && row.kind === 'Camião' ? row.carrier : ctrlSummary(row),
            )}</b><div class="ctrl-who-meta">${whoExtras}</div></div></td>
            <td>${routeBits || '<span class="ctrl-muted">—</span>'}${notes}</td>
            <td><div class="ctrl-stay-cell">${stayAgency || '<span class="ctrl-muted">—</span>'}</div></td>
          </tr>`;
        })
        .join('');
      return `<section class="card ctrl-board-group">
        <header class="ctrl-board-banner">
          <div><h4>🌍 ${esc(fairName)}</h4><small>${__pl(list.length, 'movimento operacional', 'movimentos operacionais')}</small></div>
          <div class="ctrl-board-counts">
            ${pax ? `<span class="ctrl-kind-pill passenger">✈️ ${pax} ${pax === 1 ? 'viagem' : 'viagens'}</span>` : ''}
            ${trk ? `<span class="ctrl-kind-pill truck">🚛 ${trk} ${trk === 1 ? 'mov. camião' : 'mov. camiões'}</span>` : ''}
            ${van ? `<span class="ctrl-kind-pill van">🚐 ${van}</span>` : ''}
          </div>
        </header>
        <div class="ctrl-table-wrap"><table class="ctrl-table ctrl-wall-table">
          <thead><tr><th>Data</th><th>Horário (Partida → Chegada)</th><th>Movimento</th><th>Passageiro / Viatura</th><th>Rota / Carga → Descarga & Mala</th><th>Hotel / Companhia</th></tr></thead>
          <tbody>${body}</tbody>
        </table></div>
      </section>`;
    })
    .join('');

  return legendHtml + groupsHtml;
}

export function renderPaymentsWallHtml(rows, today, { esc, euro, fmtDate, canEdit, importanceOf }) {
  const sum = (list) => list.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const totAll = sum(rows);
  const pendRows = rows.filter((r) => r.status === 'Pendente' || !r.status || r.status === 'Por confirmar');
  const overRows = rows.filter((r) => ctrlOverdue(r, today));
  const paidRows = rows.filter((r) => r.status === 'Pago');
  // Importância do vencimento (módulo do Hoje, carregado a pedido): só para o que ainda não foi pago.
  // Só os pendentes contam (como o cartão «Vencido»); sem data fica à parte.
  const isPending = (r) => r.status === 'Pendente';
  const impOf = (r) =>
    importanceOf && isPending(r) && ctrlDateOf(r)
      ? importanceOf({ date: ctrlDateOf(r), state: '' }, today)
      : 'normal';
  const bucket = (imp) => rows.filter((r) => isPending(r) && ctrlDateOf(r) && impOf(r) === imp);
  const lateRows = bucket('late');
  const soonRows = bucket('soon');
  const laterRows = bucket('normal');
  const undatedRows = rows.filter((r) => isPending(r) && !ctrlDateOf(r));

  const body = rows
    .map((row) => {
      const isOver = ctrlOverdue(row, today);
      const currentStatus = row.status || 'Por confirmar';
      const rowCls = isOver ? 'is-overdue' : currentStatus === 'Pago' ? 'is-paid' : '';
      const manual = !/^(inv|cost):/.test(String(row.id || ''));
      const statusEl = canEdit
        ? `<select class="ctrl-pay-select st-${currentStatus.toLowerCase().replace(/\s+/g, '-')}" data-ctrl-pay="${esc(
            row.id,
          )}" aria-label="${esc('Estado de ' + ctrlSummary(row))}">${STATUSES.map(
            (st) =>
              `<option value="${esc(st)}" ${currentStatus === st ? 'selected' : ''}>${esc(st)}</option>`,
          ).join('')}</select>`
        : `<span class="ctrl-pay-tag">${esc(currentStatus)}</span>`;
      const badge = isOver ? '<span class="ctrl-overdue">⚠️ Vencido</span>' : '';
      const actions = canEdit
        ? `<td class="ctrl-pay-actions">${
            manual
              ? `<button type="button" class="icon-btn" title="Editar" data-ctrl-pay-edit="${esc(row.id)}">✎</button>` +
                `<button type="button" class="icon-btn" title="Apagar" data-ctrl-pay-del="${esc(row.id)}">🗑</button>`
              : '<small class="muted" title="Vem das faturas/adjudicações da Feira">app</small>'
          }</td>`
        : '';
      return (
        `<tr class="ctrl-wall-row ${rowCls}">` +
        `<td><b>🌍 ${esc(row.fairName || '—')}</b></td>` +
        `<td><b class="ctrl-subject-name">${esc(ctrlSummary(row))}</b></td>` +
        `<td class="ctrl-amount-col"><b>${esc(String(ctrlMoney(row, euro)))}</b></td>` +
        `<td class="ctrl-date-col"><b class="ctrl-due imp-${impOf(row)}">${fmtDate(ctrlDateOf(row)) || '—'}</b></td>` +
        `<td class="ctrl-pay-text">${esc(row.paymentDetails || '')}</td>` +
        `<td class="ctrl-pay-text">${esc(row.notes || '')}</td>` +
        `<td><div class="ctrl-pay-cell">${statusEl}${badge}</div></td>${actions}</tr>`
      );
    })
    .join('');

  const stateTotals = importanceOf
    ? `<div class="ctrl-pay-states" id="controlPayStates">` +
      `<span class="ctrl-state-late">Vencidos <b>${lateRows.length}</b> · ${euro(sum(lateRows))}</span>` +
      `<span class="ctrl-state-soon">Próximos 3 dias <b>${soonRows.length}</b> · ${euro(sum(soonRows))}</span>` +
      `<span class="ctrl-state-later">Mais tarde <b>${laterRows.length}</b> · ${euro(sum(laterRows))}</span>` +
      `<span class="ctrl-state-undated">Sem data <b>${undatedRows.length}</b> · ${euro(sum(undatedRows))}</span>` +
      `</div>`
    : '';
  return (
    stateTotals +
    `<div class="ctrl-pay-summary">` +
    `<div><span>Total em Mapa</span><b>${euro(totAll)}</b></div>` +
    `<div class="warn"><span>Por liquidar (${pendRows.length})</span><b>${euro(sum(pendRows))}</b></div>` +
    `<div class="bad"><span>Vencido (${overRows.length})</span><b>${euro(sum(overRows))}</b></div>` +
    `<div class="good"><span>Pago (${paidRows.length})</span><b>${euro(sum(paidRows))}</b></div>` +
    `</div>` +
    `<div class="card ctrl-table-card"><header class="ctrl-board-banner">` +
    `<div><h4>💳 Pagamentos Pendentes</h4>` +
    `<small>Registados à mão no Controlo.</small></div>` +
    `</header><div class="ctrl-table-wrap"><table class="ctrl-table ctrl-wall-table">` +
    `<thead><tr><th>Feira</th><th>Serviço</th><th class="num">Valor</th><th>Data Limite</th><th>Dados Pagamento</th><th>Observações</th><th>Estado</th>${
      canEdit ? '<th></th>' : ''
    }</tr></thead>` +
    `<tbody>${body}</tbody></table></div></div>`
  );
}

export function renderMainTableHtml(state, rows, today, { esc, euro, fmtDate, canEdit }) {
  const importanceOf = state.importanceOf || null;
  if (!rows.length) return '';
  if (state.active === 'quotes') return renderQuotesHtml(rows, { esc, euro });
  if (state.active === 'payments')
    return renderPaymentsWallHtml(rows, today, { esc, euro, fmtDate, canEdit, importanceOf });
  return renderAgendaWallHtml(rows, { esc, fmtDate });
}

// Mapa de Controlo pronto a imprimir: HTML completo (usado na janela de impressão e no «Guardar PDF» do Desktop).
export function buildControlWallPage({ state, rows, tabLabel, todayIso, printedAt, esc, euro, fmtDate }) {
  const contentHtml = renderMainTableHtml(state, rows, todayIso, { esc, euro, fmtDate, canEdit: false });
  const fairSub = state.fair ? ` · Feira: ${esc(state.fair)}` : ' · Todas as Feiras';
  // Pagamentos Pendentes não é para afixação: cabeçalho compacto, sem «Stand Logistics · Todas as Feiras».
  const isPayments = state.active === 'payments';
  const count = __pl(rows.length, 'registo', 'registos');
  const headHtml = isPayments
    ? `<div class="wall-head wall-head-compact"><div><h1>💳 Pagamentos pendentes · ${printedAt}</h1>` +
      `<p>${state.fair ? `Feira: ${esc(state.fair)} · ` : ''}${count}</p></div></div>`
    : `<div class="wall-head">
      <div><h1>📋 ${esc(tabLabel || 'Controlo Operacional')}</h1><p>Stand Logistics${fairSub} · ${count}</p></div>
      <div class="wall-meta"><b>MAPA PARA AFIXAÇÃO</b><br>Impresso em <b>${printedAt}</b></div>
    </div>`;
  return buildControlWallHtml({
    title: `Mapa de Controlo · ${esc(tabLabel)}`,
    barTitle: isPayments ? esc(tabLabel) : `Mapa de Afixação · ${esc(tabLabel)}`,
    headHtml,
    contentHtml,
    tabLabel,
    printedAt,
    esc,
  });
}

export function openControlWallPrint({ toast, ...opts }) {
  const w = window.open('about:blank', '_blank');
  if (!w) return toast('Permite a abertura de janelas para imprimir o mapa.');
  w.document.open();
  w.document.write(buildControlWallPage(opts));
  w.document.close();
  const pBtn = w.document.getElementById('pBtn');
  if (pBtn) pBtn.onclick = () => w.print();
  try {
    w.focus();
  } catch {}
}
