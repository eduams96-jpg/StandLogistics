import { unique, d0, fmtDate, overlaps } from './core-ui.js';

export const TRAVEL_STATUSES = ['Por tratar', 'Em espera', 'Confirmada', 'Emitida'];

export function fairBounds(f = {}) {
  const start = f.anticipationStart || f.buildStart || f.eventStart || '',
    end = f.dismantleEnd || f.dismantleStart || f.eventEnd || f.eventStart || start;
  return { start, end };
}
export function fairActive(f = {}) {
  return !f.archived && !f.isClosed && !['Concluída', 'Concluído', 'Fechada', 'Cancelada'].includes(f.state);
}
export function assignmentIds(team = [], fid) {
  return unique(team.filter((t) => !t.archived && String(t.fairId) === String(fid)).map((t) => t.workerId));
}
export function travelStatusNormalized(v) {
  const x = String(v || 'Por tratar').trim();
  if (x === 'Confirmada / Emitida') return 'Emitida';
  return TRAVEL_STATUSES.includes(x) ? x : 'Por tratar';
}
export function travelStatusDone(v) {
  return ['Confirmada', 'Emitida', 'Confirmada / Emitida'].includes(String(v || ''));
}
export function travelStatusClass(v) {
  v = travelStatusNormalized(v);
  return v === 'Emitida' ? 'ok' : v === 'Confirmada' ? 'confirmed' : v === 'Em espera' ? 'wait' : 'pending';
}
export function roomCapacity(type) {
  return { SINGLE: 1, TWIN: 2, TRIPLE: 3 }[String(type || '').toUpperCase()] || 1;
}
export function accommodationRooms(a) {
  const raw = Array.isArray(a?.rooms) ? a.rooms : Array.isArray(a?.roomRows) ? a.roomRows : [];
  return raw.map((r, i) => ({
    id: String(r.id || `room_${i + 1}`),
    type: ['SINGLE', 'TWIN', 'TRIPLE'].includes(String(r.type || '').toUpperCase())
      ? String(r.type).toUpperCase()
      : 'SINGLE',
    label: String(r.label || r.room || `Quarto ${i + 1}`),
    workerIds: unique((r.workerIds || [r.workerId]).filter(Boolean)),
    ...(r.price !== undefined && r.price !== '' ? { price: Number(r.price) || 0 } : {}),
    ...(r.dates && typeof r.dates === 'object' ? { dates: r.dates } : {}),
    ...(r.adjudicated !== undefined ? { adjudicated: Boolean(r.adjudicated) } : {}),
  }));
}
export function accommodationIds(a) {
  return unique([...(a?.workerIds || []), ...accommodationRooms(a).flatMap((r) => r.workerIds || [])]);
}
export function accommodationRoomStats(a) {
  const rooms = accommodationRooms(a),
    assigned = unique(rooms.flatMap((r) => r.workerIds)),
    capacity = rooms.reduce((n, r) => n + roomCapacity(r.type), 0),
    people = accommodationIds(a);
  return {
    rooms,
    assigned,
    capacity,
    people,
    unassigned: people.filter((id) => !assigned.includes(String(id))),
    free: Math.max(0, capacity - assigned.length),
  };
}
export function planningTypeLabel(t) {
  return (
    {
      fair: 'Feira',
      travel: 'Viagem',
      stay: 'Alojamento',
      accommodation: 'Alojamento',
      truck: 'Camião',
      task: 'Tarefa',
      requirement: 'Requisito',
      document: 'Documentação',
      identity: 'Identificação',
      finance: 'Financeiro',
      overlap: 'Sobreposição',
      availability: 'Indisponibilidade',
    }[t] || t
  );
}
export function severityRank(s) {
  return { critical: 0, high: 1, medium: 2, low: 3 }[s] ?? 4;
}
export function alertLabel(s) {
  return { critical: 'Crítico', high: 'Alto', medium: 'Médio', low: 'Baixo' }[s] || s;
}
const alertKey = (...parts) => parts.map((x) => String(x ?? '').replace(/[^a-zA-Z0-9:_-]+/g, '_')).join(':');

// Tarefas e requisitos no mapa mostram a feira entre parênteses: «Pedir planta (Exporiva)».
const withFairName = (title, fairName) => (fairName ? `${title} (${fairName})` : title);

