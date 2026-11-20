import {
  normalizeSkills,
  normalizeRequirements,
  workerMeetsRequirements,
  qualificationIssueLabel,
} from './workforce-qualifications.js';
import { uniqueTeam } from './people/team.js';
import { comboInputHtml, bindComboFields, rememberDynamicValue } from './fair-form-helpers.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
const day = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? new Date(v) : new Date(String(v).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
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
const bounds = (f) => ({
  start: f?.anticipationStart || f?.buildStart || f?.eventStart || '',
  end:
    f?.dismantleEnd ||
    f?.dismantleStart ||
    f?.eventEnd ||
    f?.eventStart ||
    f?.anticipationStart ||
    f?.buildStart ||
    '',
});

export function canonicalRole(value = '') {
  let s = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const aliases = {
    montador: 'montagem',
    montadora: 'montagem',
    montadores: 'montagem',
    montadoras: 'montagem',
    montagem: 'montagem',
    electricista: 'eletricista',
    electricistas: 'eletricista',
    eletricistas: 'eletricista',
    eletricista: 'eletricista',
    carpinteiro: 'carpintaria',
    carpinteiros: 'carpintaria',
    carpinteira: 'carpintaria',
    carpinteiras: 'carpintaria',
    carpintaria: 'carpintaria',
    'chefe equipa': 'chefe de equipa',
    'chefe de equipa': 'chefe de equipa',
    'responsavel equipa': 'chefe de equipa',
    'responsavel de equipa': 'chefe de equipa',
    motoristas: 'motorista',
    motorista: 'motorista',
  };
  return aliases[s] || s;
}
export function roleMatches(required = '', actual = '') {
  const a = canonicalRole(required),
    b = canonicalRole(actual);
  if (!a || !b) return false;
  if (a === b) return true;
  const aw = a.split(' '),
    bw = b.split(' ');
  return (
    (aw.length > 1 && aw.every((x) => bw.includes(x))) || (bw.length > 1 && bw.every((x) => aw.includes(x)))
  );
}
export function normalizeStaffingNeeds(value) {
  const rows = Array.isArray(value)
    ? value
    : Object.entries(value && typeof value === 'object' ? value : {}).map(([role, required]) => ({
        role,
        required,
      }));
  const out = [];
  for (const row of rows) {
    const role = String(row?.role || row?.name || '').trim(),
      required = Math.max(0, Math.floor(Number(row?.required ?? row?.count ?? row?.qty) || 0)),
      req = normalizeRequirements(row || {});
    if (!role || !required) continue;
    const sig = [
      canonicalRole(role),
      ...req.skills.map((x) => `s:${canonicalRole(x)}`).sort(),
      ...req.certifications.map((x) => `c:${canonicalRole(x)}`).sort(),
    ].join('|');
    const hit = out.find((x) => x._sig === sig);
    if (hit) hit.required += required;
    else out.push({ role, required, skills: req.skills, certifications: req.certifications, _sig: sig });
  }
  return out.map(({ _sig, ...x }) => x);
}
export function staffingNeedsEditorHtml(value, { esc = safe, simple = false } = {}) {
  const rows = normalizeStaffingNeeds(value),
    mode = simple ? ' simple' : '';
  return `<div class="staffing-editor${mode}" data-staffing-editor data-staff-simple="${simple ? '1' : '0'}">
    <div class="staffing-editor-head">
    <span>Função</span><span>N.º</span>${simple ? '' : '<span>Competências obrigatórias</span><span>Certificações obrigatórias</span>'}<span></span>
    </div><div
    data-staffing-rows>${(rows.length ? rows : [{ role: '', required: 1, skills: [], certifications: [] }]).map((r) => staffingNeedRowHtml(r, { esc, simple })).join('')}</div>
    <button type="button" class="btn staffing-add" data-staffing-add>+ Função</button><small
    class="staffing-help">Seleciona na seta ▾ ou escreve uma nova função (fica guardada automaticamente para próximas feiras).</small>
    </div>`;
}
export function staffingNeedRowHtml(row = {}, { esc = safe, simple = false } = {}) {
  const req = normalizeRequirements(row);
  return `<div
    class="staffing-editor-row${simple ? ' simple' : ''}">${comboInputHtml({
      dataAttr: 'data-staff-role',
      category: 'roles',
      value: row.role || '',
      placeholder: 'Ex.: Montador, Carpinteiro, Eletricista...',
      esc,
    })}<input
    data-staff-required type="number" min="1" max="999" step="1"
    value="${Math.max(1, Number(row.required) || 1)}">${
      simple
        ? ''
        : `<input data-staff-skills
    placeholder="Ex.: Quadros elétricos, PEMP" value="${esc(req.skills.join(', '))}"><input data-staff-certs
    placeholder="Ex.: Formação PEMP, SST" value="${esc(req.certifications.join(', '))}">`
    }<button
    type="button" class="icon-btn danger" data-staff-remove title="Remover">×</button></div>`;
}
export function bindStaffingNeedsEditor(root) {
  const host = root?.matches?.('[data-staffing-editor]')
    ? root
    : root?.querySelector?.('[data-staffing-editor]');
  if (!host) return;
  const rows = host.querySelector('[data-staffing-rows]'),
    simple = host.dataset.staffSimple === '1';
  host.querySelector('[data-staffing-add]')?.addEventListener('click', () => {
    rows.insertAdjacentHTML(
      'beforeend',
      staffingNeedRowHtml({ role: '', required: 1, skills: [], certifications: [] }, { simple }),
    );
    bindRemovers();
    bindComboFields(host);
  });
  function bindRemovers() {
    host.querySelectorAll('[data-staff-remove]').forEach(
      (b) =>
        (b.onclick = () => {
          const all = host.querySelectorAll('.staffing-editor-row');
          if (all.length === 1) {
            const r = b.closest('.staffing-editor-row');
            r.querySelector('[data-staff-role]').value = '';
            r.querySelector('[data-staff-required]').value = '1';
            const sk = r.querySelector('[data-staff-skills]'),
              ce = r.querySelector('[data-staff-certs]');
            if (sk) sk.value = '';
            if (ce) ce.value = '';
            return;
          }
          b.closest('.staffing-editor-row')?.remove();
        }),
    );
  }
  bindRemovers();
  bindComboFields(host);
}
export function readStaffingNeeds(root) {
  const host = root?.matches?.('[data-staffing-editor]')
    ? root
    : root?.querySelector?.('[data-staffing-editor]');
  if (!host) return [];
  return normalizeStaffingNeeds(
    [...host.querySelectorAll('.staffing-editor-row')].map((r) => {
      const role = (r.querySelector('[data-staff-role]')?.value || '').trim();
      if (role) rememberDynamicValue('roles', role);
      return {
        role,
        required: r.querySelector('[data-staff-required]')?.value || 0,
        skills: normalizeSkills(r.querySelector('[data-staff-skills]')?.value || ''),
        certifications: normalizeSkills(r.querySelector('[data-staff-certs]')?.value || ''),
      };
    }),
  );
}

export function buildFairStaffingPlan({
  fair = {},
  workers = [],
  team = [],
  fairs = [],
  availability = [],
} = {}) {
  const needs = normalizeStaffingNeeds(fair.staffingNeeds),
    workerMap = new Map(workers.map((w) => [String(w.id), w])),
    fairMap = new Map(fairs.map((f) => [String(f.id), f]));
  if (!fairMap.has(String(fair.id))) fairMap.set(String(fair.id), fair);
  const rows = uniqueTeam(
    team.filter((t) => !t.archived && String(t.fairId) === String(fair.id) && t.workerId),
  )
    .map((t) => {
      const worker = workerMap.get(String(t.workerId));
      return { ...t, worker, effectiveRole: String(t.role || worker?.role || '').trim() };
    })
    .filter((x) => x.worker && !x.worker.archived);
  const b = bounds(fair),
    through = b.end || b.start,
    temporalImpacted = new Map();
  for (const row of rows) {
    const wid = String(row.workerId),
      off = availability.find(
        (a) =>
          !a.archived &&
          String(a.workerId) === wid &&
          (a.start || a.startDate) &&
          overlaps(b.start, b.end, a.start || a.startDate, a.end || a.endDate || a.start || a.startDate),
      );
    if (off) {
      temporalImpacted.set(
        wid,
        `Indisponível${off.reason || off.kind ? ` · ${off.reason || off.kind}` : ''}`,
      );
      continue;
    }
    const otherRow = team.find(
      (t) =>
        !t.archived &&
        String(t.workerId) === wid &&
        String(t.fairId) !== String(fair.id) &&
        (() => {
          const other = fairMap.get(String(t.fairId));
          return (
            other &&
            !other.archived &&
            !other.isClosed &&
            !['Concluída', 'Cancelada'].includes(other.state) &&
            overlaps(b.start, b.end, bounds(other).start, bounds(other).end)
          );
        })(),
    );
    if (otherRow) {
      const other = fairMap.get(String(otherRow.fairId));
      temporalImpacted.set(wid, `Sobreposição · ${other.name || 'outra Feira'}`);
    }
  }
  const assignedIds = new Set(rows.map((x) => String(x.workerId))),
    candidatePool = workers
      .filter((w) => !w.archived && !assignedIds.has(String(w.id)))
      .filter((w) => {
        const wid = String(w.id),
          off = availability.some(
            (a) =>
              !a.archived &&
              String(a.workerId) === wid &&
              (a.start || a.startDate) &&
              overlaps(b.start, b.end, a.start || a.startDate, a.end || a.endDate || a.start || a.startDate),
          );
        if (off) return false;
        return !team.some(
          (t) =>
            !t.archived &&
            String(t.workerId) === wid &&
            String(t.fairId) !== String(fair.id) &&
            (() => {
              const other = fairMap.get(String(t.fairId));
              return (
                other &&
                !other.archived &&
                !other.isClosed &&
                overlaps(b.start, b.end, bounds(other).start, bounds(other).end)
              );
            })(),
        );
      });
  const qualificationImpacted = new Map(),
    allocated = new Set(),
    allocation = new Map();
  const order = needs
    .map((n, i) => ({ n, i, specificity: (n.skills?.length || 0) + (n.certifications?.length || 0) }))
    .sort((a, b) => b.specificity - a.specificity || a.i - b.i);
  for (const { n, i } of order) {
    const eligible = rows
      .filter(
        (r) =>
          !allocated.has(String(r.workerId)) &&
          !temporalImpacted.has(String(r.workerId)) &&
          roleMatches(n.role, r.effectiveRole),
      )
      .map((r) => ({ r, q: workerMeetsRequirements(r.worker, n, through) }));
    const qualified = eligible
      .filter((x) => x.q.ok)
      .map((x) => x.r)
      .slice(0, n.required);
    qualified.forEach((r) => allocated.add(String(r.workerId)));
    allocation.set(i, qualified);
  }
  const needRows = needs.map((n, i) => {
    const assigned = rows.filter((r) => roleMatches(n.role, r.effectiveRole)),
      qualificationChecks = assigned.map((r) => ({
        row: r,
        result: workerMeetsRequirements(r.worker, n, through),
      })),
      qualifiedAssigned = qualificationChecks.filter((x) => x.result.ok).map((x) => x.row),
      available = allocation.get(i) || [];
    for (const x of qualificationChecks) {
      const wid = String(x.row.workerId);
      if (!x.result.ok && !temporalImpacted.has(wid) && !allocated.has(wid)) {
        const label = qualificationIssueLabel(x.result);
        if (label && !qualificationImpacted.has(wid))
          qualificationImpacted.set(wid, `Requisitos técnicos em falta · ${label}`);
      }
    }
    const candidates = candidatePool.filter(
      (w) => roleMatches(n.role, w.role || '') && workerMeetsRequirements(w, n, through).ok,
    );
    return {
      ...n,
      assigned,
      qualifiedAssigned,
      available,
      assignedCount: assigned.length,
      qualifiedAssignedCount: qualifiedAssigned.length,
      availableCount: available.length,
      gap: Math.max(0, n.required - available.length),
      surplus: Math.max(0, available.length - n.required),
      candidates: candidates.slice(0, 8),
      candidateCount: candidates.length,
    };
  });
  const impacted = new Map([...temporalImpacted, ...qualificationImpacted]);
  const unplannedAssignments = rows.filter((r) => !needs.some((n) => roleMatches(n.role, r.effectiveRole)));
  const requiredTotal = needRows.reduce((n, x) => n + x.required, 0),
    availableAgainstNeeds = needRows.reduce((n, x) => n + Math.min(x.required, x.availableCount), 0),
    gapTotal = needRows.reduce((n, x) => n + x.gap, 0),
    candidateCountByNeed = needRows.reduce((n, x) => n + x.candidateCount, 0);
  const hasPlan = needs.length > 0,
    state = !hasPlan
      ? rows.length
        ? 'unplanned'
        : 'critical'
      : gapTotal
        ? 'critical'
        : impacted.size
          ? 'attention'
          : 'ok';
  return {
    fair,
    needs: needRows,
    hasPlan,
    requiredTotal,
    assignedTotal: rows.length,
    availableAssignedTotal: rows.filter((r) => !temporalImpacted.has(String(r.workerId))).length,
    availableAgainstNeeds,
    gapTotal,
    impacted,
    temporalImpacted,
    qualificationImpacted,
    impactedIds: [...impacted.keys()],
    unplannedAssignments,
    candidatePool,
    candidateCountByNeed,
    state,
  };
}

export function staffingCoverageHtml(plan, { esc = safe } = {}) {
  if (!plan?.hasPlan)
    return `<div class="staffing-empty"><b>Necessidades ainda não definidas</b><span>Define quantas pessoas precisas por função para comparar automaticamente necessidade vs. cobertura.</span></div>`;
  return `<div class="staffing-summary"><div><span>Necessário</span><b>${plan.requiredTotal}</b></div><div>
    <span>Cobertura válida</span><b>${plan.availableAgainstNeeds}</b></div><div
    class="${plan.gapTotal ? 'bad' : 'good'}"><span>Em falta</span><b>${plan.gapTotal}</b></div></div><div
    class="staffing-role-list">${plan.needs
      .map(
        (n) =>
          `<div
    class="staffing-role ${n.gap ? 'gap' : 'covered'}">
    <span><b>${esc(n.role)}</b><small>${n.availableCount}/${n.required} com disponibilidade e requisitos ` +
          `válidos${
            n.assignedCount !== n.availableCount
              ? ` ` +
                `· ${__pl(Math.max(0, n.assignedCount - n.availableCount), 'atribuído', 'atribuídos')} não contam`
              : ''
          }</small>${
            n.skills?.length || n.certifications?.length
              ? `<span
    class="staffing-req-tags">${(n.skills || []).map((x) => `<span>${esc(x)}</span>`).join('')}${(
      n.certifications || []
    )
      .map(
        (x) => `<span
    class="cert">✓ ${esc(x)}</span>`,
      )
      .join('')}</span>`
              : ''
          }</span><strong>${n.gap ? `−${n.gap}` : '✓'}</strong>
    </div>`,
      )
      .join('')}</div>${
      plan.qualificationImpacted?.size
        ? `<small
    class="staffing-note bad">${__pl(plan.qualificationImpacted.size, 'pessoa atribuída', 'pessoas atribuídas')} não cumprem competências/certificações exigidas.</small>`
        : ''
    }${
      plan.unplannedAssignments.length
        ? `<small
    class="staffing-note">${__pl(plan.unplannedAssignments.length, 'pessoa atribuída', 'pessoas atribuídas')} com função fora do plano.</small>`
        : ''
    }`;
}
