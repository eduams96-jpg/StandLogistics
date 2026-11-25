import assert from 'node:assert/strict';
import {
  buildUnifiedCapaModel,
  exportFairCapaAndCostsCsv,
  openFairCapaAndCostsPrint,
  openFairsCostComparisonModal,
} from '../public/modules/fair-quality-impact.js';
import { saveDirectRubricAmount } from '../public/modules/money/direct-amount.js';
import { syncEntityAdjudicationCost } from '../public/modules/money/adjudication.js';
import { planAdjudicationCost } from '../public/modules/money/adjudication-plan.js';

// 1. Unified Capa Model (19 standard items + custom tasks/requirements + handledBy + due)
const fair = { id: 'f_v047', name: 'Anuga 2027', removedCapaIds: ['electric_order'] };
const tasks = [
  {
    id: 't1',
    fairId: 'f_v047',
    title: 'Encomendar alcatifa especial',
    state: 'Em curso',
    handledBy: 'Cliente',
    due: '2026-10-20',
    group: '3. Requisições Técnicas & Serviços',
  },
];
const reqs = [
  {
    id: 'r1',
    fairId: 'f_v047',
    title: 'Seguro de Responsabilidade Civil',
    state: 'Concluído',
    handledBy: 'Nós',
    due: '2026-10-15',
  },
];
const capa = buildUnifiedCapaModel(fair, tasks, reqs);
assert.ok(!capa.some((x) => x.qiCapaId === 'electric_order'), 'Removed standard capa item must be excluded');
assert.ok(
  capa.some((x) => x.label === 'Encomendar alcatifa especial' && x.handledBy === 'Cliente'),
  'Custom task with handledBy Cliente must appear in unified Capa',
);
assert.ok(
  capa.some((x) => x.label === 'Seguro de Responsabilidade Civil' && x.state === 'Concluído'),
  'Completed requirement must appear as Concluído in unified Capa',
);

// 2. syncEntityAdjudicationCost normalization & deduplication
const calls = [];
const mockApi = async (url, opts) => {
  calls.push({ url, opts });
  return { item: { id: 'cost_new_1' } };
};
await syncEntityAdjudicationCost({
  fairId: 'f_v047',
  rubricKey: 'trucks',
  entityType: 'truck',
  entityId: 'tr_1',
  vendor: 'TransLousada',
  description: 'Transporte Camião TransLousada',
  amount: 2650,
  isAdjudicated: true,
  costs: [],
  api: mockApi,
});
// v0.48: a truck adjudication also completes the Capa item, so only the cost calls are checked here
calls.splice(0, calls.length, ...calls.filter((c) => c.url === '/adjudications/cost'));
assert.equal(calls.length, 1);
assert.equal(calls[0].opts.method, 'POST');
// O servidor aplica este plano (app/linked-costs.mjs): um só custo novo, normalizado.
const plan = planAdjudicationCost(calls[0].opts.json, { costs: [] });
assert.equal(plan.ops.length, 1);
assert.equal(plan.created, true);
assert.equal(plan.ops[0].cost.category, 'Camiões');
assert.equal(plan.ops[0].cost.costStage, 'Adjudicado');
assert.equal(plan.ops[0].cost.linkedEntityType, 'truck');
assert.equal(plan.ops[0].cost.linkedEntityId, 'tr_1');

// 3. Alertas com "Trata:" e sem tarefas "Não aplicável" → automations-alerts-smoke.
// 4. #fairNotesBtn → e2e fair-tabs; Equipa com + Trabalhador e sem subcontratados → e2e ui-contracts;
//    atalhos do Windows com o ícone → desktop-shell-smoke.
assert.equal(typeof exportFairCapaAndCostsCsv, 'function');
assert.equal(typeof openFairCapaAndCostsPrint, 'function');
assert.equal(typeof openFairsCostComparisonModal, 'function');
assert.equal(typeof saveDirectRubricAmount, 'function');

console.log('PASS ux-review-v047-smoke');
