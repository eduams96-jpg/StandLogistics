// Ficha da Feira: Contexto, Timeline e Dados da Feira. Puro: recebe `v`, devolve HTML.
import { phaseAttr } from '../phases.js';

function startLabel(days) {
  if (days == null) return '—';
  if (days < 0) return 'Já iniciado';
  return days === 0 ? 'Hoje' : `Em ${days}d`;
}

function contextHtml({ fairContext: fc, euro }) {
  const over = fc.budget && fc.committed > fc.budget ? 'bad' : '';
  return (
    `<section class="card fair-span2" id="fairSecContext" ${phaseAttr('fairSecContext')}>` +
    `<div class="card-head"><div><h4>Contexto da Feira</h4><small>Resumo da Feira.</small></div></div>` +
    `<div class="fair-context-strip"><div><span>Projetos</span><b>${fc.projects}</b></div>` +
    `<div><span>Ficheiros</span><b>${fc.files}</b></div>` +
    `<div><span>Orçamento</span><b>${euro(fc.budget)}</b></div>` +
    `<div><span>Comprometido</span><b class="${over}">${euro(fc.committed)}</b></div>` +
    `<div><span>Início operacional</span><b>${startLabel(fc.daysToStart)}</b></div></div></section>`
  );
}

function timelineHtml({ f, fmtPhase }) {
  const phases = [
    ['Antecipação', f.anticipationStart, f.anticipationEnd],
    ['Montagem', f.buildStart, f.buildEnd],
    ['Feira', f.eventStart, f.eventEnd],
    ['Desmontagem', f.dismantleStart, f.dismantleEnd],
  ].filter(([, a, z]) => a || z);
  const body = phases.length
    ? `<div class="timeline-steps">${phases
        .map(
          ([n, a, z]) =>
            `<div><b>${n}</b><span>${fmtPhase(a)}${z && z !== a ? ` → ${fmtPhase(z)}` : ''}</span></div>`,
        )
        .join('')}</div>`
    : '<div class="empty helpful">Ainda não existem fases com datas definidas.</div>';
  return (
    `<section class="card fair-secondary" id="fairSecTimeline" ${phaseAttr('fairSecTimeline')}>` +
    `<h4>Timeline</h4>${body}</section>`
  );
}

function dataHtml({ f, esc }) {
  return (
    `<section class="card fair-secondary" id="fairSecData" ${phaseAttr('fairSecData')}>` +
    `<h4>Dados da Feira</h4><div class="detail-list">` +
    `<div><span>Estado</span><b>${esc(f.state || '—')}</b></div>` +
    `<div><span>Cidade</span><b>${esc(f.city || '—')}</b></div>` +
    `<div><span>País</span><b>${esc(f.country || '—')}</b></div>` +
    `<div><span>Recinto</span><b>${esc(f.venue || '—')}</b></div></div></section>`
  );
}

export function contextSectionHtml(v) {
  return contextHtml(v) + timelineHtml(v) + dataHtml(v);
}
