import { normalizeTableState, sortRows, tableToolsHtml } from '../public/modules/table-tools.js';
import {
  FAIR_COLUMNS,
  PROJECT_COLUMNS,
  WORKER_COLUMNS,
  fairListTable,
  projectListTable,
  workerListTable,
} from '../public/modules/list-tables.js';
import {
  SUPPLIER_COLUMNS,
  RFQ_COLUMNS,
  INVOICE_COLUMNS,
  supplierTable,
  rfqTable,
  invoiceTable,
} from '../public/modules/procurement-tables.js';
// Ligação nos ecrãs (Feiras, Trabalhadores, Fornecedores, Dinheiro): e2e ui-contracts. CSS: css-bundle-smoke.
const esc = (x) => String(x ?? '');
for (const [key, cols] of [
  ['fairs', FAIR_COLUMNS],
  ['projects', PROJECT_COLUMNS],
  ['workers', WORKER_COLUMNS],
  ['suppliers', SUPPLIER_COLUMNS],
  ['rfq', RFQ_COLUMNS],
  ['invoice', INVOICE_COLUMNS],
]) {
  const state = normalizeTableState(cols, {}, { sortKey: cols[0].id });
  const tools = tableToolsHtml({ tableKey: key, columns: cols, state });
  if (!tools.includes('data-table-sort') || !tools.includes('data-view-save'))
    throw new Error('tools missing ' + key);
  if (!cols.some((c) => c.id === 'actions' && c.configurable === false))
    throw new Error('fixed actions missing ' + key);
}
const fairState = normalizeTableState(FAIR_COLUMNS, {
  visible: ['fair', 'state', 'actions'],
  sortKey: 'fair',
});
const fair = fairListTable(
  [{ id: 'f1', name: 'Expo', city: 'Porto', country: 'PT', state: 'Em curso', eventStart: '2026-10-01' }],
  {
    esc,
    fmtDate: esc,
    fairBounds: (x) => ({ start: x.eventStart, end: x.eventStart }),
    fairActive: () => true,
    state: fairState,
    canEdit: true,
    selected: new Set(['f1']),
  },
);
if (!fair.includes('data-bulk-select="f1"') || !fair.includes('data-open-fair="f1"'))
  throw new Error('fair configurable table failed');
const projectState = normalizeTableState(PROJECT_COLUMNS, {}, { sortKey: 'project' });
if (
  !projectListTable([{ id: 'p1', projectName: 'Stand A', fairId: 'f1' }], {
    esc,
    fairMap: new Map([['f1', { name: 'Expo' }]]),
    state: projectState,
    canEdit: true,
  }).includes('data-project-edit="p1"')
)
  throw new Error('project configurable table failed');
const workerState = normalizeTableState(WORKER_COLUMNS, {}, { sortKey: 'worker' });
if (
  !workerListTable([{ id: 'w1', name: 'Ana', _overall: 'ok', _cc: { label: 'OK' }, _pp: { label: 'OK' } }], {
    esc,
    fmtDate: esc,
    state: workerState,
    canEdit: true,
  }).includes('data-worker-profile="w1"')
)
  throw new Error('worker configurable table failed');
const supplierState = normalizeTableState(SUPPLIER_COLUMNS, {}, { sortKey: 'supplier' });
const supplier = supplierTable(
  [{ id: 's1', name: 'Hotel X', categories: ['Hotel'], _uses: 3, _spent: 900, rating: 4 }],
  { esc, euro: (x) => `${x}€`, state: supplierState, canEdit: true, selected: new Set(['s1']) },
);
if (!supplier.includes('data-bulk-select="s1"') || !supplier.includes('data-sup-profile="s1"'))
  throw new Error('supplier table failed');
const rfqState = normalizeTableState(RFQ_COLUMNS, {}, { sortKey: 'due' });
if (
  !rfqTable([{ id: 'r1', service: 'Hotel', fairId: 'f1', supplierIds: ['s1'], status: 'Aberto' }], {
    esc,
    euro: (x) => `${x}€`,
    fmtDate: esc,
    fairMap: new Map([['f1', { name: 'Expo' }]]),
    supplierMap: new Map([['s1', { name: 'Hotel X' }]]),
    state: rfqState,
    canEdit: true,
  }).includes('data-rfq-compare="r1"')
)
  throw new Error('rfq table failed');
const invState = normalizeTableState(INVOICE_COLUMNS, {}, { sortKey: 'due' });
if (
  !invoiceTable(
    [{ id: 'i1', number: 'FT1', amount: 100, status: 'Recebida', fairId: 'f1', supplierId: 's1' }],
    {
      esc,
      euro: (x) => `${x}€`,
      fmtDate: esc,
      fairMap: new Map([['f1', { name: 'Expo' }]]),
      supplierMap: new Map([['s1', { name: 'Hotel X' }]]),
      costMap: new Map(),
      state: invState,
      canEdit: true,
    },
  ).includes('data-inv-edit="i1"')
)
  throw new Error('invoice table failed');
const sorted = sortRows(
  [
    { name: 'B', n: 2 },
    { name: 'A', n: 9 },
  ],
  { sortKey: 'n', sortDir: 'desc' },
  { n: (x) => x.n },
);
if (sorted[0].n !== 9) throw new Error('sort regression');
console.log(
  'PASS',
  JSON.stringify({
    coreTables: true,
    suppliers: true,
    procurement: true,
    savedViews: true,
    bulkSuppliers: true,
  }),
);
