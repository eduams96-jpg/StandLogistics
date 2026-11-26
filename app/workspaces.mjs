import { db, listRecords, getRecord } from './db.mjs';

const all = (type) => listRecords(type, { archived: 'all' });
const mainConfig = () => all('app_config').find((x) => String(x.id) === 'main') || null;
const pick = (x, keys) => {
  const out = {};
  for (const k of keys) if (x?.[k] !== undefined) out[k] = x[k];
  return out;
};
const workerListRef = (x) =>
  pick(x, [
    'id',
    'name',
    'role',
    'phone',
    'email',
    'workerType',
    'company',
    'archived',
    'ccNumber',
    'ccExpiry',
    'passportNumber',
    'passportExpiry',
    'skills',
    'certifications',
  ]);
const workerNameRef = (x) => pick(x, ['id', 'name', 'archived']);
const supplierListRef = (x) =>
  pick(x, [
    'id',
    'name',
    'categories',
    'contact',
    'contacts',
    'phone',
    'email',
    'rating',
    'preferred',
    'archived',
  ]);
const supplierNameRef = (x) => pick(x, ['id', 'name', 'archived']);
const fairListRef = (x) => pick(x, ['id', 'name', 'eventStart', 'eventEnd', 'state', 'isClosed', 'archived']);
const fairOpsRef = (x) =>
  pick(x, [
    'id',
    'name',
    'city',
    'country',
    'venue',
    'state',
    'isClosed',
    'archived',
    'anticipationStart',
    'anticipationEnd',
    'buildStart',
    'buildEnd',
    'eventStart',
    'eventEnd',
    'dismantleStart',
    'dismantleEnd',
    'staffingNeeds',
  ]);
const projectRef = (x) =>
  pick(x, ['id', 'fairId', 'projectName', 'name', 'client', 'hall', 'stand', 'archived']);
const teamRef = (x) => pick(x, ['id', 'fairId', 'workerId', 'role', 'archived']);
const travelRef = (x) =>
  pick(x, [
    'id',
    'fairId',
    'projectId',
    'workerId',
    'workerIds',
    'supplierId',
    'type',
    'date',
    'time',
    'endDate',
    'company',
    'ref',
    'from',
    'to',
    'passengerStatus',
    'archived',
  ]);
const documentRef = (x) => pick(x, ['id', 'workerId', 'type', 'expiry', 'state', 'file', 'archived']);

export function workersWorkspace() {
  const workers = all('worker').map(workerListRef),
    fairs = all('fair').map(fairListRef),
    fairMap = new Map(fairs.map((x) => [String(x.id), x])),
    byWorker = new Map(),
    today = new Date().toISOString().slice(0, 10);
  for (const t of all('fair_team')) {
    const key = String(t.workerId || '');
    if (!key || t.archived) continue;
    if (!byWorker.has(key)) byWorker.set(key, []);
    byWorker.get(key).push(String(t.fairId || ''));
  }
  for (const w of workers) {
    const next = (byWorker.get(String(w.id)) || [])
      .map((id) => fairMap.get(id))
      .filter(
        (f) =>
          f &&
          !f.archived &&
          !f.isClosed &&
          !['Concluída', 'Concluído', 'Fechada', 'Cancelada'].includes(f.state) &&
          (!f.eventEnd || f.eventEnd >= today),
      )
      .sort((a, b) => String(a.eventStart || '').localeCompare(String(b.eventStart || '')))[0];
    w.nextFair = next ? pick(next, ['id', 'name', 'eventStart']) : null;
  }
  return { workers };
}

export function workerProfileWorkspace(workerId) {
  const worker = getRecord('worker', workerId);
  if (!worker) throw new Error('worker_not_found');
  const team = listRecords('fair_team', { workerId, archived: 'all' }).map(teamRef),
    fairIds = new Set(team.map((x) => String(x.fairId || '')).filter(Boolean));
  const fairs = all('fair')
    .filter((x) => fairIds.has(String(x.id)))
    .map(fairListRef);
  const travels = all('travel')
    .filter((t) => (t.workerIds || [t.workerId]).filter(Boolean).map(String).includes(String(workerId)))
    .map(travelRef);
  const documents = listRecords('document', { workerId, archived: 'all' }).map(documentRef);
  return { worker, team, fairs, travels, documents };
}

export function suppliersWorkspace() {
  const suppliers = all('supplier').map(supplierListRef),
    stats = {};
  for (const s of suppliers) stats[String(s.id)] = { uses: 0, spent: 0 };
  for (const c of all('cost').filter((x) => !x.archived)) {
    const x = stats[String(c.supplierId || '')];
    if (x) {
      x.uses++;
      if (c.costStage !== 'Adjudicado') x.spent += Number(c.amount || 0);
    }
  }
  for (const type of ['travel', 'accommodation', 'truck'])
    for (const row of all(type).filter((x) => !x.archived)) {
      const x = stats[String(row.supplierId || '')];
      if (x) x.uses++;
    }
  return { suppliers, stats };
}

