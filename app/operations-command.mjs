import { n, activeFair } from './record-helpers.mjs';
import { listRecords } from './db.mjs';
import { automationEvents } from './automations.mjs';
import {
  uniq,
  daysTo,
  fairStart,
  fairEnd,
  money,
  severityRank,
  targetFor,
  groupByFair,
} from './operations-helpers.mjs';

export function operationalSnapshot() {
  const [
    fairs,
    projects,
    workers,
    team,
    travels,
    stays,
    trucks,
    tasks,
    requirements,
    budgets,
    costs,
    documents,
    availability,
    alertState,
  ] = [
    'fair',
    'project',
    'worker',
    'fair_team',
    'travel',
    'accommodation',
    'truck',
    'task',
    'requirement',
    'budget',
    'cost',
    'document',
    'availability',
    'alert_state',
  ].map((type) => listRecords(type));
  return {
    generatedAt: new Date().toISOString(),
    fairs,
    projects,
    workers,
    team,
    travels,
    stays,
    trucks,
    tasks,
    requirements,
    budgets,
    costs,
    documents,
    availability: availability.map((a) => ({
      ...a,
      start: a.start || a.startDate || a.dateStart || '',
      end: a.end || a.endDate || a.dateEnd || a.start || a.startDate || a.dateStart || '',
    })),
    alertState,
  };
}

export function operationalCommandCenter({ limit = 60, source = null } = {}) {
  const src = source || {
    fairs: listRecords('fair', { archived: 'all' }),
    projects: listRecords('project', { archived: 'all' }),
    team: listRecords('fair_team', { archived: 'all' }),
    budgets: listRecords('budget', { archived: 'all' }),
    costs: listRecords('cost', { archived: 'all' }),
    rfqs: listRecords('rfq', { archived: 'all' }),
    invoices: listRecords('invoice', { archived: 'all' }),
    events: automationEvents({ status: 'all' }),
  };
  const { fairs = [], projects = [], team = [], budgets = [], costs = [], rfqs = [], invoices = [] } = src,
    events = (src.events || []).filter(
      (x) =>
        x.status !== 'resolved' &&
        !(x.status === 'snoozed' && x.snoozedUntil && new Date(x.snoozedUntil) > new Date()),
    );
  const active = fairs
      .filter(activeFair)
      .sort((a, b) => String(fairStart(a) || '9999').localeCompare(String(fairStart(b) || '9999'))),
    fm = new Map(fairs.map((x) => [String(x.id), x]));
  const idx = {
    projects: groupByFair(projects),
    team: groupByFair(team),
    budgets: groupByFair(budgets),
    costs: groupByFair(costs),
    rfqs: groupByFair(rfqs),
    invoices: groupByFair(invoices),
    events: groupByFair(events),
  };
  const preparationDocuments = source ? src.documents || [] : listRecords('document', { archived: 'all' }),
    preparationRules = source ? src.documentRules || [] : listRecords('fair_doc_rule', { archived: 'all' });
  const preparationWorkers = source ? src.workers || [] : listRecords('worker', { archived: 'all' }),
    preparationAvailability = source
      ? src.availability || []
      : listRecords('availability', { archived: 'all' });
  const fairRows = active.map((f) => {
    const fid = String(f.id),
      fe = idx.events.get(fid) || [],
      start = fairStart(f),
      days = daysTo(start),
      fairTeam = (idx.team.get(fid) || []).filter((x) => !x.archived),
      assigned = uniq(fairTeam.map((x) => x.workerId)),
      fairBudgets = (idx.budgets.get(fid) || []).filter((x) => !x.archived),
      fairCosts = (idx.costs.get(fid) || []).filter((x) => !x.archived),
      fairRfqs = (idx.rfqs.get(fid) || []).filter((x) => !x.archived),
      fairInv = (idx.invoices.get(fid) || []).filter((x) => !x.archived);
    let critical = 0,
      medium = 0;
    for (const e of fe) {
      if (['critical', 'high'].includes(e.severity)) critical++;
      else if (e.severity === 'medium') medium++;
    }
    let budget = 0,
      awarded = 0,
      spent = 0,
      invoiced = 0,
      paid = 0,
      pendingRfq = 0;
    for (const x of fairBudgets) budget += n(x.amount);
    for (const x of fairCosts) {
      if (x.costStage === 'Adjudicado') awarded += n(x.amount);
      else spent += n(x.amount);
    }
    for (const x of fairInv) {
      invoiced += n(x.amount);
      if (['Paga', 'Pago'].includes(x.status || x.state)) paid += n(x.amount);
    }
    for (const x of fairRfqs) if (!['Adjudicado', 'Fechado'].includes(x.status)) pendingRfq++;
    const projectCount = (idx.projects.get(fid) || []).reduce((z, x) => z + (!x.archived ? 1 : 0), 0);
    // Contagens de pontos, viagens, alojamento e CAPA: preenchidas pelo modelo comum (fair-workspace › todayCounts).
    return {
      fairId: f.id,
      name: f.name || 'Feira',
      city: f.city || '',
      venue: f.venue || '',
      state: f.state || '',
      start,
      end: fairEnd(f),
      days,
      score: 0,
      readiness: 'setup',
      configured: false,
      projects: projectCount,
      workers: assigned.length,
      alerts: fe.length,
      critical,
      medium,
      openPoints: 0,
      pendingTravel: 0,
      missingStay: 0,
      missingRoom: 0,
      pendingRfq,
      capaDone: 0,
      capaTotal: 0,
      finance: {
        budget: money(budget),
        awarded: money(awarded),
        spent: money(spent),
        invoiced: money(invoiced),
        paid: money(paid),
        variance: money(budget - awarded - spent),
      },
    };
  });
  const queue = events
    .sort(
      (a, b) =>
        severityRank(a.severity) - severityRank(b.severity) ||
        String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')),
    )
    .slice(0, Math.max(1, Number(limit) || 60))
    .map((e) => ({
      id: e.id,
      type: e.type,
      severity: e.severity || 'medium',
      fairId: e.fairId || '',
      fairName: fm.get(String(e.fairId))?.name || '',
      workerId: e.workerId || '',
      entityType: e.entityType || '',
      entityId: e.entityId || '',
      title: e.title || 'Alerta',
      meta: e.meta || '',
      dueDate: e.dueDate || '',
      target: targetFor(e),
      quickAction: ['task', 'requirement'].includes(e.type) ? 'complete' : '',
      quickLabel: ['task', 'requirement'].includes(e.type) ? 'Concluir' : '',
    }));
  let criticalFairs = 0,
    attentionFairs = 0,
    readyFairs = 0,
    setupFairs = 0;
  for (const x of fairRows) {
    if (x.readiness === 'critical') criticalFairs++;
    else if (x.readiness === 'attention') attentionFairs++;
    else if (x.readiness === 'ready') readyFairs++;
    else if (x.readiness === 'setup') setupFairs++;
  }
  return {
    generatedAt: new Date().toISOString(),
    summary: {
      activeFairs: fairRows.length,
      criticalFairs,
      attentionFairs,
      readyFairs,
      setupFairs,
      openActions: queue.length,
    },
    fairs: fairRows,
    queue,
  };
}
