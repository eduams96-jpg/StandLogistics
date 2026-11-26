import { __pl } from './fair-page/pl.js';
const sevLabel = (v) =>
  ({ critical: 'Crítico', high: 'Alto', medium: 'Médio', low: 'Baixo' })[String(v || '').toLowerCase()] ||
  'Atenção';

export function renderTodayNow(queue, { esc, fmtDate, viewer = false }) {
  const items = (queue || []).slice(0, 5);
  return `<section class="card today-now-card"><div class="card-head"><div><span
    class="eyebrow">Prioridade</span><h4>Faz agora</h4>
    <small>${items.length ? 'Ações com maior impacto neste momento.' : 'Não há ações automáticas urgentes.'}</small>
    </div><span class="today-now-count">${items.length}</span></div><div
    class="today-now-list">${
      items.length
        ? items
            .map(
              (x, i) => `<article
    class="today-now-item ${esc(x.severity || 'medium')}"><span class="today-now-rank">${i + 1}</span><div
    class="today-now-copy"><div><b>${esc(x.title || 'Ação')}</b><span
    class="severity-chip ${esc(x.severity || 'medium')}">${sevLabel(x.severity)}</span></div>
    <small>${esc([x.fairName, x.meta].filter(Boolean).join(' · '))}${x.dueDate ? ` · prazo ${fmtDate(x.dueDate)}` : ''}</small>
    </div><div class="today-now-actions"><button class="btn"
    data-now-open="${esc(x.id)}">Abrir</button>${
      !viewer && x.quickAction === 'complete'
        ? `<button
    class="btn primary"
    data-now-complete="${esc(x.id)}">${esc(x.quickLabel || 'Concluir')}</button>`
        : ''
    }${
      !viewer
        ? `<button
    class="icon-btn" title="Adiar 1 dia" data-now-snooze="${esc(x.id)}">+1d</button>`
        : ''
    }</div>
    </article>`,
            )
            .join('')
        : '<div class="today-clear"><span>✓</span><div><b>Sem urgências automáticas</b>' +
          '<small>Usa a agenda e o estado das Feiras para antecipar o próximo passo.</small></div></div>'
    }</div>
    </section>`;
}

export function renderTodayFocusFair(f, { esc, fmtDate, embedded = false }) {
  if (!f)
    return embedded
      ? ''
      : `<section class="card today-focus-card empty-focus"><span>◎</span><div><h4>Sem Feira em foco</h4>
      <p>Quando existir uma Feira ativa, o próximo foco operacional aparece aqui.</p></div></section>`;
  const tag = embedded ? 'div' : 'section';
  const gap = (f.missingStay || 0) + (f.missingRoom || 0),
    when =
      f.days == null
        ? 'Sem data de início'
        : f.days < 0
          ? 'Operação já iniciada'
          : f.days === 0
            ? 'Começa hoje'
            : `Começa em ${__pl(f.days, 'dia', 'dias')}`;
  return `<${tag} class="card today-focus-card ${embedded ? 'embedded ' : ''}${esc(f.readiness || 'attention')}"><div
    class="today-focus-head"><div><span class="eyebrow">Feira em foco</span>
    <h4>${esc(f.name || 'Feira')}</h4><p>${esc([f.city, f.venue].filter(Boolean).join(' · '))}</p></div><div
    class="today-focus-score"><strong>${f.score}%</strong><span>${when}</span></div></div><div
    class="today-focus-bar"><i style="width:${Number(f.score) || 0}%"></i></div><div
    class="today-focus-metrics"><div><span>Críticos</span><b
    class="${f.critical ? 'bad' : ''}">${f.critical || 0}</b></div><div>
    <span>Bilhetes</span><b>${f.pendingTravel || 0}</b></div><div><span>Aloj./quarto</span><b>${gap}</b></div>
    <div><span>Pontos</span><b>${f.openPoints || 0}</b></div></div><div class="today-focus-foot">
    <small>${fmtDate(f.start)} → ${fmtDate(f.end)}</small><button class="btn primary"
    data-today-focus="${esc(f.fairId)}">Abrir centro da Feira →</button></div></${tag}>`;
}

export function todayOperationalHeadline(command = {}) {
  const s = command.summary || {};
  if (s.setupFairs)
    return {
      tone: 'attention',
      title: `${__pl(s.setupFairs, 'Feira', 'Feiras')} ainda por configurar`,
      detail:
        'Completa equipa, projetos, datas operacionais e restantes dados antes de confiar no indicador de preparação.',
    };
  if (s.criticalFairs)
    return {
      tone: 'critical',
      title: `${__pl(s.criticalFairs, 'Feira precisa', 'Feiras precisam')} de intervenção`,
      detail: 'Começa pela fila “Faz agora” e pelos bloqueios das Feiras críticas.',
    };
  if (s.attentionFairs)
    return {
      tone: 'attention',
      title: `${__pl(s.attentionFairs, 'Feira merece', 'Feiras merecem')} acompanhamento`,
      detail: 'Não há crise operacional, mas existem pontos que convém fechar antes de avançarem.',
    };
  if (s.activeFairs)
    return {
      tone: 'ready',
      title: 'Operação sob controlo',
      detail: `${__pl(s.readyFairs || 0, 'Feira ativa está', 'Feiras ativas estão')} com boa preparação operacional.`,
    };
  return {
    tone: 'neutral',
    title: 'Sem operações ativas',
    detail: 'Cria ou ativa uma Feira para começar a alimentar o centro operacional.',
  };
}
