import { createHash } from 'node:crypto';
import { listRecords, getRecord, upsertRecord, atomicMutation, now } from './db.mjs';
import { sharedWorkspaceLists, fairWorkspace } from './fair-workspace.mjs';
import { fairModelAlerts } from './automations-fair-rules.mjs';
import { localDay } from '../public/modules/fair-status/text.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;

const DEFAULT_RULES = {
  id: 'main',
  enabled: true,
  horizons: [45, 30, 15, 7],
  taskDays: 7,
  rfqDays: 7,
  invoiceDays: 15,
  budgetWarningPct: 85,
  categories: {
    documents: true,
    travel: true,
    accommodation: true,
    availability: true,
    tasks: true,
    requirements: true,
    rfq: true,
    invoices: true,
    budget: true,
  },
  autoEmail: false,
  emailDigestOnly: true,
  notificationEmail: '',
  digestHour: 8,
  lastRunAt: '',
  lastDigestAt: '',
  weeklyEmail: false,
  weeklyDay: 1,
};
const normDate = (v) => {
  const s = String(v || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
};
const dateObj = (v) => {
  const s = normDate(v);
  return s ? new Date(s + 'T12:00:00') : null;
};
const todayObj = () => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d;
};
const daysTo = (v) => {
  const d = dateObj(v);
  return d ? Math.ceil((d - todayObj()) / 86400000) : null;
};
// Difere de propósito de app/record-helpers.mjs (normaliza datas; fairStart/fairEnd/uniq locais).
const fairStart = (f) => normDate(f.anticipationStart || f.buildStart || f.eventStart);
const fairEnd = (f) => normDate(f.dismantleEnd || f.eventEnd || f.buildEnd || fairStart(f));
const activeFair = (f) => !f.archived && !f.isClosed && f.state !== 'Concluída' && f.state !== 'Cancelada';
const eventId = (kind, ...parts) =>
  'auto_' +
  createHash('sha1')
    .update([kind, ...parts].map((x) => String(x ?? '')).join('|'))
    .digest('hex')
    .slice(0, 20);
const severityForDays = (d, critical = 0, high = 7, medium = 30) =>
  d < critical ? 'critical' : d <= high ? 'high' : d <= medium ? 'medium' : 'low';
const uniq = (a) => [...new Set(a.filter(Boolean).map(String))];

export function automationRules() {
  return {
    ...DEFAULT_RULES,
    ...(getRecord('automation_rules', 'main') || {}),
    categories: { ...DEFAULT_RULES.categories, ...(getRecord('automation_rules', 'main')?.categories || {}) },
  };
}
export function saveAutomationRules(patch, userId = null) {
  const cur = automationRules(),
    next = {
      ...cur,
      ...patch,
      id: 'main',
      categories: { ...cur.categories, ...(patch.categories || {}) },
      horizons: uniq(patch.horizons || cur.horizons)
        .map(Number)
        .filter((x) => Number.isFinite(x) && x >= 0)
        .sort((a, b) => b - a),
    };
  return upsertRecord('automation_rules', next, userId, 'automation_rules');
}

function event(base) {
  return {
    status: 'open',
    firstSeenAt: now(),
    lastSeenAt: now(),
    snoozedUntil: '',
    resolvedAt: '',
    autoResolved: false,
    ...base,
  };
}
function thresholdHit(days, horizons) {
  if (days === null || days < 0) return days;
  const sorted = [...horizons].map(Number).sort((a, b) => a - b);
  return sorted.find((h) => days <= h) ?? null;
}
function workerLabel(w) {
  return w?.name || 'Trabalhador';
}
function fairLabel(f) {
  return f?.name || 'Feira';
}

