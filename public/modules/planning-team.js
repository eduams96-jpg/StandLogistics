import { __pl } from './fair-page/pl.js';
const day = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? new Date(v) : new Date(String(v).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
};
const iso = (v) => {
  const d = day(v);
  return d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : '';
};
const plus = (v, n) => {
  const d = day(v);
  if (!d) return null;
  d.setDate(d.getDate() + n);
  return d;
};
const overlaps = (a1, a2, b1, b2) => {
  const A1 = day(a1),
    A2 = day(a2 || a1),
    B1 = day(b1),
    B2 = day(b2 || b1);
  return !!(A1 && A2 && B1 && B2 && A1 <= B2 && B1 <= A2);
};
const safe = (s) =>
  String(s ?? '').replace(
    /[&<>'"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c],
  );

export function planningWindowMatch(event, windowKey = '', todayValue = new Date()) {
  if (!windowKey) return true;
  const today = day(todayValue),
    start = day(event?.date),
    end = day(event?.end || event?.date);
  if (!today || !start || !end) return false;
  if (windowKey === 'today') return overlaps(start, end, today, today);
  if (windowKey === '7') return end >= today && start <= plus(today, 7);
  if (windowKey === '30') return end >= today && start <= plus(today, 30);
  if (windowKey === 'overdue')
    return ['task', 'requirement', 'document'].includes(event?.type) && end < today;
  return true;
}

export function filterPlanningEvents(events = [], filters = {}, todayValue = new Date()) {
  const q = String(filters.q || '')
      .trim()
      .toLowerCase(),
    fair = String(filters.fair || ''),
    type = String(filters.type || ''),
    windowKey = String(filters.window || '');
  return events.filter(
    (e) =>
      (!fair || String(e.fairId || '') === fair) &&
      (!type || e.type === type) &&
      planningWindowMatch(e, windowKey, todayValue) &&
      (!q || `${e.title || ''} ${e.meta || ''}`.toLowerCase().includes(q)),
  );
}

export function planningSummary(events = [], conflicts = [], todayValue = new Date()) {
  const today = day(todayValue),
    overdue = events.filter((e) => planningWindowMatch(e, 'overdue', today)).length,
    todayCount = events.filter((e) => planningWindowMatch(e, 'today', today)).length,
    next7 = events.filter(
      (e) => planningWindowMatch(e, '7', today) && !planningWindowMatch(e, 'overdue', today),
    ).length;
  return {
    today: todayCount,
    next7,
    overdue,
    conflicts: conflicts.length,
    critical: conflicts.filter((x) => x.severity === 'critical').length,
  };
}

export function planningSummaryHtml(s = {}) {
  return `<div class="planning-summary" aria-label="Resumo operacional do planeamento">
    <button data-plan-window="today"><span>Hoje</span><b>${Number(s.today || 0)}</b><small>eventos ativos</small></button>
    <button data-plan-window="7"><span>Próximos 7 dias</span><b>${Number(s.next7 || 0)}</b><small>itens no radar</small></button>
    <button data-plan-window="overdue" class="${Number(s.overdue || 0) ? 'attention' : ''}"><span>Atrasados</span><b>${Number(s.overdue || 0)}</b><small>tarefas / documentos</small></button>
    <button data-plan-conflicts
      class="${Number(s.conflicts || 0) ? 'critical' : ''}"><span>Conflitos</span><b>${Number(s.conflicts || 0)}</b><small>${Number(s.critical || 0)} críticos</small></button>
  </div>`;
}

const eventButton = (e, esc = safe) =>
  `<button class="calendar-event ${safe(e.type)} ${e.phase ? `phase-${safe(e.phase)}` : ''}"
    data-plan-event="${esc(e.id)}"
    title="${esc(e.title)}${e.meta ? ` · ${esc(e.meta)}` : ''}">${esc(e.title)}</button>`;

export function planningMonthHtml(events = [], cursor = new Date(), { esc = safe } = {}) {
  const y = cursor.getFullYear(),
    m = cursor.getMonth(),
    first = new Date(y, m, 1, 12),
    last = new Date(y, m + 1, 0, 12),
    start = plus(first, -((first.getDay() + 6) % 7)),
    end = plus(last, 6 - ((last.getDay() + 6) % 7)),
    days = [];
  for (let d = new Date(start); d <= end; d = plus(d, 1)) days.push(new Date(d));
  return `<div class="calendar-head">
    <b>${first.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })}</b></div><div
    class="month-grid"><div class="weekday">Seg</div><div class="weekday">Ter</div><div
    class="weekday">Qua</div><div class="weekday">Qui</div><div class="weekday">Sex</div><div
    class="weekday">Sáb</div><div class="weekday">Dom</div>${days
      .map((d) => {
        const date = iso(d),
          ev = events.filter((e) => overlaps(e.date, e.end || e.date, date, date)),
          other = d.getMonth() !== m,
          today = date === iso(new Date());
        return `<div class="calendar-day ${other ? 'other' : ''} ${today ? 'today' : ''}"><span>${d.getDate()}</span>${ev
          .slice(0, 6)
          .map((e) => eventButton(e, esc))
          .join('')}${
          ev.length > 6
            ? `<div class="calendar-day-extra">${ev
                .slice(6)
                .map((e) => eventButton(e, esc))
                .join('')}</div><button type="button" class="calendar-more-btn" data-plan-day-more="${
                ev.length - 6
              }">+${ev.length - 6} mais</button>`
            : ''
        }</div>`;
      })
      .join('')}</div>`;
}

export function planningWeekHtml(events = [], cursor = new Date(), { esc = safe } = {}) {
  const start = plus(cursor, -((cursor.getDay() + 6) % 7)),
    days = Array.from({ length: 7 }, (_, i) => plus(start, i));
  return `<div class="week-grid">${days
    .map((d) => {
      const date = iso(d),
        ev = events.filter((e) => overlaps(e.date, e.end || e.date, date, date));
      return `<div class="week-day"><header>
        <b>${d.toLocaleDateString('pt-PT', { weekday: 'short' })}</b><span>${d.getDate()}</span>
        </header>${
          ev
            .map(
              (e) => `<button
        class="week-event ${esc(e.type)} ${e.phase ? `phase-${esc(e.phase)}` : ''}"
        data-plan-event="${esc(e.id)}"><b>${esc(e.title)}</b><small>${esc(e.meta || '')}</small></button>`,
            )
            .join('') || '<small class="muted">Sem eventos</small>'
        }</div>`;
    })
    .join('')}</div>`;
}

export function planningListHtml(
  events = [],
  cursor = new Date(),
  { esc = safe, fmtDate = (x) => x, typeLabel = (x) => x, canEdit = true } = {},
) {
  const from = plus(cursor, -15),
    to = plus(cursor, 60),
    xs = events.filter((e) => {
      const d = day(e.date);
      return d && d >= from && d <= to;
    });
  return `<div class="table"><div class="row head plan-list-row">
    <span>Data</span><span>Tipo</span><span>Evento</span><span>Informação</span><span>Ações</span>
    </div>${
      xs
        .map(
          (e) => `<div class="row plan-list-row">
    <span>${fmtDate(e.date)}${e.end && e.end !== e.date ? ` → ${fmtDate(e.end)}` : ''}</span><span><span
    class="tag">${esc(typeLabel(e.type))}</span></span><span><button class="link-btn"
    data-plan-event="${esc(e.id)}"><b>${esc(e.title)}</b></button></span><span>${esc(e.meta || '')}</span><span
    class="row-actions"><button class="btn"
    data-plan-event="${esc(e.id)}">Abrir</button>${
      canEdit && ['task', 'requirement'].includes(e.type)
        ? `<button
    class="btn plan-snooze" data-plan-snooze="${esc(e.id)}" title="Adiar 1 dia"></button><button
    class="btn primary" data-plan-complete="${esc(e.id)}">Concluir</button>`
        : ''
    }</span>
    </div>`,
        )
        .join('') || '<div class="empty">Sem eventos.</div>'
    }</div>`;
}

export function teamCoverageHtml(rows = [], { esc = safe, fmtDate = (x) => x } = {}) {
  if (!rows.length) return '<div class="empty">Sem Feiras futuras.</div>';
  return `<div class="team-coverage-grid">${rows
    .map(
      (r) =>
        `<article
    class="team-coverage-card ${esc(r.status || 'ok')}"><div class="team-coverage-head"><div>
    <span>${esc(r.status === 'critical' ? 'Crítico' : r.status === 'attention' ? 'Atenção' : 'Cobertura OK')}</span>
    <h4>${esc(r.name || 'Feira')}</h4><small>${fmtDate(r.start)} → ${fmtDate(r.end)}</small></div>
    <b>${Number(r.assigned || 0)}</b></div><div class="team-coverage-metrics">
    <span><b>${Number(r.unavailable || 0)}</b> indisponíveis</span><span><b>${Number(r.docRisk || 0)}</b> doc. em risco</span>` +
        `<span><b>${Number(r.conflicts || 0)}</b> conflitos</span><span><b>${Number(r.travelPending || 0)}</b> viagens pend.</span>
    </div><div class="actions"><button class="btn primary"
    data-team-fair-open="${esc(r.id)}">Abrir Feira</button></div></article>`,
    )
    .join('')}</div>`;
}

export function teamPeopleHtml(items = [], { esc = safe, fmtDate = (x) => x, canEdit = true } = {}) {
  if (!items.length) return '<div class="empty">Sem resultados.</div>';
  const label = (w) =>
    w.archived
      ? 'Arquivado'
      : w._unavailable?.length
        ? 'Indisponível'
        : w._status === 'ok'
          ? 'Disponível'
          : w._status === 'attention'
            ? 'Atenção'
            : 'Crítico';
  const initials = (name) =>
    String(name || 'P')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');
  return `<div class="team-list"><div class="team-list-head team-list-head-v2">
    <span>Estado</span><span>Pessoa & Função</span><span>Vínculo</span><span>Documentação</span><span>Próxima Feira & Alertas</span><span>Ações</span>
    </div>${items
      .map(
        (w) => `<div class="team-list-row team-list-row-v2 ${esc(w.archived ? 'muted' : w._status)}"><span
    class="team-state">${label(w)}</span><button class="link-btn team-person-cell" data-team-worker="${esc(w.id)}"
    title="Abrir perfil e documentação"><span class="team-avatar ${w.workerType === 'Externo' ? 'ext' : 'int'}">${esc(
      initials(w.name),
    )}</span><span class="team-person-copy"><b>${esc(w.name)}</b><small>${esc(w.role || 'Sem função')}</small></span></button><span
    class="team-bond"><span class="team-bond-pill ${w.workerType === 'Externo' ? 'ext' : 'int'}">${esc(
      w.workerType || 'Interno',
    )}</span>${w.company ? `<small>${esc(w.company)}</small>` : ''}</span><span><button type="button"
    class="team-doc-pill ${esc(w._docState || 'ok')}" data-team-worker="${esc(w.id)}"
    title="Gerir identificação e documentos no perfil">🪪 ${esc(w._docLabel || 'Ver perfil')}${
      w._extraDocsCount ? ` · +${w._extraDocsCount}` : ''
    }</button></span><span class="team-ops-col">${
      w._next
        ? `<button
    class="link-btn team-next-link"
    data-team-next-fair="${esc(w._next.id)}"><b>${esc(w._next.name)}</b><small>${fmtDate(w._nextStart || w._next?.eventStart || '')}</small></button>`
        : '<span class="muted">Sem Feira futura</span>'
    }<span
    class="team-flags">${(w._unavailable || [])
      .map(
        (a) => `<span
    class="bad">⛔ ${esc(a.reason || a.kind || 'Indisponível')} até ${fmtDate(a.end || a.start)}</span>`,
      )
      .join('')}${w._travelPending ? '<span class="warn">✈ Viagem pendente</span>' : ''}${
      w._conflicts?.length
        ? `<span
    class="bad">⚠ ${__pl(w._conflicts.length, 'conflito', 'conflitos')}</span>`
        : ''
    }</span></span><span
    class="row-actions"><button type="button" class="btn compact" data-team-worker="${esc(w.id)}"
    title="Abrir perfil e documentação">Perfil</button>${
      canEdit
        ? `<button class="icon-btn" title="Editar dados"
    data-team-worker-edit="${esc(w.id)}">✎</button>${
      !w.archived
        ? `<button class="icon-btn"
    title="Registar indisponibilidade" data-team-absence="${esc(w.id)}">⛔</button>`
        : ''
    }<button
    class="icon-btn" title="${w.archived ? 'Reativar' : 'Arquivar'}"
    data-team-worker-archive="${esc(w.id)}">${w.archived ? '↺' : '🗄'}</button>`
        : ''
    }</span>
    </div>`,
      )
      .join('')}</div>`;
}
export function occupancyHtml(
  workers = [],
  fairs = [],
  team = [],
  availability = [],
  {
    esc = safe,
    fmtDate = (x) => x,
    fairBounds = (f) => ({ start: f.eventStart, end: f.eventEnd || f.eventStart }),
  } = {},
) {
  if (!fairs.length) return '<div class="empty">Sem Feiras futuras.</div>';
  const map = new Set(team.map((t) => `${t.workerId}|${t.fairId}`)),
    unavailable = (w, f) =>
      availability.some(
        (a) =>
          String(a.workerId) === String(w.id) &&
          !a.archived &&
          overlaps(a.start, a.end || a.start, fairBounds(f).start, fairBounds(f).end),
      );
  return `<div class="occupancy-legend"><span><i class="busy"></i> Atribuído</span><span><i
    class="unavailable"></i> Indisponível</span><span><i class="collision"></i> Conflito</span></div><div
    class="occupancy-wrap"><table class="occupancy"><thead><tr><th>Trabalhador</th>${fairs
      .map(
        (f) => `<th>
    <button class="link-btn"
    data-team-fair-open="${esc(f.id)}"><b>${esc(f.name)}</b></button><small>${fmtDate(fairBounds(f).start)}</small>
    </th>`,
      )
      .join('')}</tr></thead><tbody>${workers
      .map(
        (w) =>
          `<tr><td><button class="link-btn" data-team-worker="${esc(w.id)}"><b>${esc(w.name)}</b></button><small>${esc(w.role || '')}</small></td>${fairs
            .map((f) => {
              const busy = map.has(`${w.id}|${f.id}`),
                off = unavailable(w, f),
                collision = busy && off;
              return `<td class="${collision ? 'collision' : busy ? 'busy' : off ? 'unavailable' : ''}">${collision ? '⚠' : busy ? '✓' : off ? '—' : ''}</td>`;
            })
            .join('')}</tr>`,
      )
      .join('')}</tbody></table></div>`;
}
