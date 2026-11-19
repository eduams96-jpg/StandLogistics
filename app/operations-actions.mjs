import { listRecords, getRecord, upsertRecord, deleteRecord } from './db.mjs';
import { uniq } from './operations-helpers.mjs';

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
