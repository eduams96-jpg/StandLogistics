import assert from 'node:assert/strict';
import {
  nightlyBreakdown,
  nightsBetween,
  roomCost,
  hasRates,
  rateFor,
} from '../public/modules/hotel-rates.js';
import {
  QI_CAPA_ITEMS,
  capaTemplateItems,
  setCapaTemplate,
  normalizeCapaTemplate,
} from '../public/modules/capa-tasks.js';
import { buildUnifiedCapaModel, capaGroupsFor } from '../public/modules/fair-page/capa-model.js';
import { personMapRows, travelPersonMapHtml } from '../public/modules/travel-person-map.js';
import { whoClass, normalizeLink } from '../public/modules/fair-page/capa-modal.js';

// v0.92 (feedback blocos B, C, D).

// 1. Tarifa por noite (exemplo Exporiva: TWIN 130 €, SINGLE 65 €, 04/jun → 19/jun = 15 noites).
assert.equal(nightsBetween('2027-06-04', '2027-06-19').length, 15);
assert.deepEqual(nightsBetween('2027-06-05', '2027-06-04'), []);
const rates = { TWIN: 130, SINGLE: 65, tax: 2 };
const twin = {
  type: 'TWIN',
  slots: [
    { workerId: 'a', checkin: '2027-06-04', checkout: '2027-06-19' },
    { workerId: 'b', checkin: '2027-06-04', checkout: '2027-06-10' },
  ],
};
const single = { type: 'SINGLE', slots: [{ workerId: 'c', checkin: '2027-06-04', checkout: '2027-06-19' }] };
assert.deepEqual(roomCost(single, rates), { nights: 15, rate: 65, stay: 975, tax: 30, total: 1005 });
// TWIN: 15 noites × 130; taxa: 6 noites com 2 pessoas + 9 com 1 = 21 × 2 €.
assert.deepEqual(roomCost(twin, rates), { nights: 15, rate: 130, stay: 1950, tax: 42, total: 1992 });
const b = nightlyBreakdown([twin, single], rates);
assert.equal(b.rows.length, 15);
assert.deepEqual(b.rows[0].byType, { SINGLE: 65, TWIN: 130 });
assert.equal(b.totals.total, 1992 + 1005);
assert.equal(rateFor('DOUBLE', rates), 130, 'DOUBLE sem tarifa usa TWIN');
assert.ok(!hasRates({ tax: 2 }));

// 2. Modelo da Capa: renomear, esconder, acrescentar; ordem de quadros/linhas por feira.
setCapaTemplate({
  labels: { misc_client_samples: 'Amostras (recolher)' },
  hidden: ['pass_team_expo'],
  extra: [{ id: 'tpl_seguro', group: 'Vários', label: 'Seguro da mercadoria' }],
});
const items = capaTemplateItems();
assert.equal(items.length, QI_CAPA_ITEMS.length);
assert.ok(!items.some((x) => x.id === 'pass_team_expo'));
assert.equal(items.find((x) => x.id === 'misc_client_samples').label, 'Amostras (recolher)');
const rows = buildUnifiedCapaModel(
  { capaRowOrder: ['tpl_seguro'], capaGroupOrder: ['Vários', 'Documentação'] },
  [
    {
      id: 't1',
      title: 'Amostras dos clientes',
      state: 'Por fazer',
      link: 'https://x.pt',
      subItems: [{ text: 'A', done: true }],
    },
  ],
  [],
);
assert.equal(rows[0].qiCapaId, 'tpl_seguro', 'ordem guardada da feira manda');
const samples = rows.find((r) => r.qiCapaId === 'misc_client_samples');
assert.equal(samples.recordId, 't1', 'tarefa com o nome-padrão antigo continua ligada');
assert.equal(samples.label, 'Amostras (recolher)');
assert.equal(samples.link, 'https://x.pt');
assert.equal(samples.subItems.length, 1);
assert.deepEqual(capaGroupsFor({ capaGroupOrder: ['Vários', 'Documentação'] }, rows).slice(0, 2), [
  'Vários',
  'Documentação',
]);
assert.deepEqual(normalizeCapaTemplate({ extra: [{ id: 'mau', label: 'x' }] }).extra, [], 'ids tpl_ apenas');
setCapaTemplate(null);
assert.equal(capaTemplateItems(), QI_CAPA_ITEMS);
assert.equal(whoClass('Nós'), 'qcp-who-us');
assert.equal(whoClass('Cliente'), 'qcp-who-client');
assert.equal(whoClass('Transitário'), 'qcp-who-other');
assert.equal(normalizeLink('www.exporiva.it'), 'https://www.exporiva.it');
assert.equal(normalizeLink('mailto:a@b.pt'), 'mailto:a@b.pt');

// 3. Viagens › Por pessoa: ida, volta e hotel de cada pessoa da equipa; faltas assinaladas.
const fair = { id: 'f1', name: 'Exporiva' };
const pm = personMapRows({
  fair,
  team: [
    { fairId: 'f1', workerId: 'w1' },
    { fairId: 'f1', workerId: 'w2' },
  ],
  travels: [
    { fairId: 'f1', type: 'Voo Ida', date: '2027-06-03', workerIds: ['w1', 'w2'] },
    { fairId: 'f1', type: 'Voo Volta', date: '2027-06-19', workerIds: ['w1'] },
  ],
  stays: [{ fairId: 'f1', hotel: 'Hotel Riva', rooms: [{ workerIds: ['w1'] }], checkin: '2027-06-03' }],
});
assert.equal(pm.length, 2);
const w2 = pm.find((r) => r.workerId === 'w2');
assert.ok(w2.ida && !w2.volta && !w2.stay);
const html = travelPersonMapHtml({
  fairs: [fair],
  team: [{ fairId: 'f1', workerId: 'w2' }],
  travels: [],
  stays: [],
  workers: [{ id: 'w2', name: '<b>Rui</b>' }],
  esc: (s) => String(s).replace(/</g, '&lt;'),
  fmtDate: (x) => x,
});
assert.ok(html.includes('&lt;b>Rui') && html.includes('Falta'));

console.log('v092-blocos-bcd smoke OK');
