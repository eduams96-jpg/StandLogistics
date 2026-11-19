import { listRecords, diagnostics, recordSnapshot } from './db.mjs';
import { automationEvents } from './automations.mjs';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;

const n = (v) => Number(v) || 0;
const s = (v) => String(v ?? '').trim();
const norm = (v) =>
  s(v)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const date = (v) => {
  if (!v) return null;
  const d = new Date(String(v).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
};
const days = (a, b) => {
  const x = date(a),
    y = date(b);
  return x && y ? Math.round((y - x) / 86400000) : null;
};
const med = (a) => {
  const x = a
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  if (!x.length) return 0;
  const m = Math.floor(x.length / 2);
  return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2;
};
const avg = (a) => {
  const x = a.map(Number).filter(Number.isFinite);
  return x.length ? x.reduce((p, c) => p + c, 0) / x.length : 0;
};
const activeFair = (f) =>
  !f.archived && !f.isClosed && !['Concluída', 'Concluído', 'Fechada', 'Cancelada'].includes(f.state);
const fairStart = (f) =>
  f.anticipationStart || f.buildStart || f.eventStart || f.eventEnd || f.dismantleStart || '';
const fairEnd = (f) =>
  f.dismantleEnd || f.dismantleStart || f.eventEnd || f.eventStart || f.buildEnd || f.buildStart || '';
const yearOf = (f) => String(f.eventStart || f.buildStart || f.anticipationStart || '').slice(0, 4);
const uniq = (a) => [...new Set(a.filter(Boolean).map(String))];

function issue(out, severity, code, entityType, entityId, title, detail = '', extra = {}) {
  out.push({
    id: `${code}:${entityType}:${entityId || 'none'}`,
    severity,
    code,
    entityType,
    entityId: String(entityId || ''),
    title,
    detail,
    ...extra,
  });
}
function dupGroups(items, keyFn) {
  const m = new Map();
  for (const x of items) {
    const k = keyFn(x);
    if (!k) continue;
    const a = m.get(k) || [];
    a.push(x);
    m.set(k, a);
  }
  return [...m.entries()].filter(([, a]) => a.length > 1);
}

export function dataHealthReport() {
  const snapshot = recordSnapshot(),
    fairs = snapshot.fair || [],
    projects = snapshot.project || [],
    workers = snapshot.worker || [],
    suppliers = snapshot.supplier || [],
    docs = snapshot.document || [],
    travels = snapshot.travel || [],
    stays = snapshot.accommodation || [],
    trucks = snapshot.truck || [],
    tasks = snapshot.task || [],
    requirements = snapshot.requirement || [],
    budgets = snapshot.budget || [],
    costs = snapshot.cost || [],
    rfqs = snapshot.rfq || [],
    invoices = snapshot.invoice || [],
    team = snapshot.fair_team || [],
    system = diagnostics(snapshot, { quick: true }),
    issues = [];
  const fm = new Map(fairs.map((x) => [String(x.id), x])),
    wm = new Map(workers.map((x) => [String(x.id), x])),
    sm = new Map(suppliers.map((x) => [String(x.id), x]));
  for (const x of system.issues || [])
    issue(
      issues,
      'critical',
      `system-${x.kind || 'integrity'}`,
      'system',
      'system',
      x.message || 'Problema de integridade',
      x.message || '',
    );
  for (const x of system.warnings || [])
    issue(
      issues,
      'low',
      `system-warning-${x.kind || 'warning'}`,
      'system',
      'system',
      x.message || 'Aviso do sistema',
      x.message || '',
    );

  for (const [key, rows] of dupGroups(
    workers.filter((x) => !x.archived),
    (x) => norm(x.name),
  ))
    issue(
      issues,
      'medium',
      'duplicate-worker-name',
      'worker',
      rows[0].id,
      `Possível trabalhador duplicado · ${rows[0].name}`,
      `${rows.length} registos com o mesmo nome normalizado.`,
      { relatedIds: rows.map((x) => x.id) },
    );
  for (const [key, rows] of dupGroups(
    workers.filter((x) => x.email),
    (x) => norm(x.email),
  ))
    issue(
      issues,
      'high',
      'duplicate-worker-email',
      'worker',
      rows[0].id,
      `Email repetido · ${rows[0].email}`,
      `${rows.length} trabalhadores usam o mesmo email.`,
      { relatedIds: rows.map((x) => x.id) },
    );
  for (const [key, rows] of dupGroups(
    suppliers.filter((x) => !x.archived),
    (x) => norm(x.name),
  ))
    issue(
      issues,
      'medium',
      'duplicate-supplier-name',
      'supplier',
      rows[0].id,
      `Possível fornecedor duplicado · ${rows[0].name}`,
      `${rows.length} registos com o mesmo nome normalizado.`,
      { relatedIds: rows.map((x) => x.id) },
    );
  for (const [key, rows] of dupGroups(
    suppliers.filter((x) => x.vat),
    (x) => norm(x.vat),
  ))
    issue(
      issues,
      'high',
      'duplicate-supplier-vat',
      'supplier',
      rows[0].id,
      `NIF repetido · ${rows[0].vat}`,
      `${rows.length} fornecedores usam o mesmo NIF.`,
      { relatedIds: rows.map((x) => x.id) },
    );

  for (const f of fairs.filter((x) => !x.archived)) {
    if (!s(f.name))
      issue(
        issues,
        'critical',
        'fair-no-name',
        'fair',
        f.id,
        'Feira sem nome',
        'Indica um nome para identificar a operação.',
        { fairId: f.id },
      );
    if (!f.eventStart)
      issue(
        issues,
        'high',
        'fair-no-event-start',
        'fair',
        f.id,
        `${f.name || 'Feira'} · início da Feira em falta`,
        'A data do evento é usada no planeamento, alertas e análises.',
        { fairId: f.id },
      );
    if (!s(f.city) || !s(f.country))
      issue(
        issues,
        'medium',
        'fair-location-incomplete',
        'fair',
        f.id,
        `${f.name || 'Feira'} · localização incompleta`,
        `${!f.city ? 'Cidade em falta. ' : ''}${!f.country ? 'País em falta.' : ''}`.trim(),
        { fairId: f.id },
      );
    const pairs = [
      ['Antecipação', f.anticipationStart, f.anticipationEnd],
      ['Montagem', f.buildStart, f.buildEnd],
      ['Feira', f.eventStart, f.eventEnd],
      ['Desmontagem', f.dismantleStart, f.dismantleEnd],
    ];
    for (const [label, a, z] of pairs)
      if (a && z && String(z) < String(a))
        issue(
          issues,
          'high',
          'fair-date-range',
          'fair',
          f.id,
          `${f.name || 'Feira'} · datas ${label.toLowerCase()} inválidas`,
          `${label}: ${a} → ${z}.`,
          { fairId: f.id },
        );
  }
  for (const p of projects.filter((x) => !x.archived)) {
    if (!s(p.projectName || p.name))
      issue(
        issues,
        'high',
        'project-no-name',
        'project',
        p.id,
        'Projeto sem nome',
        'Indica o nome do Stand/Projeto.',
        { fairId: p.fairId || '' },
      );
    if (!p.fairId || !fm.has(String(p.fairId)))
      issue(
        issues,
        'critical',
        'project-no-fair',
        'project',
        p.id,
        `${p.projectName || p.name || 'Projeto'} · Feira inválida`,
        'O projeto não está ligado a uma Feira existente.',
        { fairId: p.fairId || '' },
      );
    if (!s(p.client))
      issue(
        issues,
        'low',
        'project-no-client',
        'project',
        p.id,
        `${p.projectName || p.name || 'Projeto'} · cliente em falta`,
        'Preencher o cliente melhora pesquisa, relatórios e dossiers.',
        { fairId: p.fairId || '' },
      );
  }
  for (const w of workers.filter((x) => !x.archived)) {
    if (!s(w.name))
      issue(
        issues,
        'critical',
        'worker-no-name',
        'worker',
        w.id,
        'Trabalhador sem nome',
        'O nome é obrigatório para operações e documentação.',
        { workerId: w.id },
      );
    if (!s(w.role))
      issue(
        issues,
        'low',
        'worker-no-role',
        'worker',
        w.id,
        `${w.name || 'Trabalhador'} · função em falta`,
        'A função ajuda no planeamento de equipas.',
        { workerId: w.id },
      );
    if (!s(w.phone) && !s(w.email))
      issue(
        issues,
        'medium',
        'worker-no-contact',
        'worker',
        w.id,
        `${w.name || 'Trabalhador'} · sem contacto`,
        'Regista telefone ou email.',
        { workerId: w.id },
      );
    if (!w.ccNumber && !w.passportNumber)
      issue(
        issues,
        'medium',
        'worker-no-id',
        'worker',
        w.id,
        `${w.name || 'Trabalhador'} · identificação em falta`,
        'Sem CC nem Passaporte registado.',
        { workerId: w.id },
      );
  }
  for (const d of docs.filter((x) => !x.archived)) {
    if (!d.workerId || !wm.has(String(d.workerId)))
      issue(
        issues,
        'critical',
        'document-no-worker',
        'document',
        d.id,
        `${d.type || 'Documento'} · trabalhador inválido`,
        'O documento está desligado de um trabalhador válido.',
        { workerId: d.workerId || '' },
      );
    if (!s(d.type))
      issue(
        issues,
        'high',
        'document-no-type',
        'document',
        d.id,
        'Documento sem tipo',
        'Classifica o documento para permitir regras e pesquisa.',
        { workerId: d.workerId || '' },
      );
    const type = norm(d.type);
    if (!d.expiry && /(passaporte|cartao|carta|seguro|certificado|visto|autorizacao)/.test(type))
      issue(
        issues,
        'medium',
        'document-no-expiry',
        'document',
        d.id,
        `${d.type || 'Documento'} · validade em falta`,
        'Este tipo de documento costuma exigir controlo de validade.',
        { workerId: d.workerId || '' },
      );
  }
  for (const a of stays.filter((x) => !x.archived)) {
    const rooms = Array.isArray(a.rooms) ? a.rooms : Array.isArray(a.roomRows) ? a.roomRows : [],
      people = uniq([...(a.workerIds || []), ...rooms.flatMap((r) => r.workerIds || [])]),
      assigned = rooms.flatMap((r) => r.workerIds || []).map(String),
      dups = assigned.filter((x, i) => assigned.indexOf(x) !== i),
      capacity = rooms.reduce(
        (z, r) => z + ({ SINGLE: 1, TWIN: 2, TRIPLE: 3 }[String(r.type || '').toUpperCase()] || 1),
        0,
      );
    if (rooms.length && people.some((x) => !assigned.includes(String(x))))
      issue(
        issues,
        'medium',
        'stay-room-unassigned',
        'accommodation',
        a.id,
        `${a.hotel || 'Alojamento'} · pessoas sem quarto`,
        `${__pl(people.filter((x) => !assigned.includes(String(x))).length, 'pessoa', 'pessoas')} no alojamento ainda sem quarto.`,
        { fairId: a.fairId || '' },
      );
    if (assigned.length > capacity)
      issue(
        issues,
        'high',
        'stay-over-capacity',
        'accommodation',
        a.id,
        `${a.hotel || 'Alojamento'} · lotação excedida`,
        `${assigned.length} pessoas para ${capacity} lugares.`,
        { fairId: a.fairId || '' },
      );
    if (dups.length)
      issue(
        issues,
        'high',
        'stay-room-duplicate',
        'accommodation',
        a.id,
        `${a.hotel || 'Alojamento'} · pessoa repetida em quartos`,
        'Revê o mapa de quartos.',
        { fairId: a.fairId || '' },
      );
  }
  for (const t of travels.filter((x) => !x.archived)) {
    if (!t.fairId || !fm.has(String(t.fairId)))
      issue(
        issues,
        'critical',
        'travel-no-fair',
        'travel',
        t.id,
        'Viagem sem Feira válida',
        t.type || 'Viagem',
        { fairId: t.fairId || '' },
      );
    const ids = (t.workerIds || [t.workerId]).filter(Boolean);
    if (!ids.length)
      issue(
        issues,
        'medium',
        'travel-no-passengers',
        'travel',
        t.id,
        `${t.type || 'Viagem'} · sem passageiros`,
        'Adiciona pelo menos um trabalhador.',
        { fairId: t.fairId || '' },
      );
    if (!t.date)
      issue(
        issues,
        'medium',
        'travel-no-date',
        'travel',
        t.id,
        `${t.type || 'Viagem'} · data em falta`,
        'Sem data, o movimento não aparece corretamente no planeamento.',
        { fairId: t.fairId || '' },
      );
  }
  for (const x of [
    ...tasks.map((v) => ({ ...v, _type: 'task' })),
    ...requirements.map((v) => ({ ...v, _type: 'requirement' })),
  ].filter((x) => !x.archived)) {
    if (!s(x.title))
      issue(
        issues,
        'medium',
        `${x._type}-no-title`,
        x._type,
        x.id,
        `${x._type === 'task' ? 'Tarefa' : 'Requisito'} sem título`,
        'Indica uma descrição curta.',
        { fairId: x.fairId || '' },
      );
    if (!x.fairId || !fm.has(String(x.fairId)))
      issue(
        issues,
        'high',
        `${x._type}-no-fair`,
        x._type,
        x.id,
        `${x.title || x._type} · Feira inválida`,
        'O ponto operacional não está ligado a uma Feira existente.',
        { fairId: x.fairId || '' },
      );
  }
  for (const b of budgets.filter((x) => !x.archived)) {
    if (!b.fairId || !fm.has(String(b.fairId)))
      issue(
        issues,
        'high',
        'budget-no-fair',
        'budget',
        b.id,
        'Orçamento sem Feira válida',
        b.category || '',
        { fairId: b.fairId || '' },
      );
    if (!s(b.category))
      issue(
        issues,
        'medium',
        'budget-no-category',
        'budget',
        b.id,
        'Linha de orçamento sem categoria',
        'A categoria é necessária para análise.',
        { fairId: b.fairId || '' },
      );
    if (n(b.amount) <= 0)
      issue(
        issues,
        'low',
        'budget-zero',
        'budget',
        b.id,
        `${b.category || 'Orçamento'} · valor zero`,
        'Confirma se a linha deve existir.',
        { fairId: b.fairId || '' },
      );
  }
  for (const c of costs.filter((x) => !x.archived)) {
    if (!c.fairId || !fm.has(String(c.fairId)))
      issue(
        issues,
        'high',
        'cost-no-fair',
        'cost',
        c.id,
        'Custo sem Feira válida',
        c.description || c.category || '',
        { fairId: c.fairId || '' },
      );
    if (!s(c.category))
      issue(issues, 'medium', 'cost-no-category', 'cost', c.id, 'Custo sem categoria', c.description || '', {
        fairId: c.fairId || '',
      });
    if (n(c.amount) <= 0)
      issue(
        issues,
        'medium',
        'cost-zero',
        'cost',
        c.id,
        `${c.description || c.category || 'Custo'} · valor inválido`,
        String(c.amount ?? ''),
        { fairId: c.fairId || '' },
      );
    if (c.supplierId && !sm.has(String(c.supplierId)))
      issue(
        issues,
        'medium',
        'cost-bad-supplier',
        'cost',
        c.id,
        'Custo ligado a fornecedor inexistente',
        c.description || '',
        { fairId: c.fairId || '' },
      );
  }
  for (const r of rfqs.filter((x) => !x.archived)) {
    if (!r.fairId || !fm.has(String(r.fairId)))
      issue(
        issues,
        'high',
        'rfq-no-fair',
        'rfq',
        r.id,
        `${r.service || 'RFQ'} · Feira inválida`,
        'Pedido sem Feira existente.',
        { fairId: r.fairId || '' },
      );
    if (!s(r.service))
      issue(
        issues,
        'medium',
        'rfq-no-service',
        'rfq',
        r.id,
        'RFQ sem serviço',
        'Indica o objeto do pedido.',
        { fairId: r.fairId || '' },
      );
  }
  for (const inv of invoices.filter((x) => !x.archived)) {
    if (inv.fairId && !fm.has(String(inv.fairId)))
      issue(
        issues,
        'high',
        'invoice-bad-fair',
        'invoice',
        inv.id,
        `${inv.number || 'Fatura'} · Feira inválida`,
        'A relação com a Feira não é válida.',
        { fairId: inv.fairId || '' },
      );
    if (!s(inv.number))
      issue(
        issues,
        'medium',
        'invoice-no-number',
        'invoice',
        inv.id,
        'Fatura sem número',
        'Regista o número/referência.',
        { fairId: inv.fairId || '' },
      );
    if (n(inv.amount) <= 0)
      issue(
        issues,
        'medium',
        'invoice-zero',
        'invoice',
        inv.id,
        `${inv.number || 'Fatura'} · valor inválido`,
        String(inv.amount ?? ''),
        { fairId: inv.fairId || '' },
      );
  }
  for (const a of team.filter((x) => !x.archived)) {
    if (!a.fairId || !fm.has(String(a.fairId)))
      issue(
        issues,
        'critical',
        'team-no-fair',
        'fair_team',
        a.id,
        'Atribuição de equipa sem Feira válida',
        'Relação quebrada.',
        { fairId: a.fairId || '', workerId: a.workerId || '' },
      );
    if (!a.workerId || !wm.has(String(a.workerId)))
      issue(
        issues,
        'critical',
        'team-no-worker',
        'fair_team',
        a.id,
        'Atribuição de equipa sem trabalhador válido',
        'Relação quebrada.',
        { fairId: a.fairId || '', workerId: a.workerId || '' },
      );
  }

  const rank = { critical: 0, high: 1, medium: 2, low: 3 };
  issues.sort((a, b) => rank[a.severity] - rank[b.severity] || a.title.localeCompare(b.title));
  const weights = { critical: 12, high: 6, medium: 3, low: 1 },
    penalty = issues.reduce((z, x) => z + (weights[x.severity] || 1), 0),
    score = Math.max(0, Math.round(100 - Math.min(100, penalty)));
  const byType = {};
  for (const x of issues) byType[x.entityType] = (byType[x.entityType] || 0) + 1;
  const bySeverity = Object.fromEntries(
    ['critical', 'high', 'medium', 'low'].map((k) => [k, issues.filter((x) => x.severity === k).length]),
  );
  return {
    ok: bySeverity.critical === 0 && bySeverity.high === 0,
    score,
    total: issues.length,
    bySeverity,
    byType,
    issues,
    checkedAt: new Date().toISOString(),
    counts: {
      fairs: fairs.length,
      projects: projects.length,
      workers: workers.length,
      suppliers: suppliers.length,
      documents: docs.length,
      travels: travels.length,
      costs: costs.length,
      invoices: invoices.length,
    },
  };
}

export function analyticsReport({ year = '' } = {}) {
  const fairs = listRecords('fair', { archived: 'all' }),
    projects = listRecords('project', { archived: 'all' }),
    workers = listRecords('worker', { archived: 'all' }),
    team = listRecords('fair_team', { archived: 'all' }),
    suppliers = listRecords('supplier', { archived: 'all' }),
    budgets = listRecords('budget', { archived: 'all' }),
    costs = listRecords('cost', { archived: 'all' }),
    travels = listRecords('travel', { archived: 'all' }),
    tasks = listRecords('task', { archived: 'all' }),
    requirements = listRecords('requirement', { archived: 'all' }),
    rfqs = listRecords('rfq', { archived: 'all' }),
    invoices = listRecords('invoice', { archived: 'all' }),
    events = automationEvents({ status: 'all' });
  const years = uniq(fairs.map(yearOf).filter((x) => /^\d{4}$/.test(x)))
      .sort()
      .reverse(),
    selected = String(year || years[0] || new Date().getFullYear()),
    previous = String(Number(selected) - 1),
    fm = new Map(fairs.map((x) => [String(x.id), x])),
    sm = new Map(suppliers.map((x) => [String(x.id), x]));
  const fs = fairs.filter((f) => yearOf(f) === selected),
    prevFs = fairs.filter((f) => yearOf(f) === previous),
    fids = new Set(fs.map((x) => String(x.id))),
    prevIds = new Set(prevFs.map((x) => String(x.id)));
  const fairStats = fs.map((f) => {
    const ps = projects.filter((x) => String(x.fairId) === String(f.id)),
      bs = budgets.filter((x) => String(x.fairId) === String(f.id)),
      cs = costs.filter((x) => String(x.fairId) === String(f.id)),
      budget = bs.reduce((z, x) => z + n(x.amount), 0),
      spent = cs.filter((x) => x.costStage !== 'Adjudicado').reduce((z, x) => z + n(x.amount), 0),
      adjudicated = cs.filter((x) => x.costStage === 'Adjudicado').reduce((z, x) => z + n(x.amount), 0),
      members = uniq(team.filter((x) => String(x.fairId) === String(f.id)).map((x) => x.workerId)),
      tr = travels.filter((x) => String(x.fairId) === String(f.id));
    return {
      id: f.id,
      name: f.name || 'Feira',
      city: f.city || '',
      date: f.eventStart || f.buildStart || '',
      state: f.state || '',
      active: activeFair(f),
      projects: ps.length,
      team: members.length,
      travel: tr.length,
      budget,
      spent,
      adjudicated,
      committed: spent + adjudicated,
      variance: budget - spent - adjudicated,
      costPerProject: ps.length ? spent / ps.length : spent,
    };
  });
  const totals = fairStats.reduce(
    (a, x) => ({
      budget: a.budget + x.budget,
      spent: a.spent + x.spent,
      adjudicated: a.adjudicated + x.adjudicated,
      projects: a.projects + x.projects,
      team: a.team + x.team,
      travel: a.travel + x.travel,
    }),
    { budget: 0, spent: 0, adjudicated: 0, projects: 0, team: 0, travel: 0 },
  );
  const prevCosts = costs.filter((x) => prevIds.has(String(x.fairId))),
    prevBudget = budgets.filter((x) => prevIds.has(String(x.fairId))).reduce((z, x) => z + n(x.amount), 0),
    prevSpent = prevCosts.filter((x) => x.costStage !== 'Adjudicado').reduce((z, x) => z + n(x.amount), 0);
  const yearChange = {
    fairs: prevFs.length ? ((fs.length - prevFs.length) / prevFs.length) * 100 : null,
    spent: prevSpent ? ((totals.spent - prevSpent) / prevSpent) * 100 : null,
    budget: prevBudget ? ((totals.budget - prevBudget) / prevBudget) * 100 : null,
  };
  const byCategory = new Map();
  for (const c of costs.filter((x) => fids.has(String(x.fairId)))) {
    const k = c.category || 'Sem categoria',
      x = byCategory.get(k) || { name: k, spent: 0, adjudicated: 0, count: 0 };
    x[c.costStage === 'Adjudicado' ? 'adjudicated' : 'spent'] += n(c.amount);
    x.count++;
    byCategory.set(k, x);
  }
  const categories = [...byCategory.values()]
    .map((x) => ({ ...x, total: x.spent + x.adjudicated }))
    .sort((a, b) => b.total - a.total);
  const bySupplier = new Map();
  for (const c of costs.filter((x) => fids.has(String(x.fairId)))) {
    const key = String(c.supplierId || c.vendor || 'none'),
      name = sm.get(String(c.supplierId))?.name || c.vendor || 'Sem fornecedor',
      x = bySupplier.get(key) || { id: c.supplierId || '', name, total: 0, count: 0, fairs: new Set() };
    x.total += n(c.amount);
    x.count++;
    if (c.fairId) x.fairs.add(String(c.fairId));
    bySupplier.set(key, x);
  }
  const supplierStats = [...bySupplier.values()]
    .map((x) => ({
      id: x.id,
      name: x.name,
      total: x.total,
      count: x.count,
      fairs: x.fairs.size,
      average: x.count ? x.total / x.count : 0,
    }))
    .sort((a, b) => b.total - a.total);
  const monthly = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    spent: 0,
    adjudicated: 0,
    budget: 0,
    fairs: 0,
  }));
  for (const f of fs) {
    const m = Number(String(f.eventStart || f.buildStart || '').slice(5, 7));
    if (m >= 1 && m <= 12) monthly[m - 1].fairs++;
  }
  for (const b of budgets.filter((x) => fids.has(String(x.fairId)))) {
    const f = fm.get(String(b.fairId)),
      m = Number(String(f?.eventStart || f?.buildStart || '').slice(5, 7));
    if (m >= 1 && m <= 12) monthly[m - 1].budget += n(b.amount);
  }
  for (const c of costs.filter((x) => fids.has(String(x.fairId)))) {
    const raw = c.date || fm.get(String(c.fairId))?.eventStart || '',
      m = Number(String(raw).slice(5, 7));
    if (m >= 1 && m <= 12)
      monthly[m - 1][c.costStage === 'Adjudicado' ? 'adjudicated' : 'spent'] += n(c.amount);
  }
  const closedHistorical = fairs
      .filter((f) => !activeFair(f))
      .map((f) => {
        const ps = projects.filter((x) => String(x.fairId) === String(f.id)).length,
          spent = costs
            .filter((x) => String(x.fairId) === String(f.id) && x.costStage !== 'Adjudicado')
            .reduce((z, x) => z + n(x.amount), 0);
        return { projects: ps, spent, costPerProject: ps ? spent / ps : 0 };
      })
      .filter((x) => x.spent > 0),
    medianPerProject = med(closedHistorical.filter((x) => x.projects > 0).map((x) => x.costPerProject)),
    medianFair = med(closedHistorical.map((x) => x.spent));
  const forecasts = fairs
    .filter(activeFair)
    .map((f) => {
      const ps = projects.filter((x) => String(x.fairId) === String(f.id)).length,
        committed = costs
          .filter((x) => String(x.fairId) === String(f.id))
          .reduce((z, x) => z + n(x.amount), 0),
        budget = budgets
          .filter((x) => String(x.fairId) === String(f.id))
          .reduce((z, x) => z + n(x.amount), 0),
        base = ps && medianPerProject ? ps * medianPerProject : medianFair,
        estimate = Math.max(committed, base || 0),
        sample = closedHistorical.length,
        confidence = sample >= 8 ? 'alta' : sample >= 4 ? 'média' : 'baixa';
      return {
        fairId: f.id,
        name: f.name || 'Feira',
        date: f.eventStart || f.buildStart || '',
        projects: ps,
        committed,
        budget,
        estimate,
        deltaBudget: budget ? budget - estimate : null,
        confidence,
        sample,
        basis: ps && medianPerProject ? 'mediana histórica por projeto' : 'mediana histórica por Feira',
      };
    })
    .filter((x) => x.estimate > 0)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const openEvents = events.filter(
      (x) => x.status !== 'resolved' && !(x.snoozedUntil && new Date(x.snoozedUntil) > new Date()),
    ),
    insights = [];
  const add = (severity, title, detail, fairId = '') => insights.push({ severity, title, detail, fairId });
  for (const f of fairs.filter(activeFair)) {
    const start = fairStart(f),
      d = start ? days(new Date().toISOString().slice(0, 10), start) : null;
    if (d === null || d < 0 || d > 45) continue;
    const fe = openEvents.filter((x) => String(x.fairId || '') === String(f.id));
    const missingStay = fe.filter((x) => x.type === 'accommodation').length,
      missingTravel = fe.filter((x) => x.type === 'travel').length,
      missingDoc = fe.filter((x) => x.type === 'document').length,
      unavailable = fe.filter((x) => x.type === 'availability').length,
      rfqAlerts = fe.filter((x) => x.type === 'rfq').length,
      points = fe.filter((x) => ['task', 'requirement'].includes(x.type)).length;
    if (missingStay)
      add(
        d <= 14 ? 'high' : 'medium',
        `${f.name} · alojamento / quartos incompletos`,
        `${__pl(missingStay, 'situação', 'situações')} de alojamento ainda por fechar · operação em ${__pl(d, 'dia', 'dias')}.`,
        f.id,
      );
    if (missingTravel)
      add(
        d <= 14 ? 'high' : 'medium',
        `${f.name} · viagens pendentes`,
        `${__pl(missingTravel, 'situação', 'situações')} de viagem ainda por tratar · operação em ${__pl(d, 'dia', 'dias')}.`,
        f.id,
      );
    if (missingDoc)
      add(
        d <= 14 ? 'high' : 'medium',
        `${f.name} · documentação a tratar`,
        `${__pl(missingDoc, 'alerta', 'alertas')} documental(is) antes da operação.`,
        f.id,
      );
    if (unavailable)
      add(
        'high',
        `${f.name} · conflito de disponibilidade`,
        `${__pl(unavailable, 'pessoa atribuída tem', 'pessoas atribuídas têm')} indisponibilidade sobreposta à operação.`,
        f.id,
      );
    if (rfqAlerts)
      add(
        d <= 14 ? 'medium' : 'low',
        `${f.name} · compras / propostas por fechar`,
        `${__pl(rfqAlerts, 'alerta', 'alertas')} de RFQ ou proposta antes da operação.`,
        f.id,
      );
    if (points)
      add(
        d <= 7 ? 'high' : 'medium',
        `${f.name} · pontos operacionais abertos`,
        `${__pl(points, 'tarefa/requisito', 'tarefas/requisitos')} com atenção requerida.`,
        f.id,
      );
  }
  for (const x of forecasts.filter((x) => x.budget && x.estimate > x.budget * 1.05))
    add(
      'medium',
      `${x.name} · estimativa acima do orçamento`,
      `Estimativa indicativa ${Math.round((x.estimate / x.budget - 1) * 100)}% acima do orçamento, com confiança ${x.confidence}.`,
      x.fairId,
    );
  const categoryGrowth = categories[0];
  if (categoryGrowth && categoryGrowth.total > 0)
    add(
      'low',
      `Maior categoria de custo · ${categoryGrowth.name}`,
      `${categoryGrowth.total.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })} comprometidos no período.`,
    );
  const workerLoad = new Map();
  for (const a of team.filter((x) => fids.has(String(x.fairId))))
    workerLoad.set(String(a.workerId), (workerLoad.get(String(a.workerId)) || 0) + 1);
  const topWorker = [...workerLoad.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topWorker) {
    const w = workers.find((x) => String(x.id) === topWorker[0]);
    if (w && topWorker[1] >= 3)
      add('low', `Carga de equipa · ${w.name}`, `${topWorker[1]} Feiras atribuídas em ${selected}.`);
  }
  return {
    year: selected,
    years,
    previousYear: previous,
    totals: {
      ...totals,
      committed: totals.spent + totals.adjudicated,
      variance: totals.budget - totals.spent - totals.adjudicated,
      avgSpentPerFair: fs.length ? totals.spent / fs.length : 0,
      avgSpentPerProject: totals.projects ? totals.spent / totals.projects : 0,
    },
    previous: { fairs: prevFs.length, budget: prevBudget, spent: prevSpent },
    yearChange,
    fairs: fairStats.sort((a, b) => String(a.date).localeCompare(String(b.date))),
    categories,
    suppliers: supplierStats,
    monthly,
    forecasts,
    insights: insights.sort(
      (a, b) =>
        (({ high: 0, medium: 1, low: 2 })[a.severity] ?? 9) -
        ({ high: 0, medium: 1, low: 2 }[b.severity] ?? 9),
    ),
    historical: { sample: closedHistorical.length, medianPerProject, medianFair },
    generatedAt: new Date().toISOString(),
  };
}
