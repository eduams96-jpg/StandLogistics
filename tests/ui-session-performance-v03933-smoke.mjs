import assert from 'node:assert/strict';
import { normalizeSearch, withSearch } from '../public/modules/search-index.js';
import { createRenderWindow } from '../public/modules/render-window.js';
import { measureUi, resetUiPerf, uiPerfSnapshot, uiPerfBudget } from '../public/modules/ui-performance.js';
assert.equal(normalizeSearch('  ÉVORA  MontÁgem '), 'evora montagem');
const row = withSearch({ id: 1 }, 'São João', 'Eletricista', ['Alturas']);
assert.ok(row._search.includes('sao joao') && row._search.includes('alturas'));
resetUiPerf();
for (let i = 0; i < 100; i++) measureUi('budget:table', () => i, { rows: 80 });
assert.equal(uiPerfSnapshot().length, 80);
assert.equal(uiPerfBudget('budget:table', { warn: 1000 }).state, 'ok');
resetUiPerf();
for (let i = 0; i < 4; i++)
  globalThis.__STAND_UI_PERF__.push({ label: 'adaptive:test', ms: 40, at: Date.now() });
const slow = createRenderWindow({ size: 80, step: 80, perfLabel: 'adaptive:test' });
slow.slice(Array(500), 'a');
assert.ok(slow.size < 80 && slow.size >= 40, `slow render did not reduce window: ${slow.size}`);
resetUiPerf();
for (let i = 0; i < 4; i++)
  globalThis.__STAND_UI_PERF__.push({ label: 'adaptive:test', ms: 4, at: Date.now() });
const fast = createRenderWindow({ size: 80, step: 80, perfLabel: 'adaptive:test' });
fast.slice(Array(500), 'a');
assert.ok(fast.size > 80 && fast.size <= 160, `fast render did not grow window: ${fast.size}`);
// Upload em stream: attachment-stream-v03933-smoke; attachment-upload.js à vez: lazy-boundaries-smoke;
// espaço de trabalho de Trabalhadores com nextFair: ui-workspaces-v03930; caches/índices de pesquisa: detalhe (text-tests.md).
console.log(
  'PASS',
  JSON.stringify({ searchIndex: true, perfStore: 80, adaptive: { slow: slow.size, fast: fast.size } }),
);
