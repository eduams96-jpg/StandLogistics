// Ficha da Feira: Presenças & Horas (Subcontratados). Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

const sum = (rows, pick) => rows.reduce((n, x) => n + pick(x), 0);
const hours = (x) => Number(x.hours ?? 0);
const extra = (x) => Number(x.extraHours || 0);

function workerRow([wid, rows], { wm, esc, pl }) {
  const w = wm.get(wid),
    totalH = sum(rows, hours),
    extraH = sum(rows, extra);
  return (
    `<div class="mini-row action-row"><b>${esc(w?.name || 'Trabalhador')}</b>` +
    `<span>${pl(rows.length, 'dia', 'dias')} · ${totalH}h${extraH ? ` + ${extraH}h extra` : ''}</span>` +
    `<div class="row-actions"><button class="icon-btn" data-att-worker="${esc(wid)}" title="Ver detalhe">→</button>` +
    `</div></div>`
  );
}

function bodyHtml(v) {
  const { attendances, pl } = v;
  const byWorker = new Map();
  attendances.forEach((a) => {
    if (!byWorker.has(String(a.workerId))) byWorker.set(String(a.workerId), []);
    byWorker.get(String(a.workerId)).push(a);
  });
  const more =
    byWorker.size > 6
      ? `<div class="empty" style="color:#64748b">+ ${pl(byWorker.size - 6, 'trabalhador', 'trabalhadores')} ` +
        `com registos…</div>`
      : '';
  return (
    [...byWorker.entries()]
      .slice(0, 6)
      .map((e) => workerRow(e, v))
      .join('') +
    more +
    `<div style="margin-top:8px;padding-top:8px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b">` +
    `Total equipa: ${sum(attendances, hours)}h trabalhadas + ${sum(attendances, extra)}h extra registadas</div>`
  );
}

export function attendanceSectionHtml(v) {
  const { attendances, unique, pl } = v;
  const has = attendances.length > 0;
  const attDays = unique(attendances.map((x) => x.date)).length;
  const summary = has
    ? `${pl(unique(attendances.map((x) => x.workerId)).length, 'pessoa', 'pessoas')} · ` +
      `${pl(attDays, 'dia registado', 'dias registados')}`
    : 'Horas apontadas no Mapa de Horas de Subcontratados';
  const body = has
    ? bodyHtml(v)
    : '<div class="empty helpful">Sem horas apontadas. Abre o ⏱️ Mapa de Horas para apontar os subcontratados ' +
      'e os dias na Feira.</div>';
  return (
    `<section class="card ${has ? '' : 'fair-empty-section'}" id="fairSecAttendance" ${phaseAttr('fairSecAttendance')}>` +
    `<div class="card-head"><div><h4>Presenças & Horas (Subcontratados)</h4><small>${summary}</small></div>` +
    `<div class="actions"><button class="btn" id="fairSubTimesheetBtn" title="Mapa de Horas de Subcontratados">` +
    `⏱️ Mapa de Horas</button></div></div>${body}</section>`
  );
}
