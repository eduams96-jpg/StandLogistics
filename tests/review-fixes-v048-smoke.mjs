import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { syncEntityAdjudicationCost, completeCapaItem } from '../public/modules/fair-quality-impact.js';

const root = path.resolve(import.meta.dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

function mockApi(tasks = []) {
  const calls = [];
  const api = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', json: opts.json });
    if (url.startsWith('/records/task?')) return { items: tasks };
    return { item: { id: 'new_1', ...(opts.json || {}) } };
  };
  return { api, calls };
}

// 1. Adjudicating without an amount creates no cost and leaves the Capa untouched
{
  const { api, calls } = mockApi();
  const r = await syncEntityAdjudicationCost({ fairId: 'f1', rubricKey: 'trucks', entityType: 'truck', entityId: 't1', amount: 0, isAdjudicated: true, costs: [], api });
  assert.equal(r, null);
  assert.equal(calls.length, 0, 'zero-amount adjudication must not write anything');
}
// ...and every adjudication form refuses it before saving
const fairUi = read('public/modules/fair-project-ui.js');
const travelUi = read('public/modules/travel-ui.js');
const guard = "==='Adjudicado'&&!(costAmount>0))return toast('Indica o valor (€) para adjudicar e lançar em Custos.')";
assert.equal(fairUi.split("status" + guard).length - 1, 4, 'truck/stay edit + quick truck/stay must require an amount');
// v0.50: a Nova Viagem passou para travel-roundtrip.js, com a mesma regra (v0.51: também hotel e rent-a-car)
assert.ok(read('public/modules/travel-roundtrip.js').includes("if (adj && legs.some(l => l.groups.length) && !(costAmount > 0)) return toast('Indica o valor dos voos (€) para adjudicar e lançar em Custos.');"));
assert.ok(travelUi.includes("commStatus" + guard), 'travel form must require an amount');

// 4. A truck adjudication completes the Capa item; existing tasks are updated, finished ones kept
{
  const { api, calls } = mockApi();
  await syncEntityAdjudicationCost({ fairId: 'f1', rubricKey: 'trucks', entityType: 'truck', entityId: 't1', vendor: 'TransLousada', amount: 2650, isAdjudicated: true, costs: [], api });
  const post = calls.find(c => c.url === '/records/task' && c.method === 'POST');
  assert.ok(calls.some(c => c.url === '/records/cost' && c.method === 'POST' && c.json.amount === 2650));
  assert.equal(post?.json.qiCapaId, 'truck_contract');
  assert.equal(post?.json.state, 'Concluído');
  assert.equal(post?.json.fairId, 'f1');
}
{
  const { api, calls } = mockApi([{ id: 'tk1', fairId: 'f1', qiCapaId: 'truck_contract', state: 'Por fazer', due: '2027-09-01' }]);
  await completeCapaItem({ fairId: 'f1', capaId: 'truck_contract', api });
  const patch = calls.find(c => c.method === 'PATCH');
  assert.equal(patch?.url, '/records/task/tk1');
  assert.equal(patch.json.state, 'Concluído');
  assert.equal(patch.json.due, '2027-09-01', 'existing task fields must be kept');
}
{
  const { api, calls } = mockApi([{ id: 'tk2', fairId: 'f1', qiCapaId: 'truck_contract', state: 'Não aplicável' }]);
  await completeCapaItem({ fairId: 'f1', capaId: 'truck_contract', api });
  assert.ok(!calls.some(c => c.method !== 'GET'), "'Não aplicável' must not be overwritten");
}
{
  const { api, calls } = mockApi();
  await syncEntityAdjudicationCost({ fairId: 'f1', rubricKey: 'hotel', entityType: 'accommodation', entityId: 'a1', amount: 900, isAdjudicated: true, costs: [], api });
  assert.ok(!calls.some(c => c.url.startsWith('/records/task')), 'only truck adjudications touch the Capa');
}
assert.ok(fairUi.includes('capaRows.filter(c=>c.completed).length'), 'Capa counter must use the completed flag');
assert.ok(fairUi.includes("['Capa & Tarefas',capaOpen?'warn':'ok'"), 'Mapa de Controlo must count open Capa items');

// 5. Accommodation is only "Completo" when every stay is adjudicated
assert.ok(fairUi.includes("stayOpen=d.accommodation.filter(a=>a.status!=='Adjudicado').length"));
assert.ok(fairUi.includes("stayOpen?`${stayOpen} por adjudicar`:'Completo'"));

// 2/3. Header and fair page fit laptop widths
const css = read('public/styles.bundle.css');
for (const rule of ['.header-title{flex:0 1 auto;min-width:0}', '.header-actions .btn-label{display:none}', '.fair-detail-head{flex-wrap:wrap}', '.card-head>h4{flex:0 0 auto;white-space:nowrap}', '.row-actions>.btn{flex-shrink:0;white-space:nowrap}']) {
  assert.ok(css.includes(rule), 'missing CSS rule in bundle: ' + rule);
}
const html = read('public/index.html');
for (const label of ['Terreno', 'Conflitos', 'Notas']) assert.ok(html.includes(`<span class="btn-label">${label}</span>`), 'header label must be collapsible: ' + label);

console.log('PASS review-fixes-v048-smoke');
