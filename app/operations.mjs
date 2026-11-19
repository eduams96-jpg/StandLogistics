import { QI_CAPA_ITEMS } from '../public/modules/fair-quality-impact.js';
import { db } from './db.mjs';
import { listRecords, getRecord, upsertRecord, deleteRecord } from './db.mjs';
import { automationEvents } from './automations.mjs';
import { moneyOverview } from './money-overview.mjs';
import { moneyTotals } from '../public/modules/money/totals.js';

const n = (v) => Number(v) || 0;
const s = (v) => String(v ?? '').trim();
const norm = (v) =>
  s(v)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const uniq = (a) => [...new Set((a || []).filter(Boolean).map(String))];
const date = (v) => {
  if (!v) return null;
  const d = new Date(String(v).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
};
const today = () => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d;
};
const daysTo = (v) => {
  const d = date(v);
  return d ? Math.round((d - today()) / 86400000) : null;
};
const activeFair = (f) =>
  !f.archived && !f.isClosed && !['Concluída', 'Concluído', 'Fechada', 'Cancelada'].includes(f.state);
const fairStart = (f) => f.anticipationStart || f.buildStart || f.eventStart || f.eventEnd || '';
const fairEnd = (f) => f.dismantleEnd || f.dismantleStart || f.eventEnd || f.eventStart || fairStart(f);
const money = (v) => Math.round(n(v) * 100) / 100;

function severityRank(v) {
  return { critical: 0, high: 1, medium: 2, low: 3 }[String(v || '').toLowerCase()] ?? 9;
}
function targetFor(e) {
  if (['rfq', 'invoice'].includes(e.type)) return 'procurement';
  if (e.type === 'budget') return 'finance';
  if (e.type === 'document') return 'documents';
  if (e.type === 'travel') return 'travel';
  if (e.type === 'availability') return 'team';
  if (e.type === 'accommodation') return e.fairId ? 'fairs' : 'travel';
  if (['task', 'requirement'].includes(e.type)) return e.fairId ? 'fairs' : 'alerts';
  return e.fairId ? 'fairs' : 'alerts';
}

function groupByFair(items) {
  const out = new Map();
  for (const item of items) {
    const key = String(item.fairId || '');
    if (!key) continue;
    const rows = out.get(key);
    if (rows) rows.push(item);
    else out.set(key, [item]);
  }
  return out;
}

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

