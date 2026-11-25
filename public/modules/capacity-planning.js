import { buildFairStaffingPlan } from './staffing-planning.js';
import { uniqueTeam } from './people/team.js';
import { __pl } from './fair-page/pl.js';
const asDay = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? new Date(v) : new Date(String(v).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
};
const iso = (v) => {
  const d = asDay(v);
  return d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : '';
};
const plus = (v, n) => {
  const d = asDay(v);
  if (!d) return null;
  d.setDate(d.getDate() + n);
  return d;
};
const overlaps = (a1, a2, b1, b2) => {
  const A1 = asDay(a1),
    A2 = asDay(a2 || a1),
    B1 = asDay(b1),
    B2 = asDay(b2 || b1);
  return !!(A1 && A2 && B1 && B2 && A1 <= B2 && B1 <= A2);
};
const unique = (a) => [...new Set((a || []).filter(Boolean).map(String))];
const safe = (s) =>
  String(s ?? '').replace(
    /[&<>'"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c],
  );
const monthName = (year, m, style = 'short') =>
  new Date(year, m, 1, 12).toLocaleDateString('pt-PT', { month: style });

export function fairOperationalBounds(f = {}) {
  const start = f.anticipationStart || f.buildStart || f.eventStart || '',
    end = f.dismantleEnd || f.dismantleStart || f.eventEnd || f.eventStart || start;
  return { start, end };
}

export function monthOverlapDays(start, end, year, month) {
  const a = asDay(start),
    b = asDay(end || start);
  if (!a || !b) return 0;
  const ms = new Date(year, month, 1, 12),
    me = new Date(year, month + 1, 0, 12),
    s = a > ms ? a : ms,
    e = b < me ? b : me;
  return s <= e ? Math.round((e - s) / 86400000) + 1 : 0;
}

function workerMonthCapacity(offDays, monthDays = 30) {
  return Math.max(1, monthDays - Math.min(monthDays, Number(offDays) || 0));
} // todos os dias do mês, incluindo fins de semana
function loadState(fairDays, offDays, monthDays = 30) {
  const capacity = workerMonthCapacity(offDays, monthDays),
    ratio = capacity ? fairDays / capacity : fairDays ? 2 : 0;
  return {
    capacity,
    ratio,
    state: ratio >= 1 ? 'overload' : ratio >= 0.75 ? 'attention' : fairDays > 0 ? 'active' : 'free',
  };
}

function fairConflicts(fair, assignedIds, allAssignments, availability) {
  const b = fairOperationalBounds(fair),
    impacted = new Set(),
    reasons = new Map();
  for (const wid of assignedIds) {
    const avs = (availability || []).filter(
      (a) =>
        !a.archived &&
        String(a.workerId) === String(wid) &&
        a.start &&
        overlaps(b.start, b.end, a.start, a.end || a.start),
    );
    if (avs.length) {
      impacted.add(String(wid));
      reasons.set(String(wid), `Indisponível (${avs[0].reason || avs[0].kind || 'sem motivo'})`);
    }
    const other = (allAssignments.get(String(wid)) || []).find(
      (x) =>
        String(x.id) !== String(fair.id) &&
        overlaps(b.start, b.end, fairOperationalBounds(x).start, fairOperationalBounds(x).end),
    );
    if (other) {
      impacted.add(String(wid));
      reasons.set(String(wid), `Sobreposição com ${other.name || 'outra Feira'}`);
    }
  }
  return { impacted: [...impacted], reasons };
}

function calendarCandidates(fair, workers, allAssignments, availability, excludeIds = []) {
  const b = fairOperationalBounds(fair),
    excluded = new Set(excludeIds.map(String));
  return workers
    .filter((w) => !w.archived && !excluded.has(String(w.id)))
    .filter((w) => {
      const hasFair = (allAssignments.get(String(w.id)) || []).some(
        (f) =>
          String(f.id) !== String(fair.id) &&
          overlaps(b.start, b.end, fairOperationalBounds(f).start, fairOperationalBounds(f).end),
      );
      const hasOff = (availability || []).some(
        (a) =>
          !a.archived &&
          String(a.workerId) === String(w.id) &&
          a.start &&
          overlaps(b.start, b.end, a.start, a.end || a.start),
      );
      return !hasFair && !hasOff;
    });
}

export function buildCapacityModel({
  fairs = [],
  workers = [],
  team = [],
  availability = [],
  year = new Date().getFullYear(),
  today = new Date(),
} = {}) {
  team = uniqueTeam((team || []).filter((t) => !t.archived));
  availability = availability.map((a) => ({
    ...a,
    start: a.start || a.startDate || a.dateStart || '',
    end: a.end || a.endDate || a.dateEnd || a.start || a.startDate || a.dateStart || '',
  }));
  year = Number(year) || new Date().getFullYear();
  const activeWorkers = workers.filter((w) => !w.archived),
    fairMap = new Map(fairs.map((f) => [String(f.id), f])),
    workerMap = new Map(workers.map((w) => [String(w.id), w])),
    allAssignments = new Map();
  for (const row of team) {
    const f = fairMap.get(String(row.fairId));
    if (!f || !row.workerId) continue;
    const ar = allAssignments.get(String(row.workerId)) || [];
    ar.push(f);
    allAssignments.set(String(row.workerId), ar);
  }
  const yearStart = `${year}-01-01`,
    yearEnd = `${year}-12-31`;
  const rows = activeWorkers.map((w) => {
    const fs = (allAssignments.get(String(w.id)) || []).filter((f) =>
      overlaps(fairOperationalBounds(f).start, fairOperationalBounds(f).end, yearStart, yearEnd),
    );
    const avs = availability.filter(
      (a) =>
        !a.archived &&
        String(a.workerId) === String(w.id) &&
        a.start &&
        overlaps(a.start, a.end || a.start, yearStart, yearEnd),
    );
    const months = Array.from({ length: 12 }, (_, m) =>
      fs.reduce((n, f) => {
        const b = fairOperationalBounds(f);
        return n + monthOverlapDays(b.start, b.end, year, m);
      }, 0),
    );
    const offMonths = Array.from({ length: 12 }, (_, m) =>
      avs.reduce((n, x) => n + monthOverlapDays(x.start, x.end || x.start, year, m), 0),
    );
    const monthLoad = months.map((v, m) => loadState(v, offMonths[m], new Date(year, m + 1, 0).getDate()));
    const total = months.reduce((x, y) => x + y, 0),
      offTotal = offMonths.reduce((x, y) => x + y, 0),
      overloadMonths = monthLoad.filter((x) => x.state === 'overload').length,
      attentionMonths = monthLoad.filter((x) => x.state === 'attention').length;
    const peakRatio = Math.max(0, ...monthLoad.map((x) => x.ratio)),
      peakMonth = monthLoad.findIndex((x) => x.ratio === peakRatio);
    return {
      w,
      fs,
      avs,
      months,
      offMonths,
      monthLoad,
      total,
      offTotal,
      overloadMonths,
      attentionMonths,
      peakRatio,
      peakMonth,
    };
  });
  const months = Array.from({ length: 12 }, (_, m) => {
    const scheduled = rows.reduce((n, r) => n + r.months[m], 0),
      off = rows.reduce((n, r) => n + r.offMonths[m], 0),
      overloaded = rows.filter((r) => r.monthLoad[m].state === 'overload').length,
      attention = rows.filter((r) => r.monthLoad[m].state === 'attention').length,
      free = rows.filter((r) => r.months[m] === 0 && r.offMonths[m] < 10).length;
    const availableCapacity = rows.reduce((n, r) => n + r.monthLoad[m].capacity, 0),
      utilization = availableCapacity ? scheduled / availableCapacity : 0;
    return {
      month: m,
      scheduled,
      off,
      overloaded,
      attention,
      free,
      availableCapacity,
      utilization,
      state: overloaded ? 'overload' : utilization >= 0.75 ? 'attention' : scheduled ? 'active' : 'free',
    };
  });
  const todayDay = asDay(today) || new Date(),
    horizon = plus(todayDay, 180),
    futureFairs = fairs
      .filter((f) => {
        const b = fairOperationalBounds(f),
          end = asDay(b.end),
          start = asDay(b.start);
        return (
          start &&
          end &&
          end >= todayDay &&
          start <= horizon &&
          !f.archived &&
          !f.isClosed &&
          f.state !== 'Concluída'
        );
      })
      .sort((a, b) =>
        String(fairOperationalBounds(a).start).localeCompare(String(fairOperationalBounds(b).start)),
      );
  const fairRisks = futureFairs.map((f) => {
    const plan = buildFairStaffingPlan({ fair: f, workers: activeWorkers, team, fairs, availability }),
      b = fairOperationalBounds(f),
      days = Math.max(
        1,
        Math.round(((asDay(b.end) || asDay(b.start)) - (asDay(b.start) || todayDay)) / 86400000) + 1,
      );
    const assignedIds = unique(team.filter((t) => String(t.fairId) === String(f.id)).map((t) => t.workerId)),
      candidates = plan.hasPlan
        ? plan.needs.flatMap((n) => n.candidates)
        : calendarCandidates(f, activeWorkers, allAssignments, availability, assignedIds),
      candidateIds = new Set();
    const uniqueCandidates = candidates.filter(
      (w) => w && !candidateIds.has(String(w.id)) && candidateIds.add(String(w.id)),
    );
    return {
      fair: f,
      staffingPlan: plan,
      hasPlan: plan.hasPlan,
      requiredTotal: plan.requiredTotal,
      gapTotal: plan.gapTotal,
      assignedIds,
      assigned: assignedIds.map((id) => workerMap.get(String(id))).filter(Boolean),
      impactedIds: plan.impactedIds,
      impactReasons: plan.impacted,
      replacementNeed: plan.hasPlan ? plan.gapTotal : plan.impactedIds.length,
      unstaffed: assignedIds.length === 0,
      candidates: uniqueCandidates.slice(0, 8),
      candidateCount: uniqueCandidates.length,
      days,
      state: plan.hasPlan
        ? plan.gapTotal
          ? 'critical'
          : plan.impactedIds.length
            ? 'attention'
            : 'ok'
        : assignedIds.length === 0
          ? 'critical'
          : plan.impactedIds.length
            ? 'attention'
            : 'unplanned',
    };
  });
  const overloadedWorkerMonths = rows.reduce((n, r) => n + r.overloadMonths, 0),
    attentionWorkerMonths = rows.reduce((n, r) => n + r.attentionMonths, 0),
    riskFairs = fairRisks.filter((x) => x.unstaffed || x.replacementNeed > 0 || !x.hasPlan),
    peakMonth = months.reduce(
      (best, x) => (x.utilization > best.utilization ? x : best),
      months[0] || { month: 0, utilization: 0 },
    );
  const next30End = plus(todayDay, 30),
    calendarFree30 = activeWorkers.filter((w) => {
      const fs = allAssignments.get(String(w.id)) || [],
        busy = fs.some((f) =>
          overlaps(
            fairOperationalBounds(f).start,
            fairOperationalBounds(f).end,
            iso(todayDay),
            iso(next30End),
          ),
        ),
        off = availability.some(
          (a) =>
            !a.archived &&
            String(a.workerId) === String(w.id) &&
            a.start &&
            overlaps(a.start, a.end || a.start, iso(todayDay), iso(next30End)),
        );
      return !busy && !off;
    });
  return {
    year,
    today: todayDay,
    workers: activeWorkers,
    rows,
    months,
    fairRisks,
    riskFairs,
    overloadedWorkerMonths,
    attentionWorkerMonths,
    peakMonth,
    calendarFree30,
    allAssignments,
    availability,
  };
}

export function filterCapacityRows(rows = [], filters = {}) {
  const q = String(filters.q || '')
      .trim()
      .toLowerCase(),
    type = String(filters.type || ''),
    status = String(filters.status || '');
  return rows.filter(
    (r) =>
      (!type || r.w.workerType === type) &&
      (!q || `${r.w.name || ''} ${r.w.role || ''} ${r.w.company || ''}`.toLowerCase().includes(q)) &&
      (!status ||
        (status === 'overload'
          ? r.overloadMonths > 0
          : status === 'attention'
            ? r.attentionMonths > 0 && r.overloadMonths === 0
            : status === 'free'
              ? r.total === 0
              : status === 'loaded'
                ? r.total > 0
                : true)),
  );
}

export function capacityOverviewHtml(model) {
  const peak = model.peakMonth || {},
    risk = model.riskFairs || [],
    unstaffed = risk.filter((x) => x.unstaffed).length,
    gaps = risk.reduce((n, x) => n + Number(x.gapTotal || 0), 0),
    unplanned = risk.filter((x) => !x.hasPlan).length;
  return `<div class="capacity-forecast-kpis">
    <article class="cap-kpi-workers">
      <span>Trabalhadores ativos</span><b>${model.workers.length}</b>
      <small>${model.calendarFree30.length} livres nos próximos 30 dias</small>
    </article>
    <article class="cap-kpi-overload ${model.overloadedWorkerMonths ? 'attention' : ''}">
      <span>Sobrecargas no ano</span><b>${model.overloadedWorkerMonths}</b>
      <small>${__pl(model.attentionWorkerMonths, 'mês', 'meses')}-pessoa em atenção</small>
    </article>
    <article class="cap-kpi-risk ${risk.length ? 'attention' : ''}">
      <span>Feiras a rever</span><b>${risk.length}</b>
      <small>${__pl(gaps, 'vaga', 'vagas')} em falta · ${unplanned} sem plano · ${unstaffed} sem equipa</small>
    </article>
    <article class="cap-kpi-peak">
      <span>Pico anual</span><b>${monthName(model.year, peak.month ?? 0, 'long')}</b>
      <small>${Math.round((peak.utilization || 0) * 100)}% da capacidade estimada</small>
    </article>
  </div>`;
}

export function capacityMonthStripHtml(model) {
  return `<div class="capacity-month-forecast"
    aria-label="Previsão mensal de capacidade">${model.months
      .map(
        (x) =>
          `<button
    data-capacity-month="${x.month}"
    class="${x.state}"><span>${monthName(model.year, x.month)}</span><b>${Math.round(x.utilization * 100)}%</b>` +
          `<small>${x.scheduled}d${x.overloaded ? ` · ${x.overloaded} sobr.` : ''}</small><i
    style="--capacity-load:${Math.min(1.25, x.utilization)}"></i></button>`,
      )
      .join('')}</div>`;
}

export function capacityInsightsHtml(model, { esc = safe } = {}) {
  const risk = model.riskFairs || [];
  return `<div class="capacity-predictive-grid capacity-insights">
    <section class="card"><div class="card-head"><div><b>🛡️ Cobertura próxima</b><small>Necessidade planeada vs. disponibilidade real</small></div></div><div class="capacity-risk-list">${
      risk
        .slice(0, 6)
        .map(
          (x) =>
            `<button data-capacity-fair="${esc(x.fair.id)}"
              class="${x.state}"><span><b>${esc(x.fair.name || 'Feira')}</b>` +
            `<small>${
              !x.hasPlan
                ? 'Necessidades por função ainda não definidas'
                : x.gapTotal
                  ? `${__pl(x.gapTotal, 'vaga', 'vagas')} ` +
                    `em falta para ${x.requiredTotal} ` +
                    `planeadas`
                  : x.impactedIds.length
                    ? `${__pl(x.impactedIds.length, 'pessoa', 'pessoas')} em ` + `conflito/indisponíveis`
                    : 'Cobertura planeada completa'
            }</small></span>` +
            `<strong>${x.hasPlan ? `${__pl(x.candidateCount, 'reforço', 'reforços')}*` : 'Definir plano'}</strong></button>`,
        )
        .join('') ||
      '<div class="empty compact">Nenhuma Feira próxima com falhas de cobertura detetadas.</div>'
    }</div><p class="capacity-footnote">* Candidatos livres no calendário, com função, competências e certificações compatíveis com as vagas em falta.</p></section>
    <section class="card">
      <div class="card-head"><div>
        <b>✅ Capacidade livre (30 dias)</b>
        <small>${model.calendarFree30.length} trabalhadores disponíveis sem sobreposição</small>
      </div></div>
      <div class="capacity-free-workers capacity-free-grid">${
        model.calendarFree30
          .slice(0, 14)
          .map(
            (w) =>
              `<button data-capacity-worker="${esc(w.id)}"><span>` +
              `<b>${esc(w.name || 'Trabalhador')}</b>` +
              `<small>${esc(w.role || w.workerType || '')}</small></span></button>`,
          )
          .join('') || '<div class="empty compact">Sem trabalhadores totalmente livres nesta janela.</div>'
      }</div>${
        model.calendarFree30.length > 14
          ? `<small class="capacity-more">+ ${__pl(model.calendarFree30.length - 14, 'trabalhador', 'trabalhadores')}</small>`
          : ''
      }</section>
  </div>`;
}

export function capacityTableRowsHtml(rows = [], year, { esc = safe } = {}) {
  return (
    rows
      .map(
        (r) =>
          `<tr><td><b>${esc(r.w.name)}</b><small>${esc(r.w.role || '')}</small>${r.overloadMonths ? `<em>${r.overloadMonths} sobrecarga${r.overloadMonths === 1 ? '' : 's'}</em>` : ''}</td>${r.months
            .map((v, m) => {
              const l = r.monthLoad[m];
              return `<td class="capacity-cell ${l.state} ${r.offMonths[m] ? 'has-off' : ''}"
                data-capacity-cell="${esc(r.w.id)}|${m}">
                <b>${v || '—'}</b><small>${v ? `${Math.round(l.ratio * 100)}%` : ''}${r.offMonths[m] ? `${v ? ' · ' : ''}−${r.offMonths[m]} ind.` : ''}</small>
                </td>`;
            })
            .join(
              '',
            )}<td><b>${r.total}</b><small>${r.offTotal ? `−${r.offTotal} ind.` : ''}</small></td></tr>`,
      )
      .join('') || '<tr><td colspan="14">Sem trabalhadores para os filtros escolhidos.</td></tr>'
  );
}

export function capacityMonthDetail(model, workerId, month) {
  const r = model.rows.find((x) => String(x.w.id) === String(workerId)),
    m = Number(month);
  if (!r || m < 0 || m > 11) return null;
  const first = `${model.year}-${String(m + 1).padStart(2, '0')}-01`,
    last = iso(new Date(model.year, m + 1, 0, 12)),
    fs = r.fs.filter((f) =>
      overlaps(fairOperationalBounds(f).start, fairOperationalBounds(f).end, first, last),
    ),
    avs = r.avs.filter((x) => overlaps(x.start, x.end || x.start, first, last));
  return { row: r, month: m, first, last, fairs: fs, availability: avs, load: r.monthLoad[m] };
}

export function capacityMonthWorkers(model, month) {
  const m = Number(month);
  return model.rows
    .map((r) => ({ row: r, load: r.monthLoad[m], fairDays: r.months[m], offDays: r.offMonths[m] }))
    .sort((a, b) => b.load.ratio - a.load.ratio || b.fairDays - a.fairDays);
}
