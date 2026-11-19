import { normalizeTableState, sortRows, tableGrid, tableToolsHtml } from '../public/modules/table-tools.js';
import {
  DOCUMENT_COLUMNS,
  TRAVEL_COLUMNS,
  BUDGET_COLUMNS,
  COST_COLUMNS,
  documentTable,
  travelTable,
} from '../public/modules/logistics-tables.js';
// Ligação nos ecrãs (Documentação, Viagens, Dinheiro): e2e ui-contracts. CSS: css-bundle-smoke.
const state = normalizeTableState(DOCUMENT_COLUMNS, {
  visible: ['worker', 'expiry', 'actions'],
  sortKey: 'expiry',
  sortDir: 'desc',
});
if (!state.visible.includes('actions') || state.sortKey !== 'expiry' || state.sortDir !== 'desc')
  throw new Error('table state normalization failed');
const sorted = sortRows(
  [
    { n: 'B', v: 2 },
    { n: 'A', v: 10 },
  ],
  { sortKey: 'v', sortDir: 'desc' },
  { v: (x) => x.v },
);
if (sorted[0].v !== 10) throw new Error('numeric table sort failed');
if (!tableGrid(DOCUMENT_COLUMNS, state, { select: true }).startsWith('34px '))
  throw new Error('grid selection column missing');
const tools = tableToolsHtml({ tableKey: 'documents', columns: DOCUMENT_COLUMNS, state });
for (const token of ['data-table-sort', 'data-table-column', 'data-view-save', 'data-view-delete'])
  if (!tools.includes(token)) throw new Error('table tools missing ' + token);
const doc = documentTable(
  [
    {
      id: 'd1',
      worker: 'Ana',
      type: 'Formação',
      number: 'X',
      expiry: '2027-01-01',
      virtual: false,
      status: { key: 'ok', label: 'Em dia' },
    },
  ],
  { esc: String, fmtDate: String, state, canEdit: true, selected: new Set(['d1']) },
);
if (!doc.includes('data-bulk-select="d1"') || !doc.includes('data-doc-edit="d1"'))
  throw new Error('document bulk table failed');
const travelState = normalizeTableState(TRAVEL_COLUMNS, {}, { sortKey: 'date' });
const travel = travelTable(
  [
    {
      id: 't1',
      date: '2026-10-01',
      type: 'Voo',
      workerIds: ['w1'],
      passengerStatus: { w1: 'Confirmada' },
      fairId: 'f1',
    },
  ],
  {
    esc: String,
    fmtDate: String,
    fairMap: new Map([['f1', { name: 'Feira' }]]),
    workerMap: new Map([['w1', { name: 'Ana' }]]),
    projectMap: new Map(),
    statusNormalized: (x) => x,
    statusClass: () => 'confirmed',
    state: travelState,
    canEdit: true,
    selected: new Set(),
  },
);
if (!travel.includes('data-bulk-select="t1"') || !travel.includes('Confirmada'))
  throw new Error('travel bulk table failed');
for (const cols of [BUDGET_COLUMNS, COST_COLUMNS])
  if (!cols.some((c) => c.id === 'actions' && c.configurable === false))
    throw new Error('fixed finance action column missing');
console.log(
  'PASS',
  JSON.stringify({ tableViews: true, documents: true, travel: true, finance: true, bulk: true }),
);
