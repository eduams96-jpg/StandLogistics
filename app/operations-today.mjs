import { n, date, activeFair } from './record-helpers.mjs';
import { listRecords } from './db.mjs';
import { automationEvents } from './automations.mjs';
import { today, fairStart, fairEnd } from './operations-helpers.mjs';
import { operationalCommandCenter } from './operations-command.mjs';
import { withFairStatus } from './fair-workspace.mjs';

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
    // As linhas das feiras levam as contagens do modelo comum antes de se somarem os totais do cabeçalho.
    command = withFairStatus(operationalCommandCenter({ limit, source })),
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
