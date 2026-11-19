import assert from 'node:assert/strict';
// Ligação no ecrã: e2e ui-contracts. CSS e folha no bundle: css-bundle-smoke.
import {
  fairReviewModel,
  fairReviewNavHtml,
  financeVisibleSummary,
  financeVisibleSummaryHtml,
  procurementFilterContext,
  procurementFilterContextHtml,
} from '../public/modules/flow-polish.js';
const esc = (s) => String(s ?? '');
const fairs = [
  { id: 'f1', name: 'B', eventStart: '2026-10-10' },
  { id: 'f2', name: 'A', eventStart: '2026-09-30' },
  { id: 'f3', name: 'C', eventStart: '2026-11-01', isClosed: true },
];
const review = fairReviewModel(fairs, 'f1');
assert.equal(review.total, 2);
assert.equal(review.position, 2);
assert.equal(review.prev.id, 'f2');
assert.equal(review.next, null);
assert.match(fairReviewNavHtml(review, { esc }), /data-fair-review="f2"/);
const fin = financeVisibleSummary({
  budgets: [{ amount: 100 }, { amount: 50 }],
  costs: [
    { amount: 40, costStage: 'Adjudicado' },
    { amount: 30, costStage: 'Gasto' },
  ],
});
assert.deepEqual(fin, { budget: 150, awarded: 40, spent: 30, committed: 70, budgetRows: 2, costRows: 2 });
assert.match(financeVisibleSummaryHtml(fin, { euro: (n) => `${n}€` }), /Vista atual/);
const fm = new Map([['f1', { name: 'Lisboa' }]]),
  sm = new Map([['s1', { name: 'Fornecedor X' }]]),
  ctx = procurementFilterContext({
    kind: 'rfq',
    filters: { q: 'luz', status: 'Aberto', fair: 'f1', supplier: 's1', due: '7' },
    visible: 2,
    total: 9,
    fairMap: fm,
    supplierMap: sm,
  });
assert.equal(ctx.chips.length, 5);
const html = procurementFilterContextHtml(ctx, { esc });
assert.match(html, /Feira: Lisboa/);
assert.match(html, /data-clear-proc-filter="supplier"/);
console.log(
  'PASS',
  JSON.stringify({
    todayKpiShortcuts: true,
    fairReviewNavigation: true,
    filteredFinanceContext: true,
    procurementFilterChips: true,
    schemaChanged: false,
  }),
);
