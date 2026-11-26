import { n, date, activeFair } from './record-helpers.mjs';
import { listRecords, diagnostics, recordSnapshot } from './db.mjs';
import { automationEvents } from './automations.mjs';
import { __pl, uniq } from './intelligence-helpers.mjs';
import { checkIntegrity } from './intelligence-health-integrity.mjs';
import { checkFairsAndProjects } from './intelligence-health-fairs.mjs';
import { checkWorkersAndDocuments, checkTeam } from './intelligence-health-people.mjs';
import { checkLogistics } from './intelligence-health-logistics.mjs';
import { checkMoney } from './intelligence-health-money.mjs';
import { sharedWorkspaceLists, fairWorkspace } from './fair-workspace.mjs';
import { fairMoney } from '../public/modules/money/fair-money.js';
import { rubricOf } from '../public/modules/money/rubrics.js';
import { localDay } from '../public/modules/fair-status/text.js';
import { formatMoney } from '../public/modules/money/currency.js';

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
// Difere de propósito de app/record-helpers.mjs (inclui dismantleStart); não unificar sem teste.
const fairStart = (f) =>
  f.anticipationStart || f.buildStart || f.eventStart || f.eventEnd || f.dismantleStart || '';
const fairEnd = (f) =>
  f.dismantleEnd || f.dismantleStart || f.eventEnd || f.eventStart || f.buildEnd || f.buildStart || '';
const yearOf = (f) => String(f.eventStart || f.buildStart || f.anticipationStart || '').slice(0, 4);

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
  const c = {
    fairs,
    projects,
    workers,
    suppliers,
    docs,
    travels,
    stays,
    trucks,
    tasks,
    requirements,
    budgets,
    costs,
    rfqs,
    invoices,
    team,
    system,
    fm,
    wm,
    sm,
  };
  checkIntegrity(c, issues);
  checkFairsAndProjects(c, issues);
  checkWorkersAndDocuments(c, issues);
  checkLogistics(c, issues);
  checkMoney(c, issues);
  checkTeam(c, issues);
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
    // Dinheiro: registos arquivados não contam, como no ecrã Dinheiro (money-overview.mjs).
    budgets = listRecords('budget', { archived: 'all' }).filter((x) => !x.archived),
    costs = listRecords('cost', { archived: 'all' }).filter((x) => !x.archived),
    travels = listRecords('travel', { archived: 'all' }),
    trucks = listRecords('truck', { archived: 'all' }),
    tasks = listRecords('task', { archived: 'all' }),
    requirements = listRecords('requirement', { archived: 'all' }),
    rfqs = listRecords('rfq', { archived: 'all' }),
    invoices = listRecords('invoice', { archived: 'all' }).filter((x) => !x.archived),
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
  const shared = fs.length ? sharedWorkspaceLists() : null,
    today = localDay();
  const fairStats = fs.map((f) => {
    // Mesmo modelo que a ficha e o ecrã Dinheiro: os totais por feira têm de bater certo.
    const money = fairMoney(fairWorkspace(f.id, { shared }), { today }).totais;
    const ps = projects.filter((x) => String(x.fairId) === String(f.id)),
      budget = money.orcamentado,
      spent = money.gasto,
      adjudicated = money.adjudicado,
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
    const k = rubricOf(c),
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
    const vendor = c.supplierName || c.vendor,
      key = String(c.supplierId || vendor || 'none'),
      name = sm.get(String(c.supplierId))?.name || vendor || 'Sem fornecedor',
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
  // Custos no mês da feira (como o orçamento), para as barras do mesmo mês serem comparáveis.
  for (const c of costs.filter((x) => fids.has(String(x.fairId)))) {
    const fx = fm.get(String(c.fairId)),
      raw = fx?.eventStart || fx?.buildStart || c.date || '',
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
        `${missingDoc === 1 ? '1 alerta documental' : `${missingDoc} alertas documentais`} antes da operação.`,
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
      `${formatMoney(categoryGrowth.total)} comprometidos no período.`,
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
  const todayIso = new Date().toISOString().slice(0, 10);
  const yearInvoices = invoices.filter((x) => !x.archived && fids.has(String(x.fairId)));
  const invoicing = yearInvoices.reduce(
    (acc, inv) => {
      const val = n(inv.amount);
      if (inv.status === 'Cancelada') return acc;
      acc.invoiced += val;
      acc.count++;
      if (inv.status === 'Paga') acc.paid += val;
      else {
        acc.pending += val;
        if (inv.dueDate && String(inv.dueDate) < todayIso) acc.overdue += val;
      }
      return acc;
    },
    { invoiced: 0, paid: 0, pending: 0, overdue: 0, count: 0 },
  );
  const yearTrucks = trucks.filter((x) => !x.archived && fids.has(String(x.fairId)));
  const uniqueWorkersYear = uniq(
    team.filter((x) => !x.archived && fids.has(String(x.fairId))).map((x) => x.workerId),
  ).length;
  const byClient = new Map();
  for (const p of projects.filter((x) => !x.archived && fids.has(String(x.fairId)))) {
    const raw = String(p.client || '').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    const cur = byClient.get(key) || {
      name: raw,
      projects: 0,
      fairs: new Set(),
      countries: new Set(),
      spent: 0,
    };
    cur.projects++;
    cur.fairs.add(String(p.fairId));
    const fx = fm.get(String(p.fairId));
    if (fx?.country) cur.countries.add(String(fx.country));
    const pSpent = costs
      .filter((c) => !c.archived && String(c.projectId) === String(p.id))
      .reduce((z, c) => z + n(c.amount), 0);
    cur.spent += pSpent;
    byClient.set(key, cur);
  }
  const clients = [...byClient.values()]
    .map((c) => ({
      name: c.name,
      projects: c.projects,
      fairs: c.fairs.size,
      countries: c.countries.size,
      spent: c.spent,
    }))
    .sort((a, b) => b.projects - a.projects || b.spent - a.spent);
  const byCountry = new Map();
  for (const f of fairStats) {
    const fx = fm.get(String(f.id));
    const country = String(fx?.country || 'Por indicar').trim();
    const cur = byCountry.get(country) || { country, fairs: 0, projects: 0, committed: 0 };
    cur.fairs++;
    cur.projects += f.projects;
    cur.committed += f.committed;
    byCountry.set(country, cur);
  }
  const countries = [...byCountry.values()].sort((a, b) => b.committed - a.committed || b.fairs - a.fairs);
  return {
    year: selected,
    years,
    previousYear: previous,
    totals: {
      ...totals,
      committed: totals.spent + totals.adjudicated,
      variance: totals.budget - totals.spent - totals.adjudicated,
      // Médias sobre o comprometido (gasto + adjudicado): só o «Gasto» dava 0 € em feiras ainda por faturar.
      avgSpentPerFair: fs.length ? (totals.spent + totals.adjudicated) / fs.length : 0,
      avgSpentPerProject: totals.projects ? (totals.spent + totals.adjudicated) / totals.projects : 0,
    },
    invoicing,
    logistics: {
      trucks: yearTrucks.length,
      travels: totals.travel,
      workers: uniqueWorkersYear,
    },
    clients,
    countries,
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
