import { n, date } from './record-helpers.mjs';
import { listRecords } from './db.mjs';
import { uniq, money } from './operations-helpers.mjs';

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