export function deriveAutomationEvents(rules = automationRules()) {
  if (!rules.enabled) return [];
  const all = (t) => listRecords(t),
    fairs = all('fair'),
    workers = all('worker'),
    team = all('fair_team'),
    availability = all('availability'),
    tasks = all('task'),
    requirements = all('requirement'),
    rfqs = all('rfq'),
    invoices = all('invoice'),
    budgets = all('budget'),
    costs = all('cost'),
    docs = all('document'),
    docRules = all('fair_doc_rule'),
    trucks = all('truck'),
    transDocs = all('fair_transport_doc'),
    checklists = all('fair_checklist');
  const fm = new Map(fairs.map((x) => [String(x.id), x])),
    wm = new Map(workers.map((x) => [String(x.id), x])),
    events = [];
  const add = (x) => events.push(event(x));
  const overlap = (a1, a2, b1, b2) => {
    const aS = dateObj(a1),
      aE = dateObj(a2 || a1),
      bS = dateObj(b1),
      bE = dateObj(b2 || b1);
    return !!(aS && aE && bS && bE && aS <= bE && bS <= aE);
  };

  if (rules.categories.documents) {
    for (const w of workers.filter((x) => !x.archived)) {
      for (const [kind, label, number, expiry] of [
        ['cc', 'Cartão de Cidadão', w.ccNumber, w.ccExpiry],
        ['passport', 'Passaporte', w.passportNumber, w.passportExpiry],
      ]) {
        if (!number) continue;
        const d = daysTo(expiry);
        if (d === null) continue;
        const h = thresholdHit(d, rules.horizons);
        if (d < 0 || h !== null)
          add({
            id: eventId('identity', w.id, kind, d < 0 ? 'expired' : h),
            type: 'document',
            severity: severityForDays(d),
            workerId: w.id,
            title: `${label} ${d < 0 ? 'caducado' : 'a caducar'} · ${workerLabel(w)}`,
            meta:
              d < 0
                ? `Caducou há ${__pl(Math.abs(d), 'dia', 'dias')}`
                : `Faltam ${__pl(d, 'dia', 'dias')} · aviso ${h}d`,
            dueDate: normDate(expiry),
            threshold: h,
            entityType: 'worker',
            entityId: w.id,
          });
      }
    }
    for (const ddoc of docs.filter((x) => x.expiry && x.state !== 'Arquivado')) {
      const d = daysTo(ddoc.expiry),
        h = thresholdHit(d, rules.horizons);
      if (d !== null && (d < 0 || h !== null)) {
        const w = wm.get(String(ddoc.workerId));
        add({
          id: eventId('document', ddoc.id, d < 0 ? 'expired' : h),
          type: 'document',
          severity: severityForDays(d),
          workerId: ddoc.workerId || '',
          title: `${ddoc.type || 'Documento'} ${d < 0 ? 'expirado' : 'a expirar'}${w ? ' · ' + workerLabel(w) : ''}`,
          meta:
            d < 0
              ? `Expirado há ${__pl(Math.abs(d), 'dia', 'dias')}`
              : `Faltam ${__pl(d, 'dia', 'dias')} · aviso ${h}d`,
          dueDate: normDate(ddoc.expiry),
          threshold: h,
          entityType: 'document',
          entityId: ddoc.id,
        });
      }
    }
    for (const td of transDocs.filter((x) => x.validUntil)) {
      const d = daysTo(td.validUntil);
      if (d !== null && d <= 7)
        add({
          id: eventId('transdoc-expiry', td.id, d < 0 ? 'expired' : 'expiring'),
          type: 'document',
          severity: d <= 0 ? 'critical' : 'high',
          fairId: td.fairId || '',
          title: `Doc. Transporte ${d <= 0 ? 'caducado' : 'a expirar'} · ${td.docType || 'Documento'}`,
          meta: `Ref: ${td.ref || '—'}${td.plate ? ' (' + td.plate + ')' : ''} · ${d < 0 ? `Caducou há ${Math.abs(d)}d` : `Expira em ${d}d`}`,
          dueDate: normDate(td.validUntil),
          entityType: 'fair',
          entityId: td.fairId || '',
        });
    }
  }

  const active = fairs.filter(activeFair),
    shared = sharedWorkspaceLists(),
    today = localDay();
  for (const f of active) {
    const start = fairStart(f),
      end = fairEnd(f),
      fd = daysTo(start);
    fairModelAlerts({
      fair: f,
      ws: fairWorkspace(f.id, { shared }),
      today,
      fd,
      rules,
      wm,
      eventId,
      workerLabel,
      fairLabel,
      start,
    }).forEach(add);
    if (fd === null) continue;
    const assigned = uniq(team.filter((x) => String(x.fairId) === String(f.id)).map((x) => x.workerId));
    if (fd <= 7 && fd >= -2) {
      const fairTrucks = trucks.filter((t) => String(t.fairId) === String(f.id));
      for (const tr of fairTrucks) {
        if (!tr.plate || !tr.driver) {
          const missing = [!tr.plate && 'matrícula', !tr.driver && 'motorista/condutor']
            .filter(Boolean)
            .join(' e ');
          add({
            id: eventId('truck-missing-data', tr.id, missing),
            type: 'travel',
            severity: fd <= 3 ? 'critical' : 'high',
            fairId: f.id,
            title: `Camião sem ${missing} · ${fairLabel(f)}`,
            meta: `${tr.company || 'Viatura'} · Início em ${__pl(fd, 'dia', 'dias')}`,
            dueDate: start,
            entityType: 'fair',
            entityId: f.id,
          });
        }
      }
    }
    if (fd <= 3 && fd >= -2) {
      const pendingItems = checklists.filter((c) => String(c.fairId) === String(f.id) && !c.checked);
      if (pendingItems.length)
        add({
          id: eventId('checklist-pending', f.id, pendingItems.length),
          type: 'task',
          severity: fd <= 1 ? 'critical' : 'high',
          fairId: f.id,
          title: `Checklist de carga incompleta (${pendingItems.length} itens) · ${fairLabel(f)}`,
          meta: `Faltam conferir materiais a ${__pl(fd, 'dia', 'dias')} do início`,
          dueDate: start,
          entityType: 'fair',
          entityId: f.id,
        });
    }
    if (rules.categories.availability && assigned.length) {
      for (const wid of assigned) {
        for (const a of availability.filter((x) => String(x.workerId) === String(wid) && !x.archived)) {
          if (overlap(start, end, a.startDate || a.start, a.endDate || a.end)) {
            add({
              id: eventId('availability', f.id, wid, a.id),
              type: 'availability',
              severity: 'critical',
              fairId: f.id,
              workerId: wid,
              title: `Indisponibilidade sobreposta · ${workerLabel(wm.get(String(wid)))}`,
              meta: `${fairLabel(f)} · ${a.reason || a.type || 'Indisponível'} · ${normDate(a.startDate || a.start)} → ${normDate(a.endDate || a.end || a.startDate || a.start)}`,
              dueDate: start,
              entityType: 'availability',
              entityId: a.id,
            });
          }
        }
      }
    }
    if (rules.categories.documents && assigned.length) {
      const rule = docRules.find((x) => String(x.fairId) === String(f.id)),
        types = rule?.types || [],
        endObj = dateObj(end);
      for (const wid of assigned) {
        const w = wm.get(String(wid));
        if (!w) continue;
        for (const type of types) {
          let ok = false;
          if (type === 'CC ou Passaporte') {
            const cc = dateObj(w.ccExpiry),
              pp = dateObj(w.passportExpiry);
            ok = !!(
              (w.ccNumber && cc && (!endObj || cc >= endObj)) ||
              (w.passportNumber && pp && (!endObj || pp >= endObj))
            );
          } else
            ok = docs.some(
              (d) =>
                String(d.workerId) === String(wid) &&
                String(d.type || '').toLowerCase() === String(type).toLowerCase() &&
                (!d.expiry || !endObj || (dateObj(d.expiry) && dateObj(d.expiry) >= endObj)),
            );
          if (!ok)
            add({
              id: eventId('fair-doc-missing', f.id, wid, type),
              type: 'document',
              severity: fd <= 7 ? 'high' : 'medium',
              fairId: f.id,
              workerId: wid,
              title: `Documento obrigatório em falta · ${workerLabel(w)}`,
              meta: `${fairLabel(f)} · ${type}`,
              dueDate: start,
              entityType: 'fair',
              entityId: f.id,
            });
        }
      }
    }
  }

  for (let i = 0; i < active.length; i++) {
    const fA = active[i],
      sA = fairStart(fA),
      eA = fairEnd(fA);
    if (!sA) continue;
    const teamA = new Set(
      team.filter((x) => String(x.fairId) === String(fA.id)).map((x) => String(x.workerId)),
    );
    const trucksA = trucks.filter((x) => String(x.fairId) === String(fA.id) && x.plate);
    for (let j = i + 1; j < active.length; j++) {
      const fB = active[j],
        sB = fairStart(fB),
        eB = fairEnd(fB);
      if (!sB || !overlap(sA, eA, sB, eB)) continue;
      const [c1, c2] = String(fA.id) < String(fB.id) ? [fA, fB] : [fB, fA];
      if (rules.categories.availability) {
        const teamB = team.filter((x) => String(x.fairId) === String(fB.id)).map((x) => String(x.workerId));
        for (const wid of uniq(teamB)) {
          if (teamA.has(wid)) {
            const w = wm.get(wid);
            add({
              id: eventId('worker-overlap', c1.id, c2.id, wid),
              type: 'availability',
              severity: 'critical',
              fairId: c1.id,
              workerId: wid,
              title: `Sobreposição de Feiras · ${workerLabel(w)}`,
              meta: `${fairLabel(c1)} ↔ ${fairLabel(c2)} em datas concorrentes`,
              dueDate: sA < sB ? sB : sA,
              entityType: 'fair',
              entityId: c1.id,
            });
          }
        }
      }
      if (rules.categories.travel) {
        const trucksB = trucks.filter((x) => String(x.fairId) === String(fB.id) && x.plate);
        for (const tA of trucksA) {
          const pA = String(tA.plate || '')
            .replace(/[^a-zA-Z0-9]/g, '')
            .toUpperCase();
          if (!pA) continue;
          for (const tB of trucksB) {
            const pB = String(tB.plate || '')
              .replace(/[^a-zA-Z0-9]/g, '')
              .toUpperCase();
            if (pA === pB) {
              add({
                id: eventId('truck-overlap', c1.id, c2.id, pA),
                type: 'travel',
                severity: 'critical',
                fairId: c1.id,
                title: `Camião em 2 feiras simultâneas · ${tA.plate}`,
                meta: `${fairLabel(c1)} ↔ ${fairLabel(c2)} · ${tA.company || 'Viatura'}`,
                dueDate: sA < sB ? sB : sA,
                entityType: 'fair',
                entityId: c1.id,
              });
            }
          }
        }
      }
    }
  }

  if (rules.categories.tasks)
    for (const t of tasks.filter((x) => !['Concluído', 'Não aplicável'].includes(x.state) && x.due)) {
      const d = daysTo(t.due);
      if (d !== null && d <= Number(rules.taskDays || 7)) {
        const hBy = t.handledBy ? ` · Trata: ${t.handledBy}` : '';
        add({
          id: eventId('task', t.id, d < 0 ? 'overdue' : 'due'),
          type: 'task',
          severity: severityForDays(d),
          fairId: t.fairId || '',
          title: `${d < 0 ? 'Tarefa vencida' : 'Tarefa próxima'} · ${t.title || 'Tarefa'}`,
          meta: `${fairLabel(fm.get(String(t.fairId)))}${hBy} · ${d < 0 ? Math.abs(d) + ' dia(s) em atraso' : d + ' dia(s)'}`,
          dueDate: normDate(t.due),
          entityType: 'task',
          entityId: t.id,
        });
      }
    }
  if (rules.categories.requirements)
    for (const r of requirements.filter((x) => !['Concluído', 'Não aplicável'].includes(x.state) && x.due)) {
      const d = daysTo(r.due);
      if (d !== null && d <= Number(rules.taskDays || 7)) {
        const hBy = r.handledBy ? ` · Trata: ${r.handledBy}` : '';
        add({
          id: eventId('requirement', r.id, d < 0 ? 'overdue' : 'due'),
          type: 'requirement',
          severity: severityForDays(d),
          fairId: r.fairId || '',
          title: `${d < 0 ? 'Requisito vencido' : 'Requisito próximo'} · ${r.title || 'Requisito'}`,
          meta: `${fairLabel(fm.get(String(r.fairId)))}${hBy} · ${d < 0 ? Math.abs(d) + ' dia(s) em atraso' : d + ' dia(s)'}`,
          dueDate: normDate(r.due),
          entityType: 'requirement',
          entityId: r.id,
        });
      }
    }
  if (rules.categories.rfq)
    for (const r of rfqs.filter((x) => !['Adjudicado', 'Fechado'].includes(x.status) && x.dueDate)) {
      const d = daysTo(r.dueDate);
      if (d !== null && d <= Number(rules.rfqDays || 7)) {
        const pending = (r.supplierIds || []).filter((sid) => !Number(r.quotes?.[sid]?.amount || 0));
        add({
          id: eventId('rfq', r.id, d < 0 ? 'overdue' : 'due'),
          type: 'rfq',
          severity: severityForDays(d),
          fairId: r.fairId || '',
          title: `${d < 0 ? 'RFQ vencido' : 'RFQ próximo do prazo'} · ${r.service || 'Pedido'}`,
          meta: `${fairLabel(fm.get(String(r.fairId)))} · ${r.status || 'Aberto'}${pending.length ? ` · ${__pl(pending.length, 'fornecedor', 'fornecedores')} sem proposta` : ''}`,
          dueDate: normDate(r.dueDate),
          entityType: 'rfq',
          entityId: r.id,
        });
        if (pending.length)
          add({
            id: eventId('rfq-responses', r.id, pending.length),
            type: 'rfq',
            severity: d <= 2 ? 'high' : 'medium',
            fairId: r.fairId || '',
            title: `Propostas em falta · ${r.service || 'Pedido'}`,
            meta: `${pending.length}/${__pl((r.supplierIds || []).length, 'fornecedor', 'fornecedores')} ainda sem valor registado`,
            dueDate: normDate(r.dueDate),
            entityType: 'rfq',
            entityId: r.id,
          });
      }
    }
  if (rules.categories.invoices)
    for (const inv of invoices.filter((x) => !['Paga', 'Pago'].includes(x.status || x.state) && x.dueDate)) {
      const d = daysTo(inv.dueDate);
      if (d !== null && d <= Number(rules.invoiceDays || 15))
        add({
          id: eventId('invoice', inv.id, d < 0 ? 'overdue' : 'due'),
          type: 'invoice',
          severity: severityForDays(d),
          fairId: inv.fairId || '',
          supplierId: inv.supplierId || '',
          title: `Fatura ${d < 0 ? 'vencida' : 'a vencer'} · ${inv.number || 'Sem número'}`,
          meta: `${fairLabel(fm.get(String(inv.fairId)))} · ${Number(inv.amount || 0).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}`,
          dueDate: normDate(inv.dueDate),
          entityType: 'invoice',
          entityId: inv.id,
        });
    }
  if (rules.categories.budget) {
    for (const f of fairs.filter(activeFair)) {
      const fb = budgets.filter((x) => String(x.fairId) === String(f.id)),
        fc = costs.filter((x) => String(x.fairId) === String(f.id));
      const cats = uniq([...fb.map((x) => x.category), ...fc.map((x) => x.category)]);
      for (const cat of cats) {
        const cb = fb.filter((x) => x.category === cat).reduce((n, x) => n + Number(x.amount || 0), 0);
        if (!cb) continue;
        const cu = fc.filter((x) => x.category === cat).reduce((n, x) => n + Number(x.amount || 0), 0),
          cp = Math.round((cu / cb) * 100);
        if (cp >= 100)
          add({
            id: eventId('budget-category', f.id, cat),
            type: 'budget',
            severity: 'high',
            fairId: f.id,
            title: `Categoria acima do orçamento · ${cat || 'Sem categoria'}`,
            meta: `${fairLabel(f)} · ${cp}% · ${cu.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })} / ${cb.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}`,
            entityType: 'fair',
            entityId: f.id,
          });
      }
    }
  }
  return events;
}
export function syncAutomationEvents(userId = null) {
  return atomicMutation(() => {
    const rules = automationRules(),
      derived = deriveAutomationEvents(rules),
      existing = listRecords('automation_event', { archived: 'all' }),
      map = new Map(existing.map((x) => [String(x.id), x])),
      activeIds = new Set();
    let created = 0,
      updated = 0,
      resolved = 0;
    for (const d of derived) {
      activeIds.add(d.id);
      const old = map.get(d.id);
      const keepResolved = old?.status === 'resolved' && !old.autoResolved;
      const snoozed = old?.snoozedUntil && new Date(old.snoozedUntil) > new Date();
      const next = {
        ...d,
        ...old,
        ...d,
        firstSeenAt: old?.firstSeenAt || d.firstSeenAt,
        lastSeenAt: now(),
        status: keepResolved ? 'resolved' : snoozed ? 'snoozed' : 'open',
        resolvedAt: keepResolved ? old.resolvedAt || now() : '',
        autoResolved: false,
      };
      upsertRecord('automation_event', next, userId, old ? 'automation_refresh' : 'automation_create');
      old ? updated++ : created++;
    }
    for (const old of existing) {
      if (activeIds.has(String(old.id))) continue;
      if (old.status !== 'resolved' || !old.autoResolved) {
        upsertRecord(
          'automation_event',
          { ...old, status: 'resolved', resolvedAt: now(), autoResolved: true, lastSeenAt: now() },
          userId,
          'automation_auto_resolve',
        );
        resolved++;
      }
    }
    const saved = saveAutomationRules({ lastRunAt: now() }, userId);
    return {
      ok: true,
      created,
      updated,
      resolved,
      total: derived.length,
      rules: saved,
      events: listRecords('automation_event', { archived: 'all' }),
    };
  });
}
export function automationEvents({ status = 'all' } = {}) {
  const items = listRecords('automation_event', { archived: 'all' }).sort((a, b) =>
    String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || '')),
  );
  return status === 'all'
    ? items
    : items.filter((x) => (status === 'open' ? x.status !== 'resolved' : x.status === status));
}
export function automationSummary() {
  const items = automationEvents({ status: 'all' }),
    open = items.filter(
      (x) => x.status !== 'resolved' && !(x.snoozedUntil && new Date(x.snoozedUntil) > new Date()),
    );
  return {
    open: open.length,
    critical: open.filter((x) => ['critical', 'high'].includes(x.severity)).length,
    snoozed: items.filter((x) => x.status === 'snoozed').length,
    resolved: items.filter((x) => x.status === 'resolved').length,
    byType: Object.fromEntries(
      [...new Set(open.map((x) => x.type))].map((t) => [t, open.filter((x) => x.type === t).length]),
    ),
    lastRunAt: automationRules().lastRunAt || '',
  };
}
export function automationDigestText() {
  const items = automationEvents({ status: 'open' }).filter((x) => x.status !== 'snoozed'),
    s = automationSummary();
  let text = `Stand Logistics · Resumo automático\n\n${__pl(s.open, 'alerta aberto', 'alertas abertos')} · ${__pl(s.critical, 'crítico', 'críticos')}/alto(s)\n\n`;
  for (const x of items.slice(0, 40))
    text += `- [${String(x.severity || '').toUpperCase()}] ${x.title}${x.meta ? ' — ' + x.meta : ''}\n`;
  if (items.length > 40) text += `\n+ ${__pl(items.length - 40, 'alerta', 'alertas')} adicionais.\n`;
  return text.trim();
}
export function actOnAutomationEvent(id, action, userId = null, { until = '' } = {}) {
  const old = getRecord('automation_event', id);
  if (!old) throw new Error('automation_event_not_found');
  let patch = {};
  if (action === 'resolve') patch = { status: 'resolved', resolvedAt: now(), autoResolved: false };
  else if (action === 'reopen')
    patch = { status: 'open', resolvedAt: '', autoResolved: false, snoozedUntil: '' };
  else if (action === 'snooze')
    patch = {
      status: 'snoozed',
      snoozedUntil: until || new Date(Date.now() + 864e5).toISOString(),
      resolvedAt: '',
      autoResolved: false,
    };
  else throw new Error('invalid_action');
  return upsertRecord('automation_event', { ...old, ...patch }, userId, 'automation_' + action);
}
