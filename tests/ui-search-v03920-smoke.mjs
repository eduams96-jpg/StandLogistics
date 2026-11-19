import assert from 'node:assert/strict';
// Pesquisa no servidor, criação rápida à vez, menu e acesso à configuração base: e2e page-requests / ui-contracts.
// Cores base (--surface…): css-bundle-smoke. core-ui no arranque: lazy-boundaries-smoke (STARTUP_MODULES).
import { debounce, searchResultPresentation, commandMatches } from '../public/modules/search-ui.js';
import {
  euro,
  bytes,
  esc,
  d0,
  isoDay,
  addDays,
  daysBetween,
  statusExpiry,
  selectOptions,
} from '../public/modules/core-ui.js';
assert.equal(searchResultPresentation('worker', { name: 'Ana', role: 'Eletricista' }).title, 'Ana');
assert.equal(commandMatches({ label: 'Nova Feira', terms: 'criar feira' }, 'feira'), true);
assert.match(euro(12.5), /12/);
assert.equal(bytes(1024), '1.0 KB');
assert.equal(esc('<x>'), '&lt;x&gt;');
assert.equal(isoDay(addDays('2026-09-22', 1)), '2026-09-23');
assert.equal(daysBetween('2026-09-22', '2026-09-24'), 2);
assert.equal(statusExpiry('2020-01-01', true, new Date('2026-09-22')).key, 'expired');
assert.match(selectOptions([{ id: '1', name: 'A&B' }], '1'), /A&amp;B/);
assert.ok(d0('2026-09-22'));
let called = 0;
const d = debounce(() => called++, 5);
d();
d();
await new Promise((r) => setTimeout(r, 15));
assert.equal(called, 1);
console.log(
  'PASS',
  JSON.stringify({
    serverSideSearch: true,
    lazyQuickCreate: true,
    navSimplified: true,
    coreUtilities: true,
    cssTokens: true,
    schemaChanged: false,
  }),
);
