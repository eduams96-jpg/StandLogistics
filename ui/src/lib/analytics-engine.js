import { buildFreightQuotesModel } from '@models/transport/quotes.js';
import { QI_CAPA_ITEMS } from '@models/capa-tasks.js';

const num = (v) => Number(v) || 0;

export function fairYearOf(f) {
  const s = String(f?.eventStart || f?.buildStart || '').slice(0, 4);
  return /^\d{4}$/.test(s) ? s : '';
}

function daysBetween(a, b) {
  const s1 = String(a || '').slice(0, 10);
  const s2 = String(b || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s1) || !/^\d{4}-\d{2}-\d{2}$/.test(s2)) return null;
  return Math.round((new Date(`${s2}T00:00:00Z`) - new Date(`${s1}T00:00:00Z`)) / 86400000);
}

export function computeAnalytics({
  year = 'all',
  fairs = [],
  projects = [],
  budgets = [],
  costs = [],
  team = [],
  attendance = [],
  transportDocs = [],
  travels = [],
  trucks = [],
  occurrences = [],
  requirements = [],
  serverAnalytics = null,
  dataHealth = null,
}) {
  const activeFairs = fairs.filter((f) => !f.archived && (year === 'all' || fairYearOf(f) === year));
  const fairIds = new Set(activeFairs.map((f) => f.id));
  const fairMap = new Map(activeFairs.map((f) => [f.id, f]));

  const fProjects = projects.filter((p) => !p.archived && fairIds.has(p.fairId));
  const fBudgets = budgets.filter((b) => !b.archived && fairIds.has(b.fairId));
  const fCosts = costs.filter((c) => !c.archived && fairIds.has(c.fairId));
  const fTeam = team.filter((t) => !t.archived && fairIds.has(t.fairId));
  const fAttendance = attendance.filter((a) => !a.archived && fairIds.has(a.fairId));
  const fDocs = transportDocs.filter((d) => !d.archived && fairIds.has(d.fairId));
  const fTravels = travels.filter((t) => !t.archived && fairIds.has(t.fairId));
  const fTrucks = trucks.filter((t) => !t.archived && fairIds.has(t.fairId));
  const fOccurrences = occurrences.filter((o) => !o.archived && fairIds.has(o.fairId));
  const fReqs = requirements.filter((r) => !r.archived && fairIds.has(r.fairId));

  // Per-fair profitability & €/m²
  const fairRows = activeFairs.map((f) => {
    const ps = fProjects.filter((p) => p.fairId === f.id);
    const bs = fBudgets.filter((b) => b.fairId === f.id);
    const cs = fCosts.filter((c) => c.fairId === f.id);
    const areaM2 = ps.reduce((s, p) => s + num(p.areaM2), 0);
    const saleValue = ps.reduce((s, p) => s + num(p.saleValue), 0);
    const budgeted = bs.reduce((s, b) => s + num(b.amount ?? b.planned ?? b.plannedAmount), 0);
    const spent = cs.reduce((s, c) => s + num(c.amount), 0);
    const freightSpent = cs
      .filter((c) => String(c.category || '').toLowerCase().includes('cami') || String(c.category || '').toLowerCase().includes('transp'))
      .reduce((s, c) => s + num(c.amount), 0);
    const costPerM2 = areaM2 > 0 ? spent / areaM2 : null;
    const variancePct = budgeted > 0 ? ((spent - budgeted) / budgeted) * 100 : null;
    const grossMarginPct = saleValue > 0 ? ((saleValue - spent) / saleValue) * 100 : null;
    const freightRatioPct = spent > 0 ? (freightSpent / spent) * 100 : 0;
    return {
      fair: f,
      areaM2,
      saleValue,
      budgeted,
      spent,
      saldo: budgeted - spent,
      costPerM2,
      variancePct,
      grossMarginPct,
      freightSpent,
      freightRatioPct,
      projectsCount: ps.length,
    };
  });

  const totalBudget = fairRows.reduce((s, r) => s + r.budgeted, 0);
  const totalSpent = fairRows.reduce((s, r) => s + r.spent, 0);
  const totalArea = fairRows.reduce((s, r) => s + r.areaM2, 0);
  const totalSale = fairRows.reduce((s, r) => s + r.saleValue, 0);
  const totalFreight = fairRows.reduce((s, r) => s + r.freightSpent, 0);

  const avgCostPerM2 = totalArea > 0 ? totalSpent / totalArea : null;
  const avgVariancePct = totalBudget > 0 ? ((totalSpent - totalBudget) / totalBudget) * 100 : null;
  const grossMarginPct = totalSale > 0 ? ((totalSale - totalSpent) / totalSale) * 100 : null;
  const freightRatioPct = totalSpent > 0 ? (totalFreight / totalSpent) * 100 : 0;

  // Freight Quote Savings
  let quoteSavings = 0;
  let awardedQuotesCount = 0;
  for (const f of activeFairs) {
    const docs = fDocs.filter((d) => d.fairId === f.id);
    const model = buildFreightQuotesModel({ transportDocs: docs, fair: f });
    const awarded = model.quotes.find((q) => q.status === 'Adjudicada' && q.priceTotal > 0);
    const valid = model.quotes.filter((q) => q.priceTotal > 0);
    if (awarded && valid.length >= 2) {
      const avgQ = valid.reduce((s, q) => s + q.priceTotal, 0) / valid.length;
      quoteSavings += Math.max(0, avgQ - awarded.priceTotal);
      awardedQuotesCount++;
    }
  }

  // Booking lead time (D-X days before buildStart)
  const leadDays = [];
  for (const item of [...fTrucks, ...fTravels]) {
    const f = fairMap.get(item.fairId);
    const d = daysBetween(item.createdAt, f?.buildStart || f?.eventStart);
    if (d !== null && d >= 0 && d <= 365) leadDays.push(d);
  }
  const avgLeadDays = leadDays.length ? Math.round(leadDays.reduce((s, x) => s + x, 0) / leadDays.length) : null;

  // Monthly Spend vs Budget + Monthly Team Load
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    label: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][i],
    budget: 0,
    spent: 0,
    fairs: 0,
    people: 0,
  }));
  for (const r of fairRows) {
    const m = Number(String(r.fair.eventStart || r.fair.buildStart || '').slice(5, 7));
    if (m >= 1 && m <= 12) {
      months[m - 1].fairs += 1;
      months[m - 1].budget += r.budgeted;
      months[m - 1].spent += r.spent;
      months[m - 1].people += fTeam.filter((t) => t.fairId === r.fair.id).length;
    }
  }

  // Category variance breakdown
  const catMap = new Map();
  for (const b of fBudgets) {
    const k = b.category || 'Outras despesas';
    const row = catMap.get(k) || { category: k, budgeted: 0, spent: 0 };
    row.budgeted += num(b.amount ?? b.planned ?? b.plannedAmount);
    catMap.set(k, row);
  }
  for (const c of fCosts) {
    const k = c.category || 'Outras despesas';
    const row = catMap.get(k) || { category: k, budgeted: 0, spent: 0 };
    row.spent += num(c.amount);
    catMap.set(k, row);
  }
  const categories = [...catMap.values()]
    .map((r) => ({ ...r, variance: r.spent - r.budgeted }))
    .sort((a, b) => b.spent - a.spent);

  // Suppliers ranking
  const supMap = new Map();
  for (const c of fCosts) {
    const name = c.supplierName || c.vendor || 'Sem fornecedor';
    const row = supMap.get(name) || { name, total: 0, count: 0, fairs: new Set() };
    row.total += num(c.amount);
    row.count += 1;
    row.fairs.add(c.fairId);
    supMap.set(name, row);
  }
  const suppliers = [...supMap.values()]
    .map((s) => ({
      name: s.name,
      total: s.total,
      count: s.count,
      fairs: s.fairs.size,
      sharePct: totalSpent > 0 ? (s.total / totalSpent) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // Country freight averages
  const countryMap = new Map();
  for (const r of fairRows) {
    const country = r.fair.country || 'Outro';
    if (r.freightSpent <= 0) continue;
    const row = countryMap.get(country) || { country, total: 0, count: 0 };
    row.total += r.freightSpent;
    row.count += 1;
    countryMap.set(country, row);
  }
  const byCountry = [...countryMap.values()]
    .map((c) => ({ country: c.country, avgFreight: c.total / c.count, fairs: c.count }))
    .sort((a, b) => b.avgFreight - a.avgFreight);

  // Team hours, overtime & productivity
  const normalHours = fAttendance.reduce((s, a) => s + num(a.normalHours ?? a.hours), 0);
  const extraHours = fAttendance.reduce((s, a) => s + num(a.extraHours), 0);
  const totalHours = normalHours + extraHours;
  const overtimeRatePct = totalHours > 0 ? (extraHours / totalHours) * 100 : 0;
  const subHours = fAttendance
    .filter((a) => a.type === 'Subcontratado')
    .reduce((s, a) => s + num(a.normalHours ?? a.hours) + num(a.extraHours), 0);
  const subRatioPct = totalHours > 0 ? (subHours / totalHours) * 100 : 0;
  const personDays = totalHours > 0 ? totalHours / 8 : fTeam.length * 3;
  const m2PerPersonDay = totalArea > 0 && personDays > 0 ? totalArea / personDays : null;

  // Top pending Capa bottlenecks
  const capaPendingCounts = new Map();
  for (const f of activeFairs) {
    const reqById = new Map(fReqs.filter((r) => r.fairId === f.id && r.qiCapaId).map((r) => [r.qiCapaId, r]));
    for (const item of QI_CAPA_ITEMS) {
      const rec = reqById.get(item.id);
      const st = rec?.state || (rec?.completed ? 'Concluída' : 'Pendente');
      if (st !== 'Concluída' && st !== 'Não aplicável') {
        capaPendingCounts.set(item.label, (capaPendingCounts.get(item.label) || 0) + 1);
      }
    }
  }
  const topBottlenecks = [...capaPendingCounts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    summary: {
      fairsCount: activeFairs.length,
      totalBudget,
      totalSpent,
      totalArea,
      totalSale,
      avgCostPerM2,
      avgVariancePct,
      grossMarginPct,
      freightRatioPct,
      quoteSavings,
      awardedQuotesCount,
      avgLeadDays,
      healthScore: dataHealth?.score ?? null,
      yoySpentPct: serverAnalytics?.yearChange?.spent ?? null,
    },
    months,
    fairRows: fairRows.sort((a, b) => (b.variancePct ?? -999) - (a.variancePct ?? -999)),
    categories,
    suppliers,
    byCountry,
    teamStats: {
      normalHours,
      extraHours,
      totalHours,
      overtimeRatePct,
      subRatioPct,
      m2PerPersonDay,
      occurrencesCount: fOccurrences.length,
      criticalOccurrences: fOccurrences.filter((o) => o.severity === 'Crítica' || o.severity === 'Alta').length,
    },
    topBottlenecks,
  };
}
