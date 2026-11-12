import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildUnifiedCapaModel,
  saveDirectRubricAmount,
  syncEntityAdjudicationCost,
  exportFairCapaAndCostsCsv,
  openFairCapaAndCostsPrint,
  openFairsCostComparisonModal
} from '../public/modules/fair-quality-impact.js';

const root = path.resolve(import.meta.dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

// 1. Unified Capa Model (19 standard items + custom tasks/requirements + handledBy + due)
const fair = { id: 'f_v047', name: 'Anuga 2027', removedCapaIds: ['electric_order'] };
const tasks = [{ id: 't1', fairId: 'f_v047', title: 'Encomendar alcatifa especial', state: 'Em curso', handledBy: 'Cliente', due: '2026-10-20', group: '3. Requisições Técnicas & Serviços' }];
const reqs = [{ id: 'r1', fairId: 'f_v047', title: 'Seguro de Responsabilidade Civil', state: 'Concluído', handledBy: 'Nós', due: '2026-10-15' }];
const capa = buildUnifiedCapaModel(fair, tasks, reqs);
assert.ok(!capa.some(x => x.qiCapaId === 'electric_order'), 'Removed standard capa item must be excluded');
assert.ok(capa.some(x => x.label === 'Encomendar alcatifa especial' && x.handledBy === 'Cliente'), 'Custom task with handledBy Cliente must appear in unified Capa');
assert.ok(capa.some(x => x.label === 'Seguro de Responsabilidade Civil' && x.state === 'Concluído'), 'Completed requirement must appear as Concluído in unified Capa');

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
  api: mockApi
});
// v0.48: a truck adjudication also completes the Capa item, so only the cost calls are checked here
calls.splice(0, calls.length, ...calls.filter(c => c.url.startsWith('/records/cost')));
assert.equal(calls.length, 1);
assert.equal(calls[0].opts.method, 'POST');
assert.equal(calls[0].opts.json.category, 'Camiões');
assert.equal(calls[0].opts.json.costStage, 'Adjudicado');
assert.equal(calls[0].opts.json.linkedEntityType, 'truck');
assert.equal(calls[0].opts.json.linkedEntityId, 'tr_1');

// 3. Automations include 'Trata: Nós/Cliente' and ignore 'Não aplicável'
const autoCode = read('app/automations.mjs');
assert.ok(autoCode.includes('Trata: ${t.handledBy}'), 'Automations must include Quem Trata in alert descriptions');
assert.ok(autoCode.includes("['Concluído','Não aplicável'].includes(x.state)"), 'Automations must ignore Não aplicável tasks');

// 4. Verify UI & Desktop enhancements
const fairUi = read('public/modules/fair-project-ui.js');
const finUi = read('public/modules/finance-ui.js');
const teamUi = read('public/modules/planning-team-ui.js');
const mainCjs = read('desktop/main.cjs');

assert.ok(fairUi.includes('id="fairNotesBtn"'), 'Fair detail must include Notes button');
assert.ok(fairUi.includes('id="fairExportCostsBtn"'), 'Fair detail must include Export Costs Excel button');
assert.ok(fairUi.includes('id="fairPrintCostsBtn"'), 'Fair detail must include Print Costs button');
assert.ok(finUi.includes('id="finCompareFairsBtn"'), 'Finance page must include Multi-Fair Comparison button');
// v0.50: "Horas Subcontratados" saiu da Equipa (fica nas Presenças da Feira)
assert.ok(teamUi.includes('id="teamNewWorkerBtn"') && !teamUi.includes('id="teamSubcontractorsBtn"'), 'Team tab must include New Worker and no Subcontractors button');
assert.ok(mainCjs.includes('syncWindowsShortcuts'), 'Desktop main.cjs must auto-heal Windows shortcut icons');
assert.equal(typeof exportFairCapaAndCostsCsv, 'function');
assert.equal(typeof openFairCapaAndCostsPrint, 'function');
assert.equal(typeof openFairsCostComparisonModal, 'function');
assert.equal(typeof saveDirectRubricAmount, 'function');

console.log('PASS ux-review-v047-smoke');
