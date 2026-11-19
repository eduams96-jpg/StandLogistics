// Ciclo de vida das páginas: começar uma página limpa e aborta a anterior; dispose aborta a atual.
// As fronteiras do carregamento à vez estão no lazy-boundaries-smoke; a navegação rápida no e2e page-requests.
import assert from 'node:assert/strict';
import { createPageLifecycle, pageErrorHtml } from '../public/modules/runtime-polish.js';

const lifecycle = createPageLifecycle();
let cleaned = 0;
const a = lifecycle.begin('one');
a.onCleanup(() => cleaned++);
assert.equal(a.active(), true);
assert.equal(a.signal.aborted, false);
const b = lifecycle.begin('two');
assert.equal(cleaned, 1);
assert.equal(a.active(), false);
assert.equal(a.signal.aborted, true);
assert.equal(b.active(), true);
lifecycle.dispose();
assert.equal(b.active(), false);
assert.equal(b.signal.aborted, true);
// Página com erro oferece "Tentar novamente" e "Voltar ao Hoje" (antigo ui-foundation-v040).
const errorHtml = pageErrorHtml('Feiras', 'falhou');
assert.match(errorHtml, /data-view-retry/);
assert.match(errorHtml, /data-view-home/);
console.log('PASS', JSON.stringify({ lifecycleCleanup: true }));