export function planningEvents(d) {
  const ev = [],
    wm = new Map(d.workers.map((x) => [String(x.id), x])),
    fm = new Map(d.fairs.map((x) => [String(x.id), x]));
  for (const f of d.fairs.filter(fairActive)) {
    const meta = [f.city, f.country].filter(Boolean).join(' · '),
      phases = [
        ['ant', 'anticipation', '🔧 Antecipação', f.anticipationStart, f.anticipationEnd],
        ['build', 'build', '🏗️ Montagem', f.buildStart, f.buildEnd],
        ['ev', 'event', '🎯 Feira', f.eventStart, f.eventEnd],
        ['dis', 'dismantle', '📦 Desmontagem', f.dismantleStart, f.dismantleEnd],
      ].filter(([, , , s, e]) => s || e);
    if (phases.length) {
      for (const [k, ph, lbl, s, e] of phases) {
        const st = String(s || e).slice(0, 10),
          en = String(e || s).slice(0, 10);
        ev.push({
          id: k === 'ev' ? `fair:${f.id}` : `fair:${k}:${f.id}`,
          entityId: f.id,
          type: 'fair',
          phase: ph,
          date: st,
          end: en,
          title: `${lbl} · ${f.name || 'Feira'}`,
          fairId: f.id,
          meta,
          severity: 'normal',
        });
      }
    } else {
      const b = fairBounds(f);
      if (b.start)
        ev.push({
          id: `fair:${f.id}`,
          entityId: f.id,
          type: 'fair',
          phase: 'event',
          date: b.start,
          end: b.end,
          title: f.name || 'Feira',
          fairId: f.id,
          meta,
          severity: 'normal',
        });
    }
  }
  for (const t of d.travels) {
    if (t.date) {
      const fairName = fm.get(String(t.fairId))?.name || '';
      const rawType = String(t.type || 'Viagem');
      const isVolta = /volta|regresso|retorno/i.test(rawType);
      const isCar = /carro|rent|carrinha|viatura|aluguer/i.test(rawType);
      const trIcon = isVolta ? '🛬' : isCar ? '🚗' : '✈️';
      const trPhase = isVolta ? 'ret' : isCar ? 'car' : 'out';
      const from = t.origin || t.from || '';
      const to = t.destination || t.to || '';
      const times = [t.time, t.arrivalTime].filter(Boolean).join('→');
      ev.push({
        id: `travel:${t.id}`,
        entityId: t.id,
        type: 'travel',
        phase: trPhase,
        date: t.date,
        end: t.endDate || t.date,
        title: `${trIcon} ${rawType}${fairName ? ` · ${fairName}` : ''}`,
        fairId: t.fairId,
        meta: [times, t.company, from && to ? `${from} → ${to}` : ''].filter(Boolean).join(' · '),
        severity: 'normal',
      });
    }
  }
  for (const t of d.trucks) {
    if (t.date) {
      const fairName = fm.get(String(t.fairId))?.name || '';
      ev.push({
        id: `truck:${t.id}`,
        entityId: t.id,
        type: 'truck',
        date: t.date,
        end: t.date,
        title: `🚛 ${t.company || 'Camião'}${fairName ? ` · ${fairName}` : ''}`,
        fairId: t.fairId,
        meta: [t.time, t.plate, t.driver].filter(Boolean).join(' · '),
        severity: 'normal',
      });
    }
  }
  for (const t of d.tasks) {
    if (t.due && t.state !== 'Concluído')
      ev.push({
        id: `task:${t.id}`,
        entityId: t.id,
        type: 'task',
        date: t.due,
        end: t.due,
        title: withFairName(t.title || 'Tarefa', fm.get(String(t.fairId))?.name),
        fairId: t.fairId,
        meta: t.state || 'Por fazer',
        severity: 'attention',
      });
  }
  for (const r of d.requirements) {
    if (r.due && r.state !== 'Concluído' && r.state !== 'Não aplicável')
      ev.push({
        id: `req:${r.id}`,
        entityId: r.id,
        type: 'requirement',
        date: r.due,
        end: r.due,
        title: withFairName(r.title || 'Requisito', fm.get(String(r.fairId))?.name),
        fairId: r.fairId,
        meta: r.state || 'Por tratar',
        severity: 'attention',
      });
  }
  for (const w of d.workers.filter((x) => !x.archived)) {
    if (w.ccNumber && w.ccExpiry)
      ev.push({
        id: `doc:cc:${w.id}`,
        entityId: w.id,
        type: 'document',
        date: w.ccExpiry,
        end: w.ccExpiry,
        title: `CC · ${w.name}`,
        workerId: w.id,
        meta: 'Validade',
        severity: 'document',
      });
    if (w.passportNumber && w.passportExpiry)
      ev.push({
        id: `doc:pass:${w.id}`,
        entityId: w.id,
        type: 'document',
        date: w.passportExpiry,
        end: w.passportExpiry,
        title: `Passaporte · ${w.name}`,
        workerId: w.id,
        meta: 'Validade',
        severity: 'document',
      });
  }
  for (const x of d.documents) {
    if (x.expiry) {
      const w = wm.get(String(x.workerId));
      ev.push({
        id: `doc:${x.id}`,
        entityId: x.id,
        type: 'document',
        date: x.expiry,
        end: x.expiry,
        title: `${x.type || 'Documento'} · ${w?.name || 'Trabalhador'}`,
        workerId: x.workerId,
        meta: 'Validade',
        severity: 'document',
      });
    }
  }
  for (const x of d.availability || []) {
    if (!x.start) continue;
    const w = wm.get(String(x.workerId));
    ev.push({
      id: `availability:${x.id}`,
      entityId: x.id,
      type: 'availability',
      date: x.start,
      end: x.end || x.start,
      title: `Indisponível · ${w?.name || 'Trabalhador'}`,
      workerId: x.workerId,
      meta: x.reason || x.kind || 'Indisponibilidade',
      severity: 'attention',
    });
  }
  return ev.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

export function planningConflicts(d) {
  const out = [],
    active = d.fairs.filter(fairActive),
    fm = new Map(d.fairs.map((x) => [String(x.id), x])),
    wm = new Map(d.workers.map((x) => [String(x.id), x]));
  const byWorker = new Map();
  for (const t of d.team) {
    if (!t.workerId || !t.fairId) continue;
    const a = byWorker.get(String(t.workerId)) || [];
    a.push(String(t.fairId));
    byWorker.set(String(t.workerId), a);
  }
  for (const [wid, fids] of byWorker) {
    const fs = unique(fids)
      .map((id) => fm.get(String(id)))
      .filter((f) => f && fairActive(f));
    for (let i = 0; i < fs.length; i++)
      for (let j = i + 1; j < fs.length; j++) {
        const a = fairBounds(fs[i]),
          b = fairBounds(fs[j]);
        if (overlaps(a.start, a.end, b.start, b.end))
          out.push({
            id: alertKey('overlap', wid, fs[i].id, fs[j].id),
            type: 'overlap',
            severity: 'critical',
            workerId: wid,
            fairId: fs[i].id,
            title: `${wm.get(wid)?.name || 'Trabalhador'} em duas Feiras`,
            meta: `${fs[i].name} ↔ ${fs[j].name}`,
          });
      }
    const unavailable = (d.availability || []).filter((x) => String(x.workerId) === String(wid) && x.start);
    for (const f of fs) {
      const b = fairBounds(f);
      for (const a of unavailable)
        if (overlaps(b.start, b.end, a.start, a.end || a.start))
          out.push({
            id: alertKey('availability', wid, f.id, a.id),
            type: 'availability',
            severity: 'critical',
            workerId: wid,
            fairId: f.id,
            title: `${wm.get(wid)?.name || 'Trabalhador'} indisponível durante a Feira`,
            meta: `${f.name} · ${fmtDate(a.start)} → ${fmtDate(a.end || a.start)}${a.reason ? ` · ${a.reason}` : ''}`,
          });
    }
  }
  for (const f of active) {
    const b = fairBounds(f),
      end = d0(b.end);
    if (!end) continue;
    const wids = assignmentIds(d.team, f.id);
    for (const wid of wids) {
      const w = wm.get(String(wid));
      if (!w) continue;
      const validCc = w.ccNumber && d0(w.ccExpiry) && d0(w.ccExpiry) >= end,
        validP = w.passportNumber && d0(w.passportExpiry) && d0(w.passportExpiry) >= end;
      if (!validCc && !validP)
        out.push({
          id: alertKey('identity', f.id, wid),
          type: 'identity',
          severity: 'high',
          workerId: wid,
          fairId: f.id,
          title: `Identificação insuficiente · ${w.name}`,
          meta: `Não existe CC/Passaporte válido até ${fmtDate(b.end)} · ${f.name}`,
        });
    }
    const stays = d.stays.filter((x) => String(x.fairId) === String(f.id));
    if (stays.length && wids.length) {
      const covered = new Set(stays.flatMap(accommodationIds));
      for (const wid of wids)
        if (!covered.has(String(wid)))
          out.push({
            id: alertKey('stay', f.id, wid),
            type: 'accommodation',
            severity: 'medium',
            workerId: wid,
            fairId: f.id,
            title: `Alojamento por confirmar · ${wm.get(String(wid))?.name || 'Trabalhador'}`,
            meta: f.name || '',
          });
    }
  }
  return out;
}

export function createOperationalRuntime({ records, api } = {}) {
  const SNAPSHOT_TTL = 30000;
  let at = 0,
    data = null,
    promise = null,
    expiryTimer = 0;
  const clearExpiry = () => {
    if (expiryTimer) {
      clearTimeout(expiryTimer);
      expiryTimer = 0;
    }
  };
  const invalidate = () => {
    clearExpiry();
    at = 0;
    data = null;
    promise = null;
  };
  const armExpiry = () => {
    clearExpiry();
    expiryTimer = setTimeout(() => {
      expiryTimer = 0;
      if (data && Date.now() - at >= SNAPSHOT_TTL) {
        data = null;
        at = 0;
      }
    }, SNAPSHOT_TTL + 50);
  };
  const peekOpsData = (maxAge = SNAPSHOT_TTL) => {
    if (!data) return null;
    if (Date.now() - at < maxAge) return data;
    if (maxAge >= SNAPSHOT_TTL) {
      data = null;
      at = 0;
      clearExpiry();
    }
    return null;
  };
  const loadOpsData = async (force = false) => {
    if (!force) {
      const cached = peekOpsData();
      if (cached) return cached;
      if (promise) return promise;
    }
    const next = api
      ? api('/operations/snapshot').then((r) => ({
          fairs: r.fairs || [],
          projects: r.projects || [],
          workers: r.workers || [],
          team: r.team || [],
          travels: r.travels || [],
          stays: r.stays || [],
          trucks: r.trucks || [],
          tasks: r.tasks || [],
          requirements: r.requirements || [],
          budgets: r.budgets || [],
          costs: r.costs || [],
          documents: r.documents || [],
          availability: r.availability || [],
          alertState: r.alertState || [],
        }))
      : Promise.all([
          records('fair', { archived: 'all' }),
          records('project', { archived: 'all' }),
          records('worker', { archived: 'all' }),
          records('fair_team', { archived: 'all' }),
          records('travel', { archived: 'all' }),
          records('accommodation', { archived: 'all' }),
          records('truck', { archived: 'all' }),
          records('task', { archived: 'all' }),
          records('requirement', { archived: 'all' }),
          records('budget', { archived: 'all' }),
          records('cost', { archived: 'all' }),
          records('document', { archived: 'all' }),
          records('availability', { archived: 'all' }),
          records('alert_state', { archived: 'all' }),
        ]).then(
          ([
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
          ]) => ({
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
          }),
        );
    promise = next;
    try {
      const value = await next;
      data = value;
      at = Date.now();
      armExpiry();
      return value;
    } finally {
      if (promise === next) promise = null;
    }
  };
  return {
    fairBounds,
    fairActive,
    assignmentIds,
    TRAVEL_STATUSES,
    travelStatusNormalized,
    travelStatusDone,
    travelStatusClass,
    roomCapacity,
    accommodationRooms,
    accommodationIds,
    accommodationRoomStats,
    planningTypeLabel,
    severityRank,
    alertLabel,
    planningEvents,
    planningConflicts,
    loadOpsData,
    peekOpsData,
    invalidate,
    dispose: invalidate,
  };
}
