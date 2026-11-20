// Ficha da Feira: Ocorrências. Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

function occurrenceRow(x, { esc, fmtDate }) {
  return (
    `<div class="mini-row action-row"><b>${esc(x.type || 'Ocorrência')}</b>` +
    `<span>${esc(x.description || '')} ${x.date ? `· ${fmtDate(x.date)}` : ''}</span><div class="row-actions">` +
    `<button class="icon-btn" data-fair-occurrence="${esc(x.id)}">✎</button>` +
    `<button class="icon-btn danger" data-fair-delete="occurrence|${esc(x.id)}|Ocorrência">×</button></div></div>`
  );
}

export function occurrencesSectionHtml(v) {
  const rows =
    v.d.occurrence.map((x) => occurrenceRow(x, v)).join('') ||
    '<div class="empty helpful">Sem ocorrências registadas.</div>';
  return (
    `<section class="card fair-secondary" id="fairSecOccurrences" ${phaseAttr('fairSecOccurrences')}>` +
    `<div class="card-head"><h4>Ocorrências</h4>${v.canEdit === false ? '' : '<button class="btn" id="fairAddOccurrence">+ Ocorrência</button>'}</div>` +
    `${rows}</section>`
  );
}
