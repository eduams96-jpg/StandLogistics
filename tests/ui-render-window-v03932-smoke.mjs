import assert from 'node:assert/strict';
import { createRenderWindow } from '../public/modules/render-window.js';
import { measureUi, uiPerfSnapshot } from '../public/modules/ui-performance.js';
const rw = createRenderWindow({ size: 80, step: 80 }),
  rows = Array.from({ length: 1000 }, (_, i) => ({ id: i }));
assert.equal(rw.slice(rows, 'a').length, 80);
const rootEl = {};
rw.bind(rootEl, 1000, () => {});
rootEl.onclick({ target: { closest: (sel) => (sel === '[data-window-more]' ? {} : null) } });
assert.equal(rw.slice(rows, 'a').length, 160);
assert.equal(rw.slice(rows, 'b').length, 80);
assert.ok(rw.controlsHtml(1000, { label: 'linhas' }).includes('80</b> de 1000'));
const v = measureUi('test:render', () => 42, { rows: 80, total: 1000 });
assert.equal(v, 42);
assert.ok(uiPerfSnapshot().some((x) => x.label === 'test:render' && x.total === 1000));
// Listas com render progressivo, instrumentação e exportação completa; LRU de 6 páginas; mapas em vez de
// procuras lineares; delegação de eventos: detalhes de desempenho sem efeito visível com os dados dos testes (text-tests.md).
console.log('PASS', JSON.stringify({ initialRows: 80 }));
