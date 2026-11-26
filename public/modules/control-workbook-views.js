import { __pl } from './fair-page/pl.js';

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

export function openControlWallPrint({
  state,
  rows,
  tabLabel,
  todayIso,
  printedAt,
  esc,
  euro,
  fmtDate,
  toast,
}) {
  const contentHtml = renderMainTableHtml(state, rows, todayIso, {
    esc,
    euro,
    fmtDate,
    canEdit: false,
  });
  const w = window.open('about:blank', '_blank');
  if (!w) return toast('Permite a abertura de janelas para imprimir o mapa.');
  // Texto para content: do CSS (rodapé de página): sem aspas, barras nem '<' que fechem o <style>.
  const cssText = (v) => String(v ?? '').replace(/[\\"<>\n\r]/g, ' ');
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
  const barTitle = isPayments ? esc(tabLabel) : `Mapa de Afixação · ${esc(tabLabel)}`;
  w.document.open();
  w.document.write(`<!doctype html><html lang="pt"><head><meta charset="utf-8">
    <title>Mapa de Controlo · ${esc(tabLabel)}</title>
    <style>
      body{font:12px "Segoe UI",system-ui,Arial,sans-serif;color:#0f172a;margin:0;padding:22px 26px 46px;background:#fff}
      .no-print{display:flex;justify-content:space-between;align-items:center;background:#0f172a;color:#fff;padding:10px 16px;border-radius:8px;margin-bottom:16px}
      .no-print button{background:#2563eb;color:#fff;border:0;padding:8px 16px;border-radius:6px;font-weight:700;cursor:pointer}
      .wall-head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #0f172a;padding-bottom:10px;margin-bottom:14px}
      .wall-head h1{margin:0 0 3px;font-size:21px;letter-spacing:-.01em}
      .wall-head p{margin:0;color:#475569;font-size:12px;font-weight:600}
      .wall-meta{text-align:right;font-size:11.5px}
      .ctrl-agenda-guide{display:none}
      .ctrl-board-group,.ctrl-table-card{border:1.5px solid #94a3b8;border-radius:10px;overflow:hidden;margin-bottom:16px}
      .ctrl-board-banner{display:flex;justify-content:space-between;align-items:center;padding:9px 14px;background:#0f172a;color:#fff}
      .ctrl-board-banner h4{margin:0;font-size:15px;color:#fff}.ctrl-board-banner small{color:#cbd5e1;font-size:11px}
      .ctrl-board-counts{display:flex;gap:6px}
      .ctrl-board-banner,.wall-head{break-after:avoid}
      table{width:100%;border-collapse:collapse;font-size:11.5px}
      thead{display:table-header-group}tfoot{display:table-footer-group}tr{break-inside:avoid}
      th,td{border-bottom:1px solid #cbd5e1;padding:7px 10px;text-align:left;vertical-align:middle}
      th{background:#f1f5f9;font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#334155;font-weight:800}
      .num,.ctrl-amount-col{text-align:right;font-variant-numeric:tabular-nums}
      .ctrl-wk{display:inline-block;text-transform:uppercase;font-size:9.5px;font-weight:800;color:#64748b;margin-right:5px}
      .ctrl-kind-pill,.ctrl-op-pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:800;white-space:nowrap}
      .ctrl-kind-pill.passenger,.ctrl-op-pill.flight-out{background:#e0f2fe;color:#0369a1}
      .ctrl-op-pill.flight-ret{background:#ede9fe;color:#5b21b6}
      .ctrl-op-pill.car{background:#fef3c7;color:#b45309}
      .ctrl-kind-pill.truck,.ctrl-op-pill.truck-load{background:#dbeafe;color:#1e40af}
      .ctrl-op-pill.truck-unload{background:#dcfce7;color:#166534}
      .ctrl-kind-pill.van,.ctrl-op-pill.van{background:#ccfbf1;color:#0f766e}
      .ctrl-plate-badge{font-family:monospace;font-weight:800;background:#0f172a;color:#fff;padding:1px 6px;border-radius:4px;font-size:10.5px}
      .ctrl-flight-badge{font-weight:800;background:#eff6ff;color:#1d4ed8;padding:1px 6px;border-radius:4px;font-size:10.5px}
      .ctrl-time-pill,.ctrl-route-chip,.ctrl-luggage-chip,.ctrl-checkin-pill{
        display:inline-block;margin:2px 4px 0 0;padding:2px 7px;border-radius:5px;
        background:#f1f5f9;font-size:10.5px;font-weight:700
      }
      .ctrl-quote-cell.is-adj{background:#dcfce7;color:#166534;padding:4px 6px;border-radius:6px;border:1px solid #86efac}
      .ctrl-row-notes{margin:4px 0 0;color:#334155;font-size:11px}
      .ctrl-pay-summary{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}
      .ctrl-pay-summary>div{border:1px solid #cbd5e1;border-radius:8px;padding:8px 12px;background:#f8fafc}
      .ctrl-pay-summary span{display:block;font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700}
      .ctrl-pay-summary b{font-size:15px}
      .wall-head-compact{padding-bottom:6px;margin-bottom:10px;border-bottom-width:2px}
      .wall-head-compact h1{font-size:18px}
      .ctrl-pay-states{display:flex;gap:16px;margin:0 0 10px;font-size:12px;font-weight:700}
      .ctrl-pay-states b{font-size:13px}
      .ctrl-due.imp-late{color:#be123c}.ctrl-due.imp-soon{color:#b45309}
      .ctrl-overdue{background:#ffe4e6;color:#be123c;padding:2px 6px;border-radius:999px;font-size:10px;font-weight:800;margin-left:6px}
      .wall-footer{
        position:fixed;left:26px;right:26px;bottom:10px;padding-top:6px;border-top:1px solid #94a3b8;
        display:flex;justify-content:space-between;font-size:10.5px;font-weight:700;color:#334155;background:#fff
      }
      @media print{
        .no-print,.wall-footer{display:none!important}body{padding:0}
        .ctrl-board-group,.ctrl-table-card{border-radius:0;overflow:visible}
        @page{size:A4 landscape;margin:10mm 10mm 14mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
        @page{@bottom-left{content:"Stand Logistics · Mapa Operacional (${cssText(tabLabel)}) · Impresso em ${cssText(printedAt)}";font:700 9px 'Segoe UI',Arial,sans-serif;color:#334155}
          @bottom-right{content:"Página " counter(page) " de " counter(pages);font:700 9px 'Segoe UI',Arial,sans-serif;color:#334155}}
      }
    </style></head><body>
    <div class="no-print"><b>🗺️ ${barTitle}</b><button type="button" id="pBtn">🖨️ Imprimir / Guardar PDF</button></div>
    ${headHtml}
    ${contentHtml}
    <footer class="wall-footer">
      <span>Stand Logistics · Mapa Operacional (${esc(tabLabel)})</span>
      <span>Impresso em ${printedAt}</span>
    </footer>
    </body></html>`);
  w.document.close();
  const pBtn = w.document.getElementById('pBtn');
  if (pBtn) pBtn.onclick = () => w.print();
  try {
    w.focus();
  } catch {}
}
