// "Fotografia" de uma base de dados para comparar antes/depois de uma migração.
// Só contagens, ids e totais — nunca nomes ou textos.
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

export function snapshot(dbFile) {
  const db = new DatabaseSync(path.toNamespacedPath(dbFile), { readOnly: true });
  try {
    const counts = {};
    const ids = [];
    const invalidJson = [];
    const costsByFair = {};
    let rooms = 0;
    let passengers = 0;
    for (const row of db.prepare('SELECT type, id, fair_id, payload FROM records').iterate()) {
      const key = `${row.type}/${row.id}`;
      counts[row.type] = (counts[row.type] || 0) + 1;
      ids.push(key);
      let p;
      try {
        p = JSON.parse(row.payload);
      } catch {
        invalidJson.push(key);
        continue;
      }
      if (row.type === 'cost') {
        const fair = String(p.fairId || row.fair_id || '—');
        const rubric = String(p.category || '—');
        costsByFair[fair] ??= {};
        costsByFair[fair][rubric] = round((costsByFair[fair][rubric] || 0) + (Number(p.amount) || 0));
      }
      if (row.type === 'accommodation') rooms += Array.isArray(p.rooms) ? p.rooms.length : 0;
      if (row.type === 'travel') passengers += Array.isArray(p.workerIds) ? p.workerIds.length : 0;
    }
    const attachments = db.prepare('SELECT count(*) AS n FROM attachments').get().n;
    return { counts, ids: ids.sort(), invalidJson, costsByFair, rooms, passengers, attachments };
  } finally {
    db.close();
  }
}

const round = (n) => Math.round(n * 100) / 100;

// Expectativas (tools/migration-expectations.json): [{ type, rule }] com rule
// "removed" (registos desse tipo podem desaparecer) ou "totals" (totais de custos podem mudar).
export function compare(before, after, expectations = []) {
  const allows = (type, rule) => expectations.some((e) => e.type === type && e.rule === rule);
  const problems = [];
  const afterIds = new Set(after.ids);
  for (const id of before.ids) {
    if (!afterIds.has(id) && !allows(id.split('/')[0], 'removed')) problems.push(`Registo em falta: ${id}`);
  }
  for (const id of after.invalidJson) problems.push(`JSON inválido: ${id}`);
  if (!allows('cost', 'totals')) {
    const fairs = new Set([...Object.keys(before.costsByFair), ...Object.keys(after.costsByFair)]);
    for (const fair of fairs) {
      const b = before.costsByFair[fair] || {};
      const a = after.costsByFair[fair] || {};
      for (const rubric of new Set([...Object.keys(b), ...Object.keys(a)])) {
        if ((b[rubric] || 0) !== (a[rubric] || 0)) {
          problems.push(`Total de custos alterado: ${fair}/${rubric} ${b[rubric] || 0} → ${a[rubric] || 0}`);
        }
      }
    }
  }
  return problems;
}