export function supplierProfileWorkspace(supplierId) {
  const supplier = getRecord('supplier', supplierId);
  if (!supplier) throw new Error('supplier_not_found');
  const costs = listRecords('cost', { supplierId, archived: 'all' }).filter((x) => !x.archived),
    travel = listRecords('travel', { supplierId, archived: 'all' }).filter((x) => !x.archived),
    stays = listRecords('accommodation', { supplierId, archived: 'all' }).filter((x) => !x.archived),
    trucks = listRecords('truck', { supplierId, archived: 'all' }).filter((x) => !x.archived),
    fairs = all('fair'),
    fairMap = new Map(fairs.map((x) => [String(x.id), x])),
    quoteHistory = [];
  let spent = 0,
    adjudicated = 0;
  for (const c of costs) {
    if (c.costStage === 'Adjudicado') adjudicated += Number(c.amount || 0);
    else spent += Number(c.amount || 0);
  }
  for (const r of all('rfq').filter((x) => !x.archived)) {
    const q = r.quotes?.[String(supplierId)] || r.quotes?.[supplierId];
    if (!q || !Number(q.amount || 0)) continue;
    quoteHistory.push({
      kind: 'quote',
      supplierId: String(supplierId),
      supplierName: supplier.name || 'Fornecedor',
      fairId: r.fairId || '',
      fairName: fairMap.get(String(r.fairId))?.name || '',
      date: q.receivedAt || r.createdAt || '',
      service: r.service || '',
      amount: Math.round(Number(q.amount || 0) * 100) / 100,
      leadDays: Number(q.leadDays || 0),
      status: q.status || 'Recebida',
      awarded: String(r.awardedSupplierId || '') === String(supplierId),
    });
  }
  quoteHistory.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return {
    supplier,
    summary: { spent, adjudicated, operationCount: travel.length + stays.length + trucks.length },
    recentCosts: costs
      .slice(0, 15)
      .map((c) =>
        pick(c, ['id', 'category', 'description', 'amount', 'costStage', 'date', 'fairId', 'projectId']),
      ),
    quoteHistory: quoteHistory.slice(0, 50),
  };
}

export function capacityWorkspace() {
  return {
    fairs: all('fair').map(fairOpsRef),
    workers: all('worker').map(workerListRef),
    team: all('fair_team').map(teamRef),
    availability: all('availability').map((x) =>
      pick(x, [
        'id',
        'workerId',
        'start',
        'end',
        'startDate',
        'endDate',
        'dateStart',
        'dateEnd',
        'from',
        'to',
        'reason',
        'type',
        'kind',
        'archived',
      ]),
    ),
  };
}

export function financeWorkspace() {
  const budgets = all('budget')
      .filter((x) => !x.archived)
      .map((x) => pick(x, ['id', 'fairId', 'projectId', 'category', 'amount', 'archived'])),
    costs = all('cost')
      .filter((x) => !x.archived)
      .map((x) =>
        pick(x, [
          'id',
          'fairId',
          'projectId',
          'supplierId',
          'category',
          'description',
          'vendor',
          'amount',
          'costStage',
          'date',
          'invoiceId',
          'invoiceNumber',
          'rfqId',
          'archived',
        ]),
      );
  return {
    budgets,
    costs,
    fairs: all('fair').map(fairListRef),
    projects: all('project').map(projectRef),
    suppliers: all('supplier').map(supplierNameRef),
  };
}

export function travelWorkspace() {
  return {
    travel: all('travel').map(travelRef),
    fairs: all('fair').map(fairListRef),
    workers: all('worker').map(workerNameRef),
    projects: all('project').map(projectRef),
  };
}

export function communicationsWorkspace() {
  const fairComm = (x) =>
    pick(x, [
      'id',
      'name',
      'city',
      'country',
      'buildStart',
      'eventStart',
      'dismantleEnd',
      'eventEnd',
      'isClosed',
      'state',
    ]);
  const workerComm = (x) => pick(x, ['id', 'name', 'phone', 'email', 'archived']);
  const supplierComm = (x) => pick(x, ['id', 'name', 'contacts', 'phone', 'email', 'archived']);
  return {
    fairs: all('fair').map(fairComm),
    workers: all('worker').map(workerComm),
    suppliers: all('supplier').map(supplierComm),
    team: all('fair_team').map(teamRef),
    config: pick(mainConfig(), ['companyName']),
    templates: all('message_template'),
    logs: all('communication_log').map((x) =>
      pick(x, [
        'id',
        'channel',
        'recipientName',
        'to',
        'subject',
        'templateName',
        'docs',
        'createdAt',
        'created_at',
      ]),
    ),
  };
}

export function setupWorkspace() {
  const rows = db
      .prepare(
        `SELECT type,count(*) n FROM records WHERE type IN ('worker','supplier','fair','template') GROUP BY type`,
      )
      .all(),
    counts = { workers: 0, suppliers: 0, fairs: 0, templates: 0 },
    map = { worker: 'workers', supplier: 'suppliers', fair: 'fairs', template: 'templates' };
  for (const row of rows) counts[map[row.type]] = Number(row.n || 0);
  return { config: mainConfig(), counts };
}

export function documentsWorkspace() {
  const attachments = db
    .prepare(
      "SELECT id,worker_id,entity_type,entity_id,category,file_name FROM attachments WHERE archived=0 AND (worker_id IS NOT NULL OR entity_type IN ('worker','document'))",
    )
    .all();
  return {
    workers: all('worker').map((x) =>
      pick(x, ['id', 'name', 'archived', 'ccNumber', 'ccExpiry', 'passportNumber', 'passportExpiry']),
    ),
    documents: all('document')
      .filter((x) => !x.archived)
      .map(documentRef),
    attachments,
  };
}
export function templatesWorkspace() {
  return { templates: all('template') };
}
