import assert from 'node:assert/strict';
// Ligação no ecrã: e2e ui-contracts. CSS e folha no bundle: css-bundle-smoke.
import {
  procurementFocusModel,
  procurementFocusHtml,
  financeAttentionModel,
  financeAttentionHtml,
  scopedFiltersForFair,
  todayInsightsHtml,
  todayActivityHtml,
} from '../public/modules/execution-polish.js';
const esc = (s) => String(s ?? ''),
  now = new Date('2026-09-22T12:00:00');
const focus = procurementFocusModel({
  now,
  rfqs: [
    { id: 'r1', status: 'Aberto', dueDate: '2026-09-20', supplierIds: [] },
    { id: 'r2', status: 'Aberto', dueDate: '2026-09-22', supplierIds: ['s1'] },
    { id: 'r3', status: 'Adjudicado', dueDate: '2026-09-18', supplierIds: [] },
  ],
  invoices: [
    { id: 'i1', status: 'Recebida', dueDate: '2026-09-20' },
    { id: 'i2', status: 'Validada', dueDate: '' },
    { id: 'i3', status: 'Paga', dueDate: '2026-09-18' },
  ],
});
assert.equal(focus.items.find((x) => x.key === 'rfq-overdue').count, 1);
assert.equal(focus.items.find((x) => x.key === 'rfq-no-suppliers').count, 1);
assert.equal(focus.items.find((x) => x.key === 'invoice-overdue').count, 1);
assert.equal(focus.items.find((x) => x.key === 'invoice-ready').count, 2);
assert.match(procurementFocusHtml(focus, { esc }), /data-proc-focus="rfq-overdue"/);
const fin = financeAttentionModel({
  fairs: [
    { id: 'f1', name: 'Lisboa' },
    { id: 'f2', name: 'Porto' },
  ],
  budgets: [{ fairId: 'f1', amount: 100 }],
  costs: [
    { fairId: 'f1', amount: 130 },
    { fairId: 'f2', amount: 50 },
  ],
});
assert.equal(fin.over.length, 1);
assert.equal(fin.unbudgeted.length, 1);
assert.match(financeAttentionHtml(fin, { esc, euro: (n) => `${n}€` }), /data-fin-risk-fair="f1"/);
assert.deepEqual(scopedFiltersForFair('finance', 'f1'), { finFair: 'f1' });
assert.deepEqual(scopedFiltersForFair('planning', 'f1'), { planFair: 'f1' });
assert.equal(scopedFiltersForFair('procurement', 'f1').rfqFair, 'f1');
assert.match(
  todayInsightsHtml([{ fairId: 'f1', severity: 'high', title: 'Risco', detail: 'Teste' }], { esc }),
  /Inteligência operacional/,
);
assert.match(
  todayActivityHtml([{ action: 'update', entity_type: 'fair', entity_id: 'f1' }], { esc }),
  /Atividade recente/,
);
console.log(
  'PASS',
  JSON.stringify({
    todayProgressive: true,
    procurementFocus: true,
    financeAttention: true,
    fairScopedNavigation: true,
    schemaChanged: false,
  }),
);
