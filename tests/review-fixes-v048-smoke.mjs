import assert from 'node:assert/strict';
import { syncEntityAdjudicationCost } from '../public/modules/money/adjudication.js';
import { completeCapaItem } from '../public/modules/capa-tasks.js';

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
  const r = await syncEntityAdjudicationCost({
    fairId: 'f1',
    rubricKey: 'trucks',
    entityType: 'truck',
    entityId: 't1',
    amount: 0,
    isAdjudicated: true,
    costs: [],
    api,
  });
  assert.equal(r, null);
  assert.equal(calls.length, 0, 'zero-amount adjudication must not write anything');
}
// ...and every adjudication form refuses it before saving
// Os formulários recusam adjudicar sem valor: Nova Deslocação → e2e trip; Viagens → e2e ui-contracts;
// camião → e2e truck-adjudication.

// 4. A truck adjudication completes the Capa item; existing tasks are updated, finished ones kept
{
  const { api, calls } = mockApi();
  await syncEntityAdjudicationCost({
    fairId: 'f1',
    rubricKey: 'trucks',
    entityType: 'truck',
    entityId: 't1',
    vendor: 'TransLousada',
    amount: 2650,
    isAdjudicated: true,
    costs: [],
    api,
  });
  const post = calls.find((c) => c.url === '/records/task' && c.method === 'POST');
  assert.ok(
    calls.some((c) => c.url === '/adjudications/cost' && c.method === 'POST' && c.json.amount === 2650),
  );
  assert.equal(post?.json.qiCapaId, 'truck_contract');
  assert.equal(post?.json.state, 'Concluído');
  assert.equal(post?.json.fairId, 'f1');
}
{
  const { api, calls } = mockApi([
    { id: 'tk1', fairId: 'f1', qiCapaId: 'truck_contract', state: 'Por fazer', due: '2027-09-01' },
  ]);
  await completeCapaItem({ fairId: 'f1', capaId: 'truck_contract', api });
  const patch = calls.find((c) => c.method === 'PATCH');
  assert.equal(patch?.url, '/records/task/tk1');
  assert.equal(patch.json.state, 'Concluído');
  assert.equal(patch.json.due, '2027-09-01', 'existing task fields must be kept');
}
{
  const { api, calls } = mockApi([
    { id: 'tk2', fairId: 'f1', qiCapaId: 'truck_contract', state: 'Não aplicável' },
  ]);
  await completeCapaItem({ fairId: 'f1', capaId: 'truck_contract', api });
  assert.ok(!calls.some((c) => c.method !== 'GET'), "'Não aplicável' must not be overwritten");
}
{
  const { api, calls } = mockApi();
  await syncEntityAdjudicationCost({
    fairId: 'f1',
    rubricKey: 'hotel',
    entityType: 'accommodation',
    entityId: 'a1',
    amount: 900,
    isAdjudicated: true,
    costs: [],
    api,
  });
  assert.ok(!calls.some((c) => c.url.startsWith('/records/task')), 'only truck adjudications touch the Capa');
}

// 5. Alojamento "por adjudicar": coberto pelo modelo fair-status (tests/fair-status-areas-smoke.mjs).

// 2/3. Cabeçalho e ficha cabem em portáteis: regras no bundle → css-bundle-smoke; etiquetas recolhíveis Terreno/Conflitos/Notas → e2e ui-contracts.

console.log('PASS review-fixes-v048-smoke');
