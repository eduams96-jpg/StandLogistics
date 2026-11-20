import {
  normalizeSkills,
  normalizeCertifications,
  certificationState,
  workerMeetsRequirements,
} from './workforce-qualifications.js';
import {
  normalizeStaffingNeeds,
  canonicalRole,
  roleMatches,
  buildFairStaffingPlan,
} from './staffing-planning.js';
import { fairOperationalBounds } from './capacity-planning.js';
import { uniqueTeam } from './people/team.js';
import { __pl } from './fair-page/pl.js';

const day = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? new Date(v) : new Date(String(v).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
};
const plus = (v, n) => {
  const d = day(v);
  if (!d) return null;
  d.setDate(d.getDate() + n);
  return d;
};
const iso = (v) => {
  const d = day(v);
  return d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : '';
};
const key = (v) =>
  String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const safe = (s) =>
  String(s ?? '').replace(
    /[&<>'"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c],
  );
const overlaps = (a1, a2, b1, b2) => {
  const A1 = day(a1),
    A2 = day(a2 || a1),
    B1 = day(b1),
    B2 = day(b2 || b1);
  return !!(A1 && A2 && B1 && B2 && A1 <= B2 && B1 <= A2);
};
const signature = (n) =>
  [
    canonicalRole(n.role),
    ...(n.skills || []).map((x) => `s:${key(x)}`).sort(),
    ...(n.certifications || []).map((x) => `c:${key(x)}`).sort(),
  ].join('|');
const profileLabel = (n) =>
  [n.role, (n.skills || []).join(', '), (n.certifications || []).map((x) => `✓ ${x}`).join(', ')]
    .filter(Boolean)
    .join(' · ');

function workerBusyForFair(workerId, fair, fairs, team, availability) {
  const b = fairOperationalBounds(fair),
    wid = String(workerId);
  if (
    (availability || []).some(
      (a) =>
        !a.archived &&
        String(a.workerId) === wid &&
        a.start &&
        overlaps(b.start, b.end, a.start, a.end || a.start),
    )
  )
    return true;
  const fairMap = new Map((fairs || []).map((f) => [String(f.id), f]));
  return (team || []).some(
    (t) =>
      String(t.workerId) === wid &&
      String(t.fairId) !== String(fair.id) &&
      (() => {
        const other = fairMap.get(String(t.fairId));
        if (!other) return false;
        const ob = fairOperationalBounds(other);
        return overlaps(b.start, b.end, ob.start, ob.end);
      })(),
  );
}

function maxConcurrent(entries = []) {
  const events = [];
  for (const e of entries) {
    const s = day(e.start),
      end = day(e.end || e.start);
    if (!s || !end) continue;
    events.push([s.getTime(), Number(e.required) || 0]);
    const after = new Date(end);
    after.setDate(after.getDate() + 1);
    events.push([after.getTime(), -(Number(e.required) || 0)]);
  }
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let current = 0,
    max = 0;
  for (const [, delta] of events) {
    current += delta;
    max = Math.max(max, current);
  }
  return max;
}

export function buildQualificationForecast({
  fairs = [],
  workers = [],
  team = [],
  availability = [],
  today = new Date(),
  horizonDays = 240,
} = {}) {
  team = uniqueTeam((team || []).filter((t) => !t.archived));
  const ref = day(today) || new Date(),
    horizon = plus(ref, horizonDays),
    activeWorkers = (workers || []).filter((w) => !w.archived),
    workerMap = new Map(activeWorkers.map((w) => [String(w.id), w]));
  const futureFairs = (fairs || [])
    .filter((f) => {
      const b = fairOperationalBounds(f),
        s = day(b.start),
        e = day(b.end);
      return s && e && e >= ref && s <= horizon && !f.archived && !f.isClosed && f.state !== 'Concluída';
    })
    .sort((a, b) =>
      String(fairOperationalBounds(a).start).localeCompare(String(fairOperationalBounds(b).start)),
    );
  const planByFair = new Map(),
    profiles = new Map();
  for (const fair of futureFairs) {
    const plan = buildFairStaffingPlan({ fair, workers: activeWorkers, team, fairs, availability });
    planByFair.set(String(fair.id), plan);
    const b = fairOperationalBounds(fair);
    for (const n of normalizeStaffingNeeds(fair.staffingNeeds)) {
      const sig = signature(n),
        p = profiles.get(sig) || {
          signature: sig,
          role: n.role,
          skills: n.skills || [],
          certifications: n.certifications || [],
          entries: [],
          requiredTotal: 0,
          gapTotal: 0,
          fairIds: new Set(),
          candidateMin: Infinity,
          qualifiedPoolMin: Infinity,
        };
      const row = plan.needs.find((x) => signature(x) === sig);
      p.entries.push({
        fair,
        start: b.start,
        end: b.end,
        required: n.required,
        gap: row?.gap || 0,
        candidates: row?.candidateCount ?? 0,
      });
      p.requiredTotal += n.required;
      p.gapTotal += row?.gap || 0;
      p.fairIds.add(String(fair.id));
      p.candidateMin = Math.min(p.candidateMin, row?.candidateCount ?? 0);
      profiles.set(sig, p);
    }
  }
  const scarcity = [...profiles.values()]
    .map((p) => {
      const latest = p.entries.reduce((x, e) => (!x || String(e.end) > String(x) ? e.end : x), ''),
        demandPeak = maxConcurrent(p.entries),
        qualifiedPool = activeWorkers.filter(
          (w) => roleMatches(p.role, w.role || '') && workerMeetsRequirements(w, p, latest).ok,
        ).length,
        buffer = qualifiedPool - demandPeak;
      const freePoolMin = p.entries.length
        ? Math.min(
            ...p.entries.map(
              (e) =>
                activeWorkers.filter(
                  (w) =>
                    roleMatches(p.role, w.role || '') &&
                    workerMeetsRequirements(w, p, e.end).ok &&
                    !workerBusyForFair(w.id, e.fair, fairs, team, availability),
                ).length,
            ),
          )
        : 0;
      const status =
        buffer < 0 || (p.gapTotal > 0 && freePoolMin === 0)
          ? 'critical'
          : buffer <= 1 || p.gapTotal > 0 || freePoolMin <= 1
            ? 'attention'
            : 'ok';
      return {
        ...p,
        fairCount: p.fairIds.size,
        demandPeak,
        qualifiedPool,
        freePoolMin,
        buffer,
        candidateMin: Number.isFinite(p.candidateMin) ? p.candidateMin : 0,
        status,
        label: profileLabel(p),
      };
    })
    .sort(
      (a, b) =>
        ({ critical: 0, attention: 1, ok: 2 })[a.status] - { critical: 0, attention: 1, ok: 2 }[b.status] ||
        a.buffer - b.buffer ||
        b.gapTotal - a.gapTotal ||
        a.label.localeCompare(b.label),
    );

  const expiryAlerts = [];
  for (const w of activeWorkers) {
    for (const cert of normalizeCertifications(w.certifications)) {
      if (!cert.expiry) continue;
      const exp = day(cert.expiry);
      if (!exp || exp < ref || exp > horizon) continue;
      const assigned = (team || [])
        .filter((t) => String(t.workerId) === String(w.id))
        .map((t) => futureFairs.find((f) => String(f.id) === String(t.fairId)))
        .filter(Boolean);
      const affected = [];
      for (const fair of assigned) {
        const b = fairOperationalBounds(fair),
          needs = normalizeStaffingNeeds(fair.staffingNeeds).filter((n) =>
            roleMatches(
              n.role,
              team.find((t) => String(t.workerId) === String(w.id) && String(t.fairId) === String(fair.id))
                ?.role ||
                w.role ||
                '',
            ),
          );
        for (const n of needs) {
          if ((n.certifications || []).some((c) => key(c) === key(cert.name)) && day(b.end) > exp) {
            affected.push(fair);
            break;
          }
        }
      }
      const days = Math.ceil((exp - ref) / 86400000),
        state = affected.length ? 'critical' : days <= 30 ? 'attention' : 'watch';
      expiryAlerts.push({ worker: w, cert, days, state, affectedFairs: affected });
    }
  }
  expiryAlerts.sort((a, b) => a.days - b.days || a.worker.name.localeCompare(b.worker.name));

  const demand = new Map();
  for (const p of scarcity) {
    for (const s of p.skills)
      demand.set(`skill|${key(s)}`, Math.max(demand.get(`skill|${key(s)}`) || 0, p.demandPeak));
    for (const c of p.certifications)
      demand.set(`cert|${key(c)}`, Math.max(demand.get(`cert|${key(c)}`) || 0, p.demandPeak));
  }
  const columnMap = new Map();
  for (const w of activeWorkers) {
    for (const s of normalizeSkills(w.skills || w.competencies)) {
      const id = `skill|${key(s)}`;
      if (!columnMap.has(id))
        columnMap.set(id, { id, type: 'skill', name: s, holders: 0, demand: demand.get(id) || 0 });
      columnMap.get(id).holders++;
    }
    for (const c of normalizeCertifications(w.certifications)) {
      const id = `cert|${key(c.name)}`;
      if (!columnMap.has(id))
        columnMap.set(id, { id, type: 'cert', name: c.name, holders: 0, demand: demand.get(id) || 0 });
      columnMap.get(id).holders++;
    }
  }
  for (const p of scarcity) {
    for (const s of p.skills) {
      const id = `skill|${key(s)}`;
      if (!columnMap.has(id))
        columnMap.set(id, { id, type: 'skill', name: s, holders: 0, demand: demand.get(id) || 0 });
    }
    for (const c of p.certifications) {
      const id = `cert|${key(c)}`;
      if (!columnMap.has(id))
        columnMap.set(id, { id, type: 'cert', name: c, holders: 0, demand: demand.get(id) || 0 });
    }
  }
  const columns = [...columnMap.values()].sort(
    (a, b) => b.demand - a.demand || a.holders - b.holders || a.name.localeCompare(b.name),
  );
  const matrixRows = activeWorkers.map((w) => {
    const skills = new Set(normalizeSkills(w.skills || w.competencies).map(key)),
      certs = normalizeCertifications(w.certifications);
    const cells = new Map();
    for (const c of columns) {
      if (c.type === 'skill')
        cells.set(c.id, {
          state: skills.has(key(c.name)) ? 'ok' : 'empty',
          label: skills.has(key(c.name)) ? 'Sim' : '—',
        });
      else {
        const matches = certs.filter((x) => key(x.name) === key(c.name));
        if (!matches.length) {
          cells.set(c.id, { state: 'empty', label: '—' });
          continue;
        }
        const best = matches
          .map((cert) => ({ cert, state: certificationState(cert, { referenceDate: ref, soonDays: 60 }) }))
          .sort(
            (a, b) =>
              (({ ok: 0, permanent: 0, soon: 1, expired: 2, unknown: 3 })[a.state.key] ?? 4) -
              ({ ok: 0, permanent: 0, soon: 1, expired: 2, unknown: 3 }[b.state.key] ?? 4),
          )[0];
        cells.set(c.id, {
          state: best.state.key,
          label: best.cert.expiry ? best.cert.expiry : best.state.label,
          cert: best.cert,
        });
      }
    }
    return { worker: w, cells };
  });
  const criticalScarcity = scarcity.filter((x) => x.status === 'critical').length,
    attentionScarcity = scarcity.filter((x) => x.status === 'attention').length,
    blockingExpiries = expiryAlerts.filter((x) => x.affectedFairs.length).length;
  return {
    today: ref,
    horizon,
    horizonDays,
    futureFairs,
    workers: activeWorkers,
    planByFair,
    scarcity,
    expiryAlerts,
    columns,
    matrixRows,
    criticalScarcity,
    attentionScarcity,
    blockingExpiries,
  };
}

export function qualificationForecastHtml(model, { esc = safe, fmtDate = (x) => x } = {}) {
  const top = model.scarcity.filter((x) => x.status !== 'ok').slice(0, 10),
    exp = model.expiryAlerts.slice(0, 10);
  return `<div class="qualification-forecast-kpis"><article
    class="${model.criticalScarcity ? 'critical' : ''}">
    <span>Escassez crítica</span><b>${model.criticalScarcity}</b><small>perfil(is) sem margem estrutural</small>
    </article><article class="${model.attentionScarcity ? 'attention' : ''}">
    <span>Em atenção</span><b>${model.attentionScarcity}</b><small>perfil(is) com margem curta</small>
    </article><article class="${model.blockingExpiries ? 'critical' : ''}">
    <span>Validades bloqueantes</span><b>${model.blockingExpiries}</b><small>certificado(s) expiram antes de Feira atribuída</small>
    </article><article>
    <span>Horizonte</span><b>${model.futureFairs.length}</b><small>Feiras analisadas nos próximos ${model.horizonDays} dias</small>
    </article></div>
  <div class="qualification-forecast-grid"><section class="card"><div class="card-head"><div>
    <b>Perfis mais escassos</b><small>Pico simultâneo vs. pessoas tecnicamente aptas</small></div></div><div
    class="qualification-scarcity-list">${
      top
        .map(
          (p) =>
            `<button class="${p.status}"
    data-qual-profile="${esc(p.signature)}"><span><b>${esc(p.role)}</b>` +
            `<small>${esc([...(p.skills || []), ...(p.certifications || []).map((x) => `✓ ${x}`)].join(' · ') || 'Sem requisito técnico adicional')}</small>` +
            `</span><span
    class="qualification-scarcity-metrics"><strong>${p.demandPeak} / ${p.qualifiedPool}</strong><small>pico / pool · margem ${p.buffer >= 0 ? '+' : ''}${p.buffer}</small></span></button>`,
        )
        .join('') || '<div class="empty compact">Sem escassez estrutural detetada no horizonte atual.</div>'
    }</div>
    </section>
  <section class="card"><div class="card-head"><div>
    <b>Certificações a caducar</b><small>Prioridade às que comprometem Feiras já atribuídas</small></div>
    </div><div class="qualification-expiry-list">${
      exp
        .map(
          (x) =>
            `<button class="${x.state}"
    data-qual-worker="${esc(x.worker.id)}"><span><b>${esc(x.worker.name)}</b><small>${esc(x.cert.name)} ` +
            `· ${fmtDate(x.cert.expiry)}</small></span>` +
            `<strong>${x.affectedFairs.length ? `${__pl(x.affectedFairs.length, 'Feira afetada', 'Feiras afetadas')}` : x.days <= 0 ? 'Hoje' : `${x.days}d`}</strong>` +
            `</button>`,
        )
        .join('') || '<div class="empty compact">Sem certificações a caducar neste horizonte.</div>'
    }</div>
    </section></div>`;
}

export function qualificationMatrixHtml(model, { query = '', esc = safe, limitColumns = 14 } = {}) {
  const q = key(query),
    columns = model.columns.slice(0, Math.max(1, limitColumns)),
    rows = model.matrixRows.filter(
      (r) => !q || key(`${r.worker.name || ''} ${r.worker.role || ''} ${r.worker.company || ''}`).includes(q),
    );
  return (
    `<div class="qualification-matrix-meta">
    <span>${__pl(rows.length, 'trabalhador', 'trabalhadores')}</span><span>${columns.length} qualificações ` +
    `visíveis${model.columns.length > columns.length ? ` de ${model.columns.length}` : ''}</span><span>Prioridade: procura ` +
    `futura → menor cobertura</span>
    </div><div class="qualification-matrix-wrap"><table class="qualification-matrix"><thead><tr>
    <th>Trabalhador</th>${columns
      .map(
        (c) => `<th
    title="${esc(c.type === 'cert' ? 'Certificação' : 'Competência')}: ${esc(c.name)}">
    <span>${c.type === 'cert' ? 'Cert.' : 'Comp.'}</span><b>${esc(c.name)}</b><small>${__pl(c.holders, 'pessoa', 'pessoas')} · procura ${c.demand}</small>
    </th>`,
      )
      .join('')}</tr></thead><tbody>${
      rows
        .map(
          (r) =>
            `<tr><td><b>${esc(r.worker.name || 'Trabalhador')}</b><small>${esc(r.worker.role || 'Sem função')}</small></td>${columns
              .map((c) => {
                const cell = r.cells.get(c.id) || { state: 'empty', label: '—' };
                return `<td class="qual-cell ${esc(cell.state)}"
                title="${esc(cell.label)}">${cell.state === 'ok' || cell.state === 'permanent' ? '✓' : cell.state === 'soon' ? '!' : cell.state === 'expired' ? '×' : '—'}</td>`;
              })
              .join('')}</tr>`,
        )
        .join('') ||
      `<tr><td colspan="${columns.length + 1}">Sem trabalhadores para a pesquisa atual.</td></tr>`
    }</tbody></table></div><div class="qualification-matrix-legend"><span><i
    class="ok">✓</i> válido / competência</span><span><i class="soon">!</i> caduca ≤60 dias</span><span><i
    class="expired">×</i> caducada</span><span><i>—</i> não registada</span></div>`
  );
}

export function qualificationProfileDetail(model, signature) {
  return model.scarcity.find((x) => x.signature === signature) || null;
}
