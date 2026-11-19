import assert from 'node:assert/strict';
// Ligação no ecrã: e2e ui-contracts. CSS e folha no bundle: css-bundle-smoke.
import {
  selectTodayFairCards,
  planningFilterContext,
  planningFilterContextHtml,
} from '../public/modules/review-polish.js';
const esc = (s) => String(s ?? '');
const fairs = [
  { fairId: 'r1', name: 'Pronta amanhã', readiness: 'ready', days: 1 },
  { fairId: 'c1', name: 'Crítica depois', readiness: 'critical', days: 10 },
  { fairId: 'a1', name: 'Atenção hoje', readiness: 'attention', days: 0 },
  { fairId: 'r2', name: 'Pronta hoje', readiness: 'ready', days: 0 },
  { fairId: 'r3', name: 'Pronta sem data', readiness: 'ready', days: null },
];
const selected = selectTodayFairCards(fairs, 3);
assert.deepEqual(
  selected.selected.map((x) => x.fairId),
  ['c1', 'a1', 'r2'],
);
assert.equal(selected.hiddenReady, 2);
const fm = new Map([['f1', { name: 'Lisboa Expo' }]]),
  ctx = planningFilterContext({
    filters: { q: 'voo', fair: 'f1', type: 'travel', window: '7' },
    visible: 4,
    total: 22,
    fairMap: fm,
  });
assert.equal(ctx.chips.length, 4);
const html = planningFilterContextHtml(ctx, { esc });
assert.match(html, /Feira: Lisboa Expo/);
assert.match(html, /data-clear-plan-filter="window"/);
console.log(
  'PASS',
  JSON.stringify({
    todayRiskFirst: true,
    fairEmptyCardsCondensed: true,
    planningFilterChips: true,
    schemaChanged: false,
  }),
);