function inDateWindow(value, start, end) {
  const d = date(value);
  return !!(d && d >= start && d <= end);
}
function todayAgenda(source, { days = 7 } = {}) {
  const start = today(),
    end = new Date(start.getTime() + Math.max(0, Number(days || 7) - 1) * 864e5),
    out = [],
    wm = new Map((source.workers || []).map((x) => [String(x.id), x]));
  const add = (x) => {
    if (x.date && inDateWindow(x.date, start, end)) out.push(x);
  };
  for (const f of (source.fairs || []).filter(activeFair)) {
    const st = fairStart(f);
    add({
      id: `fair:${f.id}`,
      entityId: f.id,
      entityType: 'fair',
      type: 'fair',
      date: st,
      end: fairEnd(f),
      title: f.name || 'Feira',
      fairId: f.id,
      meta: [f.city, f.country].filter(Boolean).join(' · '),
      severity: 'normal',
    });
  }
  for (const t of source.travels || [])
    add({
      id: `travel:${t.id}`,
      entityId: t.id,
      entityType: 'travel',
      type: 'travel',
      date: t.date,
      end: t.endDate || t.date,
      title: t.type || 'Viagem',
      fairId: t.fairId,
      meta: [t.company, t.from && t.to ? `${t.from} → ${t.to}` : ''].filter(Boolean).join(' · '),
      severity: 'normal',
    });
  for (const a of source.stays || [])
    add({
      id: `stay:${a.id}`,
      entityId: a.id,
      entityType: 'accommodation',
      type: 'stay',
      date: a.checkin,
      end: a.checkout || a.checkin,
      title: a.hotel || 'Alojamento',
      fairId: a.fairId,
      meta: `${a.checkin || ''}${a.checkout && a.checkout !== a.checkin ? ` → ${a.checkout}` : ''}`,
      severity: 'normal',
    });
  for (const t of source.trucks || [])
    add({
      id: `truck:${t.id}`,
      entityId: t.id,
      entityType: 'truck',
      type: 'truck',
      date: t.date,
      end: t.date,
      title: t.company || 'Camião',
      fairId: t.fairId,
      meta: [t.time, t.driver].filter(Boolean).join(' · '),
      severity: 'normal',
    });
  for (const t of source.tasks || [])
    if (t.state !== 'Concluído')
      add({
        id: `task:${t.id}`,
        entityId: t.id,
        entityType: 'task',
        type: 'task',
        date: t.due,
        end: t.due,
        title: t.title || 'Tarefa',
        fairId: t.fairId,
        meta: t.state || 'Por fazer',
        severity: 'attention',
      });
  for (const r of source.requirements || [])
    if (!['Concluído', 'Não aplicável'].includes(r.state))
      add({
        id: `req:${r.id}`,
        entityId: r.id,
        entityType: 'requirement',
        type: 'requirement',
        date: r.due,
        end: r.due,
        title: r.title || 'Requisito',
        fairId: r.fairId,
        meta: r.state || 'Por tratar',
        severity: 'attention',
      });
  for (const w of (source.workers || []).filter((x) => !x.archived)) {
    if (w.ccNumber)
      add({
        id: `doc:cc:${w.id}`,
        entityId: w.id,
        entityType: 'worker',
        type: 'document',
        date: w.ccExpiry,
        end: w.ccExpiry,
        title: `CC · ${w.name}`,
        workerId: w.id,
        meta: 'Validade',
        severity: 'document',
      });
    if (w.passportNumber)
      add({
        id: `doc:pass:${w.id}`,
        entityId: w.id,
        entityType: 'worker',
        type: 'document',
        date: w.passportExpiry,
        end: w.passportExpiry,
        title: `Passaporte · ${w.name}`,
        workerId: w.id,
        meta: 'Validade',
        severity: 'document',
      });
  }
  for (const x of source.documents || []) {
    const w = wm.get(String(x.workerId));
    add({
      id: `doc:${x.id}`,
      entityId: x.id,
      entityType: 'document',
      type: 'document',
      date: x.expiry,
      end: x.expiry,
      title: `${x.type || 'Documento'} · ${w?.name || 'Trabalhador'}`,
      workerId: x.workerId,
      meta: 'Validade',
      severity: 'document',
    });
  }
  for (const x of source.availability || [])
    add({
      id: `availability:${x.id}`,
      entityId: x.id,
      entityType: 'availability',
      type: 'availability',
      date: x.start || x.startDate || x.dateStart,
      end: x.end || x.endDate || x.dateEnd || x.start || x.startDate || x.dateStart,
      title: `Indisponível · ${wm.get(String(x.workerId))?.name || 'Trabalhador'}`,
      workerId: x.workerId,
      meta: x.reason || x.kind || 'Indisponibilidade',
      severity: 'attention',
    });
  return out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
function automationSummaryFromEvents(items = []) {
  const nowDate = new Date(),
    open = items.filter(
      (x) =>
        x.status !== 'resolved' &&
        !(x.status === 'snoozed' && x.snoozedUntil && new Date(x.snoozedUntil) > nowDate),
    );
  return {
    open: open.length,
    critical: open.filter((x) => ['critical', 'high'].includes(x.severity)).length,
    snoozed: items.filter((x) => x.status === 'snoozed').length,
    resolved: items.filter((x) => x.status === 'resolved').length,
  };
}
export function operationalTodayWorkspace({ limit = 50, days = 7 } = {}) {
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
      documentRules,
      availability,
      alertState,
      rfqs,
      invoices,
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
      'fair_doc_rule',
      'availability',
      'alert_state',
      'rfq',
      'invoice',
    ].map((type) => listRecords(type)),
    events = automationEvents({ status: 'all' });
  const source = {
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
      documentRules,
      availability,
      alertState,
      rfqs,
      invoices,
      events,
    },
    command = operationalCommandCenter({ limit, source }),
    iso = today().toISOString().slice(0, 10),
    activeToday = command.fairs.filter(
      (x) =>
        (!x.start || String(x.start).slice(0, 10) <= iso) && (!x.end || String(x.end).slice(0, 10) >= iso),
    );
  return {
    generatedAt: new Date().toISOString(),
    command,
    automation: { summary: automationSummaryFromEvents(events), events },
    agenda: todayAgenda(source, { days }),
    activeToday,
    stats: {
      pendingTravel: command.fairs.reduce((z, x) => z + n(x.pendingTravel), 0),
      openPoints: command.fairs.reduce((z, x) => z + n(x.openPoints), 0),
    },
  };
}

