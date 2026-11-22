function toMs(d) {
  const s = String(d || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return new Date(`${s}T00:00:00Z`).getTime();
}

function fairWindow(f) {
  const start = toMs(f.buildStart || f.eventStart);
  const end = toMs(f.dismantleEnd || f.dismantleStart || f.eventEnd || f.eventStart);
  if (!start || !end) return null;
  return { start, end };
}

function overlaps(a, b) {
  return a && b && a.start <= b.end && b.start <= a.end;
}

function normPlate(p) {
  return String(p || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Deteta conflitos de sobreposição de colaboradores e matrículas de camiões entre feiras ativas.
 */
export function detectConflicts({ fairs = [], team = [], trucks = [] }) {
  const done = new Set(['Concluída', 'Concluído', 'Fechada', 'Cancelada']);
  const activeFairs = fairs.filter((f) => !f.archived && !f.isClosed && !done.has(f.state));
  const windows = new Map();
  const fairById = new Map();
  for (const f of activeFairs) {
    const w = fairWindow(f);
    if (w) {
      windows.set(f.id, w);
      fairById.set(f.id, f);
    }
  }

  const conflicts = [];

  // 1. Worker overlaps
  const byWorker = new Map();
  for (const t of team) {
    if (t.archived || !windows.has(t.fairId)) continue;
    const key = t.workerId || String(t.workerName || '').trim().toLowerCase();
    if (!key) continue;
    if (!byWorker.has(key)) byWorker.set(key, []);
    byWorker.get(key).push(t);
  }
  for (const rows of byWorker.values()) {
    const uniqueByFair = [...new Map(rows.map((r) => [r.fairId, r])).values()];
    for (let i = 0; i < uniqueByFair.length; i++) {
      for (let j = i + 1; j < uniqueByFair.length; j++) {
        const a = uniqueByFair[i];
        const b = uniqueByFair[j];
        if (overlaps(windows.get(a.fairId), windows.get(b.fairId))) {
          conflicts.push({
            kind: 'worker',
            label: a.workerName || b.workerName || 'Colaborador',
            fairA: fairById.get(a.fairId),
            fairB: fairById.get(b.fairId),
          });
        }
      }
    }
  }

  // 2. Truck plate overlaps
  const byPlate = new Map();
  for (const tr of trucks) {
    if (tr.archived || !windows.has(tr.fairId)) continue;
    const key = normPlate(tr.plate);
    if (!key) continue;
    if (!byPlate.has(key)) byPlate.set(key, []);
    byPlate.get(key).push(tr);
  }
  for (const rows of byPlate.values()) {
    const uniqueByFair = [...new Map(rows.map((r) => [r.fairId, r])).values()];
    for (let i = 0; i < uniqueByFair.length; i++) {
      for (let j = i + 1; j < uniqueByFair.length; j++) {
        const a = uniqueByFair[i];
        const b = uniqueByFair[j];
        if (overlaps(windows.get(a.fairId), windows.get(b.fairId))) {
          conflicts.push({
            kind: 'truck',
            label: a.plate || b.plate,
            fairA: fairById.get(a.fairId),
            fairB: fairById.get(b.fairId),
          });
        }
      }
    }
  }

  return conflicts;
}
