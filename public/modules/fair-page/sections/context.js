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

export function fairStateTone(state = '') {
  const s = String(state || '').toLowerCase();
  if (/canc|anul/.test(s)) return 'bad';
  if (/concl|fech|arquiv/.test(s)) return 'closed';
  if (/adjudic|confirm|ativ|pront/.test(s)) return 'ok';
  if (/or[çc]|cota/.test(s)) return 'quote';
  if (/mont|curso|decorr/.test(s)) return 'live';
  if (/plane|prep/.test(s)) return 'plan';
  return 'neutral';
}

function dataHtml({ f, esc }) {
  const tone = fairStateTone(f.state);
  return (
    `<section class="card fair-secondary" id="fairSecData" ${phaseAttr('fairSecData')}>` +
    `<h4>Dados da Feira</h4><div class="detail-list fair-data-grid">` +
    `<div class="fair-data-item fair-data-state"><span>Estado</span>` +
    `<b><span class="fair-state-pill tone-${tone}">${esc(f.state || '—')}</span></b></div>` +
    `<div class="fair-data-item fair-data-city"><span>Cidade</span><b>${esc(f.city || '—')}</b></div>` +
    `<div class="fair-data-item fair-data-country"><span>País</span><b>${esc(f.country || '—')}</b></div>` +
    `<div class="fair-data-item fair-data-venue"><span>Recinto</span><b>${esc(f.venue || '—')}</b>` +
    `${f.address ? `<small class="fair-data-sub">${esc(f.address)}</small>` : ''}</div></div></section>`
  );
}

export function contextSectionHtml(v) {
  return contextHtml(v) + timelineHtml(v) + dataHtml(v);
}