export function safeDeleteProjects(ids = [], userId = null) {
  const wanted = uniq(ids).slice(0, 250),
    set = new Set(wanted),
    counts = new Map(wanted.map((id) => [id, 0]));
  for (const type of ['travel', 'budget', 'cost', 'rfq', 'invoice'])
    for (const row of listRecords(type, { archived: 'all' })) {
      const pid = String(row.projectId || '');
      if (set.has(pid)) counts.set(pid, (counts.get(pid) || 0) + 1);
    }
  const deleted = [],
    blocked = [];
  for (const id of wanted) {
    const dependencies = counts.get(id) || 0;
    if (dependencies) {
      blocked.push({ id, dependencies });
      continue;
    }
    if (deleteRecord('project', id, userId)) deleted.push(id);
  }
  return { deleted, blocked };
}

export function performOperationalAction({ entityType, entityId, action }, userId = null) {
  if (action !== 'complete' || !['task', 'requirement'].includes(String(entityType)))
    throw new Error('unsupported_operational_action');
  const old = getRecord(entityType, entityId);
  if (!old) throw new Error('record_not_found');
  return upsertRecord(
    entityType,
    { ...old, state: 'Concluído', completedAt: new Date().toISOString() },
    userId,
    'operational_complete',
  );
}

function procurementSource() {
  return {
    fairs: listRecords('fair', { archived: 'all' }),
    projects: listRecords('project', { archived: 'all' }),
    suppliers: listRecords('supplier', { archived: 'all' }),
    budgets: listRecords('budget'),
    costs: listRecords('cost'),
    rfqs: listRecords('rfq'),
    invoices: listRecords('invoice'),
  };
}
export function procurementLifecycleReport({ fairId = '', source = null } = {}) {
  const { fairs, suppliers, budgets, costs, rfqs, invoices } = source || procurementSource(),
    fm = new Map(fairs.map((x) => [String(x.id), x])),
    sm = new Map(suppliers.map((x) => [String(x.id), x]));
  const match = (x) => !x.archived && (!fairId || String(x.fairId || '') === String(fairId)),
    bs = budgets.filter(match),
    cs = costs.filter(match),
    rs = rfqs.filter(match),
    ins = invoices.filter(match);
  const mo = moneyOverview(),
    pick = (m) => ({
      planned: m.orcamentado,
      awarded: m.adjudicado,
      spent: m.gasto,
      invoiced: m.faturado,
      paid: m.pago,
      remaining: m.saldo,
    }),
    mf = mo.fairs.filter((x) => !fairId || x.fairId === String(fairId)),
    T = fairId
      ? moneyTotals(
          mf.map((x) => x.money),
          {},
        )
      : mo.totals,
    totals = { ...pick(T), committed: T.comprometido };
  const fairIds = uniq([...mf.map((x) => x.fairId), ...rs.map((x) => x.fairId)]);
  const fairRows = fairIds
    .map((fid) => {
      const f = mf.find((x) => x.fairId === fid);
      return {
        fairId: fid,
        name: fm.get(fid)?.name || 'Feira',
        date: fm.get(fid)?.eventStart || '',
        ...pick(moneyTotals(f ? [f.money] : [], {})),
        openRfqs: rs.filter((x) => String(x.fairId) === fid && !['Adjudicado', 'Fechado'].includes(x.status))
          .length,
      };
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const categories = uniq([...bs.map((x) => x.category), ...cs.map((x) => x.category)])
    .map((cat) => {
      const b = bs.filter((x) => x.category === cat),
        c = cs.filter((x) => x.category === cat),
        planned = b.reduce((z, x) => z + n(x.amount), 0),
        awarded = c.filter((x) => x.costStage === 'Adjudicado').reduce((z, x) => z + n(x.amount), 0),
        spent = c.filter((x) => x.costStage !== 'Adjudicado').reduce((z, x) => z + n(x.amount), 0);
      return {
        name: cat || 'Sem categoria',
        planned: money(planned),
        awarded: money(awarded),
        spent: money(spent),
        remaining: money(planned - awarded - spent),
      };
    })
    .sort((a, b) => b.planned - a.planned);
  const supplierIds = uniq([
      ...cs.map((x) => x.supplierId),
      ...ins.map((x) => x.supplierId),
      ...rs.flatMap((x) => x.supplierIds || []),
    ]),
    history = [];
  for (const r of rs)
    for (const sid of r.supplierIds || []) {
      const q = r.quotes?.[sid];
      if (!q || !n(q.amount)) continue;
      history.push({
        kind: 'quote',
        supplierId: String(sid),
        supplierName: sm.get(String(sid))?.name || 'Fornecedor',
        fairId: r.fairId || '',
        fairName: fm.get(String(r.fairId))?.name || '',
        date: q.receivedAt || r.createdAt || '',
        service: r.service || '',
        amount: money(q.amount),
        leadDays: n(q.leadDays),
        status: q.status || 'Recebida',
        awarded: String(r.awardedSupplierId || '') === String(sid),
      });
    }
  const supplierRows = supplierIds
    .map((sid) => {
      const c = cs.filter((x) => String(x.supplierId || '') === sid),
        i = ins.filter((x) => String(x.supplierId || '') === sid),
        quotes = history.filter((x) => x.supplierId === sid),
        awards = rs.filter((x) => String(x.awardedSupplierId || '') === sid);
      return {
        supplierId: sid,
        name: sm.get(sid)?.name || 'Fornecedor',
        quotes: quotes.length,
        awards: awards.length,
        awarded: money(c.filter((x) => x.costStage === 'Adjudicado').reduce((z, x) => z + n(x.amount), 0)),
        spent: money(c.filter((x) => x.costStage !== 'Adjudicado').reduce((z, x) => z + n(x.amount), 0)),
        invoiced: money(i.reduce((z, x) => z + n(x.amount), 0)),
        paid: money(
          i
            .filter((x) => ['Paga', 'Pago'].includes(x.status || x.state))
            .reduce((z, x) => z + n(x.amount), 0),
        ),
        lastQuote: quotes.sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null,
      };
    })
    .sort((a, b) => b.spent + b.awarded - a.spent - a.awarded);
  return {
    generatedAt: new Date().toISOString(),
    fairId,
    totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, money(v)])),
    fairs: fairRows,
    categories,
    suppliers: supplierRows,
    quoteHistory: history.sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 250),
  };
}
export function procurementWorkspace({ fairId = '' } = {}) {
  const source = procurementSource(),
    overview = procurementLifecycleReport({ fairId, source });
  return {
    generatedAt: new Date().toISOString(),
    rfqs: source.rfqs,
    invoices: source.invoices,
    fairs: source.fairs,
    projects: source.projects,
    suppliers: source.suppliers,
    costs: source.costs,
    overview,
  };
}

