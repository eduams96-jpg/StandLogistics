import { n, activeFair } from './record-helpers.mjs';
import { QI_CAPA_ITEMS } from '../public/modules/fair-quality-impact.js';
import { db, listRecords } from './db.mjs';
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
    travels: listRecords('travel', { archived: 'all' }),
    stays: listRecords('accommodation', { archived: 'all' }),
    tasks: listRecords('task', { archived: 'all' }),
    requirements: listRecords('requirement', { archived: 'all' }),
    budgets: listRecords('budget', { archived: 'all' }),
    costs: listRecords('cost', { archived: 'all' }),
    rfqs: listRecords('rfq', { archived: 'all' }),
    invoices: listRecords('invoice', { archived: 'all' }),
    events: automationEvents({ status: 'all' }),
  };
  const {
      fairs = [],
      projects = [],
      team = [],
      travels = [],
      stays = [],
      tasks = [],
      requirements = [],
      budgets = [],
      costs = [],
      rfqs = [],
      invoices = [],
    } = src,
    events = (src.events || []).filter(
      (x) =>
        x.status !== 'resolved' &&
        !(x.status === 'snoozed' && x.snoozedUntil && new Date(x.snoozedUntil) > new Date()),
    );
  const active = fairs
      .filter(activeFair)
      .sort((a, b) => String(fairStart(a) || '9999').localeCompare(String(fairStart(b) || '9999'))),
    fm = new Map(fairs.map((x) => [String(x.id), x]));
  const fileCounts = new Map();
  for (const a of db
    .prepare('SELECT fair_id,entity_type,entity_id FROM attachments WHERE archived=0')
    .all()) {
    const id = String(a.fair_id || (a.entity_type === 'fair' ? a.entity_id : ''));
    if (id) fileCounts.set(id, (fileCounts.get(id) || 0) + 1);
  }
  const idx = {
    projects: groupByFair(projects),
    team: groupByFair(team),
    travels: groupByFair(travels),
    stays: groupByFair(stays),
    tasks: groupByFair(tasks),
    requirements: groupByFair(requirements),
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
      fairTravels = (idx.travels.get(fid) || []).filter((x) => !x.archived),
      fairStays = (idx.stays.get(fid) || []).filter((x) => !x.archived),
      fairTasks = (idx.tasks.get(fid) || []).filter((x) => !x.archived),
      fairReq = (idx.requirements.get(fid) || []).filter((x) => !x.archived),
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
    let openPoints = 0;
    for (const x of fairTasks) if (x.state !== 'Concluído') openPoints++;
    for (const x of fairReq) if (!['Concluído', 'Não aplicável'].includes(x.state)) openPoints++;
    let pendingTravel = 0;
    for (const t of fairTravels)
      for (const w of (t.workerIds || [t.workerId]).filter(Boolean))
        if (
          !['Confirmada', 'Emitida', 'Confirmada / Emitida'].includes(
            String((t.passengerStatus || {})[String(w)] || 'Por tratar'),
          )
        )
          pendingTravel++;
    const roomed = new Set(),
      covered = new Set();
    for (const a of fairStays) {
      for (const w of a.workerIds || []) covered.add(String(w));
      for (const room of a.rooms || a.roomRows || [])
        for (const w of room.workerIds || []) {
          const sw = String(w);
          covered.add(sw);
          roomed.add(sw);
        }
    }
    let missingStay = 0,
      missingRoom = 0;
    for (const wid of assigned) {
      const sw = String(wid);
      if (!covered.has(sw)) missingStay++;
      else if (!roomed.has(sw)) missingRoom++;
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
    const projectCount = (idx.projects.get(fid) || []).reduce((z, x) => z + (!x.archived ? 1 : 0), 0),
      pointTotal = fairTasks.length + fairReq.filter((x) => x.state !== 'Não aplicável').length,
      pointDone =
        fairTasks.filter((x) => x.state === 'Concluído').length +
        fairReq.filter((x) => x.state === 'Concluído').length,
      travelPeople = fairTravels.reduce(
        (z, t) => z + (t.workerIds || [t.workerId]).filter(Boolean).length,
        0,
      ),
      travelDone = Math.max(0, travelPeople - pendingTravel),
      stayCovered = Math.max(0, assigned.length - missingStay - missingRoom),
      configured = !!(
        projectCount ||
        assigned.length ||
        pointTotal ||
        fairTravels.length ||
        fairStays.length ||
        fairBudgets.length ||
        fairCosts.length ||
        fairRfqs.length ||
        fairInv.length ||
        fileCounts.get(fid)
      );
    const removedCapa = new Set(f.removedCapaIds || []),
      capaState = (d) => fairTasks.find((t) => t.qiCapaId === d.id || t.title === d.label)?.state || '',
      capaItems = QI_CAPA_ITEMS.filter((d) => !removedCapa.has(d.id) && capaState(d) !== 'Não aplicável'),
      capaTotal = capaItems.length,
      capaDone = capaItems.filter((d) => capaState(d) === 'Concluído').length;
    if ((f.preparationApplicability || {}).accommodation === false && !fairStays.length) {
      missingStay = 0;
      missingRoom = 0;
    }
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
      openPoints,
      pendingTravel,
      missingStay,
      missingRoom,
      pendingRfq,
      capaDone,
      capaTotal,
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
