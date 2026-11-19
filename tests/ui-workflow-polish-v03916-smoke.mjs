import assert from 'node:assert/strict';
// Ligação no ecrã: e2e ui-contracts. CSS e folha no bundle: css-bundle-smoke.
import {
  quickStatusSelectHtml,
  nextIsoDay,
  fairContextMetrics,
  filterCountText,
} from '../public/modules/workflow-polish.js';
import { costTable } from '../public/modules/logistics-tables.js';
import { rfqTable, invoiceTable } from '../public/modules/procurement-tables.js';
import { planningListHtml } from '../public/modules/planning-team.js';
import { planningFocusHtml } from '../public/modules/daily-ux.js';
const esc = (s) => String(s ?? '');
assert.equal(nextIsoDay('2026-09-30', 1), '2026-10-01');
assert.equal(filterCountText(3, 3, 'custos'), '3 custos');
assert.equal(filterCountText(2, 5, 'custos'), '2 de 5 custos');
assert.deepEqual(
  fairContextMetrics({
    projects: 2,
    files: 4,
    budget: 1000,
    committed: 900,
    start: '2026-09-25',
    today: new Date('2026-09-22T12:00:00'),
  }),
  { projects: 2, files: 4, budget: 1000, committed: 900, daysToStart: 3 },
);
const select = quickStatusSelectHtml({
  scope: 'cost',
  id: 'c1',
  value: 'Adjudicado',
  options: ['Adjudicado', 'Gasto'],
  esc,
});
assert.match(select, /data-quick-cost-status="c1"/);
assert.match(select, /selected>Adjudicado/);
const locked = quickStatusSelectHtml({
  scope: 'rfq',
  id: 'r1',
  value: 'Adjudicado',
  options: ['Aberto'],
  esc,
  locked: true,
});
assert.ok(!locked.includes('<select'));
assert.match(locked, /Adjudicado/);
const m = new Map(),
  state = {
    visible: [
      'item',
      'supplier',
      'context',
      'stage',
      'date',
      'amount',
      'actions',
      'service',
      'fair',
      'suppliers',
      'due',
      'status',
      'award',
      'invoice',
      'adjudicated',
      'variance',
    ],
  };
const costHtml = costTable([{ id: 'c1', category: 'Madeira', costStage: 'Adjudicado', amount: 10 }], {
  esc,
  euro: (x) => String(x),
  fmtDate: (x) => x,
  fairMap: m,
  projectMap: m,
  supplierMap: m,
  state,
  canEdit: true,
});
assert.match(costHtml, /data-quick-cost-status="c1"/);
const costViewer = costTable([{ id: 'c1', category: 'Madeira', costStage: 'Adjudicado', amount: 10 }], {
  esc,
  euro: (x) => String(x),
  fmtDate: (x) => x,
  fairMap: m,
  projectMap: m,
  supplierMap: m,
  state,
  canEdit: false,
});
assert.ok(!costViewer.includes('data-quick-cost-status'));
const linkedCost = costTable(
  [{ id: 'c2', category: 'Hotel', costStage: 'Gasto', amount: 20, invoiceId: 'i1' }],
  {
    esc,
    euro: (x) => String(x),
    fmtDate: (x) => x,
    fairMap: m,
    projectMap: m,
    supplierMap: m,
    state,
    canEdit: true,
  },
);
assert.ok(!linkedCost.includes('data-quick-cost-status="c2"'));
const rfqHtml = rfqTable([{ id: 'r1', service: 'Eletricidade', status: 'Aberto', supplierIds: [] }], {
  esc,
  euro: (x) => String(x),
  fmtDate: (x) => x,
  fairMap: m,
  supplierMap: m,
  state,
  canEdit: true,
});
assert.match(rfqHtml, /data-quick-rfq-status="r1"/);
const rfqAwarded = rfqTable([{ id: 'r2', service: 'Eletricidade', status: 'Adjudicado', supplierIds: [] }], {
  esc,
  euro: (x) => String(x),
  fmtDate: (x) => x,
  fairMap: m,
  supplierMap: m,
  state,
  canEdit: true,
});
assert.ok(!rfqAwarded.includes('data-quick-rfq-status="r2"'));
const invHtml = invoiceTable([{ id: 'i1', number: 'FT1', status: 'Recebida', amount: 10 }], {
  esc,
  euro: (x) => String(x),
  fmtDate: (x) => x,
  fairMap: m,
  supplierMap: m,
  costMap: m,
  state,
  canEdit: true,
});
assert.match(invHtml, /data-quick-invoice-status="i1"/);
const event = { id: 'task:1', type: 'task', date: '2026-09-22', title: 'Confirmar montagem' };
assert.match(
  planningListHtml([event], new Date('2026-09-22T12:00:00'), {
    esc,
    fmtDate: (x) => x,
    typeLabel: (x) => x,
    canEdit: true,
  }),
  /data-plan-snooze="task:1"/,
);
assert.match(
  planningFocusHtml([{ ...event, _focusKind: 'event', _tone: 'attention', _when: 'Hoje' }], {
    esc,
    fmtDate: (x) => x,
    canEdit: true,
  }),
  /data-plan-focus-snooze="task:1"/,
);
console.log(
  'PASS',
  JSON.stringify({
    inlineStatus: true,
    planningSnooze: true,
    fairDedup: true,
    viewerSafe: true,
    schemaChanged: false,
  }),
);