function editionRoot(fair, map) {
  let cur = fair,
    seen = new Set();
  while (cur?.copiedFromFairId && !seen.has(String(cur.id))) {
    seen.add(String(cur.id));
    const p = map.get(String(cur.copiedFromFairId));
    if (!p) break;
    cur = p;
  }
  return cur?.id || fair?.id || '';
}
function editionMetrics(f, archives, projects, team, budgets, costs, rfqs, invoices, occurrences) {
  const fid = String(f.id),
    archive = archives
      .filter((x) => String(x.fairId) === fid)
      .sort((a, b) => String(b.closedAt || '').localeCompare(String(a.closedAt || '')))[0],
    sum = archive?.finalSummary || {},
    b = budgets.filter((x) => String(x.fairId) === fid),
    c = costs.filter((x) => String(x.fairId) === fid),
    i = invoices.filter((x) => String(x.fairId) === fid),
    r = rfqs.filter((x) => String(x.fairId) === fid);
  return {
    fairId: f.id,
    name: f.name || 'Feira',
    date: f.eventStart || f.buildStart || '',
    state: f.state || '',
    closed: !!(f.isClosed || f.state === 'Concluída'),
    projects: Number(sum.projects ?? projects.filter((x) => String(x.fairId) === fid && !x.archived).length),
    workers: Number(
      sum.workers ??
        uniq(team.filter((x) => String(x.fairId) === fid && !x.archived).map((x) => x.workerId)).length,
    ),
    budget: money(sum.budget ?? b.reduce((z, x) => z + n(x.amount), 0)),
    spent: money(
      sum.spent ?? c.filter((x) => x.costStage !== 'Adjudicado').reduce((z, x) => z + n(x.amount), 0),
    ),
    awarded: money(c.filter((x) => x.costStage === 'Adjudicado').reduce((z, x) => z + n(x.amount), 0)),
    invoiced: money(i.reduce((z, x) => z + n(x.amount), 0)),
    paid: money(
      i.filter((x) => ['Paga', 'Pago'].includes(x.status || x.state)).reduce((z, x) => z + n(x.amount), 0),
    ),
    rfqs: r.length,
    occurrences: occurrences.filter((x) => String(x.fairId) === fid && !x.archived).length,
    snapshotId: archive?.id || '',
  };
}
export function editionComparison(fairId) {
  const fairs = listRecords('fair', { archived: 'all' }),
    archives = listRecords('fair_archive', { archived: 'all' }),
    projects = listRecords('project', { archived: 'all' }),
    team = listRecords('fair_team', { archived: 'all' }),
    budgets = listRecords('budget', { archived: 'all' }),
    costs = listRecords('cost', { archived: 'all' }),
    rfqs = listRecords('rfq', { archived: 'all' }),
    invoices = listRecords('invoice', { archived: 'all' }),
    occurrences = listRecords('occurrence', { archived: 'all' }),
    map = new Map(fairs.map((x) => [String(x.id), x])),
    selected = map.get(String(fairId));
  if (!selected) throw new Error('fair_not_found');
  const root = String(editionRoot(selected, map));
  const group = fairs
    .filter((f) => String(editionRoot(f, map)) === root)
    .map((f) => editionMetrics(f, archives, projects, team, budgets, costs, rfqs, invoices, occurrences))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const deltas = group.map((x, i) => {
    const p = group[i - 1];
    return {
      ...x,
      delta: p
        ? {
            budget: money(x.budget - p.budget),
            spent: money(x.spent - p.spent),
            projects: x.projects - p.projects,
            workers: x.workers - p.workers,
            occurrences: x.occurrences - p.occurrences,
          }
        : null,
    };
  });
  return {
    rootFairId: root,
    selectedFairId: String(fairId),
    editions: deltas,
    hasHistory: deltas.length > 1,
  };
}
