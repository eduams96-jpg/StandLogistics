const day = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? new Date(v) : new Date(String(v).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
};
const safe = (s) =>
  String(s ?? '').replace(
    /[&<>'"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c],
  );
const diff = (a, b) => {
  const A = day(a),
    B = day(b);
  return A && B ? Math.round((A - B) / 86400000) : null;
};

export function fairOpsBarHtml({ readiness = {}, staffingPlan = {}, canEdit = true, esc = safe } = {}) {
  const staffingGap = Number(staffingPlan?.gapTotal || 0),
    team = Number(readiness?.teamIds?.length || 0),
    docs = Number(readiness?.docMissing?.length || 0),
    points = Number(readiness?.openTasks || 0),
    travel = Number(readiness?.pendingTravel || 0),
    stay = Number(readiness?.missingStay?.length || 0) + Number(readiness?.roomUnassigned?.length || 0);
  const metric = (label, value, jump, tone = '') =>
    `<button class="fair-ops-metric ${tone}" data-fair-jump="${jump}"><span>${esc(label)}</span><b>${esc(value)}</b></button>`;
  return `<div class="fair-ops-bar" aria-label="Ações rápidas da Feira"><div class="fair-ops-status">
    ${metric(
      'Cobertura',
      staffingPlan?.hasPlan
        ? `${Math.max(0, Number(staffingPlan.requiredTotal || 0) - staffingGap)}/${Number(staffingPlan.requiredTotal || 0)}`
        : team,
      'fairSecStaffing',
      staffingPlan?.hasPlan ? (staffingGap ? 'bad' : 'good') : team ? 'good' : 'bad',
    )}
    ${metric('Documentos', docs ? `${docs} em falta` : 'OK', 'fairSecDocs', docs ? 'bad' : 'good')}
    ${metric('Pontos', points || '0', 'fairSecTasks', points ? 'warn' : 'good')}
    ${metric('Bilhetes', travel || '0', 'fairSecTravel', travel ? 'warn' : 'good')}
    ${metric('Alojamento', stay || '0', 'fairSecStay', stay ? 'warn' : 'good')}
  </div>${
    canEdit
      ? `<div class="fair-ops-actions"><button class="btn primary"
    id="fairQuickPoint">＋ Ponto</button><button class="btn" id="fairQuickTravel">✈ Viagem</button><button
    class="btn" id="fairQuickCost">€ Custo</button><button class="btn" id="fairQuickFile">＋ Ficheiro</button>
    </div>`
      : ''
  }</div>`;
}

export function buildPlanningFocus(events = [], conflicts = [], todayValue = new Date(), limit = 6) {
  const today = day(todayValue);
  if (!today) return [];
  const rows = [];
  for (const e of events) {
    const start = day(e.date),
      end = day(e.end || e.date);
    if (!start || !end) continue;
    const days = diff(start, today),
      overdue = end < today && ['task', 'requirement', 'document'].includes(e.type),
      active = start <= today && end >= today;
    let score = 999,
      tone = 'normal',
      label = 'Próximo';
    if (overdue) {
      score = -100 + (days ?? 0);
      tone = 'critical';
      label = 'Atrasado';
    } else if (active) {
      score = -50;
      tone = ['task', 'requirement'].includes(e.type) ? 'attention' : 'today';
      label = 'Hoje';
    } else if (days !== null && days <= 7) {
      score = days;
      tone = days <= 2 ? 'attention' : 'normal';
      label = days === 1 ? 'Amanhã' : `Em ${days}d`;
    } else continue;
    rows.push({ ...e, _focusKind: 'event', _score: score, _tone: tone, _when: label });
  }
  for (const c of conflicts) {
    rows.push({
      id: `focus-conflict:${c.id}`,
      _focusKind: 'conflict',
      _score: c.severity === 'critical' ? -200 : -120,
      _tone: c.severity === 'critical' ? 'critical' : 'attention',
      _when: 'Conflito',
      title: c.title || 'Conflito',
      meta: c.meta || '',
      fairId: c.fairId,
      workerId: c.workerId,
      type: 'conflict',
    });
  }
  return rows
    .sort(
      (a, b) =>
        a._score - b._score ||
        String(a.date || '').localeCompare(String(b.date || '')) ||
        String(a.title || '').localeCompare(String(b.title || '')),
    )
    .slice(0, Math.max(1, limit));
}

export function planningFocusHtml(items = [], { esc = safe, fmtDate = (x) => x, canEdit = true } = {}) {
  return `<section class="planning-focus card"><div class="card-head"><div><span
    class="eyebrow">Prioridade diária</span><h4>Foco agora</h4>
    <small>${items.length ? 'O que merece ação primeiro, sem percorrer o calendário inteiro.' : 'Nada urgente no radar imediato.'}</small>
    </div><span class="planning-focus-count">${items.length}</span></div><div
    class="planning-focus-list">${
      items.length
        ? items
            .map(
              (e, i) => `<article
    class="planning-focus-item ${esc(e._tone || 'normal')}"><span class="planning-focus-rank">${i + 1}</span>
    <div class="planning-focus-copy"><div><b>${esc(e.title || 'Evento')}</b><span>${esc(e._when || '')}</span>
    </div><small>${esc(e.meta || '')}${e.date ? ` · ${fmtDate(e.date)}` : ''}</small></div><div
    class="planning-focus-actions">${
      e.workerId
        ? `<button class="btn"
    data-plan-focus-worker="${esc(e.workerId)}">Pessoa</button>`
        : ''
    }${
      e.fairId
        ? `<button class="btn"
    data-plan-focus-fair="${esc(e.fairId)}">Feira</button>`
        : ''
    }${
      e._focusKind === 'event'
        ? `<button
    class="btn"
    data-plan-focus-open="${esc(e.id)}">Abrir</button>`
        : ''
    }${
      canEdit && e._focusKind === 'event' && ['task', 'requirement'].includes(e.type)
        ? `<button
    class="btn" data-plan-focus-snooze="${esc(e.id)}" title="Adiar 1 dia">+1d</button><button
    class="btn primary" data-plan-focus-complete="${esc(e.id)}">Concluir</button>`
        : ''
    }</div>
    </article>`,
            )
            .join('')
        : '<div class="today-clear"><span>✓</span><div><b>Sem urgências imediatas</b>' +
          '<small>O calendário continua disponível abaixo para planeamento futuro.</small></div></div>'
    }</div>
    </section>`;
}

export function paletteMoveIndex(current, delta, count) {
  if (!count) return -1;
  const c = Number.isInteger(current) ? current : -1;
  return (c + delta + count) % count;
}

export function bindPaletteKeyboard(input, root, { onActivate } = {}) {
  if (!input || !root) return () => {};
  let index = -1;
  const items = () => [...root.querySelectorAll('.global-result')];
  const paint = () => {
    const xs = items();
    xs.forEach((x, i) => x.classList.toggle('keyboard-active', i === index));
    if (index >= 0) xs[index]?.scrollIntoView?.({ block: 'nearest' });
  };
  const onKey = (e) => {
    const xs = items();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      index = paletteMoveIndex(index, e.key === 'ArrowDown' ? 1 : -1, xs.length);
      paint();
      return;
    }
    if (e.key === 'Enter' && index >= 0 && xs[index]) {
      e.preventDefault();
      (onActivate || (() => xs[index].click()))(xs[index]);
      return;
    }
    if (e.key === 'Escape') index = -1;
  };
  const reset = () => {
    index = -1;
    paint();
  };
  input.addEventListener('keydown', onKey);
  input.addEventListener('input', reset);
  return () => {
    input.removeEventListener('keydown', onKey);
    input.removeEventListener('input', reset);
  };
}
