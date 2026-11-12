import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  KANBAN_COLUMNS,
  buildFairKanbanColumns,
  renderFairKanbanHtml
} from '../public/modules/fair-kanban.js';
import {
  cloneProjectWithBudgets,
  buildOfflineBriefcaseHtml
} from '../public/modules/fair-offline-briefcase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// 1. Test Fair Kanban Board
assert.equal(KANBAN_COLUMNS.length, 5, 'Should have 5 operational columns');
const sampleFairs = [
  { id: 'f1', name: 'Cersaie 2026', state: 'Em preparação', buildStart: '2026-09-21', dismantleEnd: '2026-09-25', city: 'Bologna', country: 'IT' },
  { id: 'f2', name: 'Cevisama 2026', state: 'Em Orçamentação', buildStart: '2026-02-24', dismantleEnd: '2026-02-28', city: 'Valencia', country: 'ES' },
  { id: 'f3', name: 'Coverings 2026', state: 'Concluída', isClosed: true, buildStart: '2026-04-20', dismantleEnd: '2026-04-23', city: 'Orlando', country: 'US' }
];
const cols = buildFairKanbanColumns(sampleFairs, {
  projects: [{ id: 'p1', fairId: 'f1' }],
  team: [{ id: 't1', fairId: 'f1', workerId: 'w1' }, { id: 't2', fairId: 'f1', workerId: 'w2' }],
  today: '2026-09-10'
});

assert.equal(cols.find(c => c.key === 'Em Orçamentação').items.length, 1);
assert.equal(cols.find(c => c.key === 'Em preparação').items.length, 1);
assert.equal(cols.find(c => c.key === 'Em preparação').items[0].projectCount, 1);
assert.equal(cols.find(c => c.key === 'Em preparação').items[0].teamCount, 2);
assert.equal(cols.find(c => c.key === 'Concluída').items.length, 1);

const kanbanHtml = renderFairKanbanHtml(cols, {
  esc: (s) => String(s ?? ''),
  fmtDate: (d) => d || '-',
  canEdit: true
});
assert.ok(kanbanHtml.includes('Cersaie 2026'), 'Kanban HTML renders fair name');
assert.ok(kanbanHtml.includes('data-kanban-drop="Adjudicado"'), 'Kanban HTML includes drop zones');
assert.ok(kanbanHtml.includes('data-kanban-move="f1|Em curso"'), 'Kanban HTML includes quick move button');

// 2. Test Clone Stand / Project with Budgets
const createdCalls = [];
const mockApi = async (url, options = {}) => {
  if (options.method === 'POST' && url === '/records/project') {
    const item = { id: `proj-new-${createdCalls.length + 1}`, ...options.json };
    createdCalls.push({ type: 'project', item });
    return { item };
  }
  if (options.method === 'POST' && url === '/records/budget') {
    const item = { id: `budget-new-${createdCalls.length + 1}`, ...options.json };
    createdCalls.push({ type: 'budget', item });
    return { item };
  }
  throw new Error('Unexpected API call: ' + url);
};

const sourceProject = {
  id: 'proj-orig',
  fairId: 'f1',
  projectName: 'Stand A1',
  client: 'Cerâmica Luso',
  area: 48,
  hall: 'Hall 14',
  stand: 'B20',
  status: 'Adjudicado'
};
const budgets = [
  { id: 'b1', fairId: 'f1', projectId: 'proj-orig', category: 'Carpintaria', amount: 12000, status: 'Aprovado' },
  { id: 'b2', fairId: 'f1', projectId: 'proj-orig', category: 'Iluminação LED', amount: 4500, status: 'Aprovado' },
  { id: 'b3', fairId: 'f1', projectId: 'other-proj', category: 'Outro', amount: 1000 }
];

const cloneResult = await cloneProjectWithBudgets('proj-orig', 'f1', {
  sourceProject,
  budgets,
  projectName: 'Stand A2 (Clone)',
  client: 'Cerâmica Luso II',
  hall: 'Hall 14',
  stand: 'B22',
  cloneBudgets: true
}, mockApi);

assert.equal(cloneResult.project.projectName, 'Stand A2 (Clone)', 'Cloned project has new name');
assert.equal(cloneResult.project.stand, 'B22', 'Cloned project has new stand number');
assert.equal(cloneResult.clonedBudgets, 2, 'Cloned 2 linked budget items');
assert.equal(createdCalls.filter(c => c.type === 'budget').length, 2, 'Created 2 budget records');
assert.equal(createdCalls.find(c => c.type === 'budget').item.projectId, cloneResult.project.id, 'Linked budgets to new project ID');

// 3. Test Offline Digital Briefcase HTML
const briefcaseHtml = buildOfflineBriefcaseHtml({
  fair: sampleFairs[0],
  project: [sourceProject],
  budget: budgets,
  fair_team: [{ id: 'ft1', fairId: 'f1', workerId: 'w1', role: 'Chefe', badgeStatus: 'Emitido / Entregue' }],
  workers: [{ id: 'w1', name: 'Carlos Rocha', phone: '910000000', ccNumber: '12345678' }],
  truck: [{ id: 'tr1', fairId: 'f1', company: 'TransLog', plate: 'AA-11-BB', driver: 'João' }],
  fair_checklist: [{ id: 'c1', fairId: 'f1', truckId: 'tr1', projectId: 'proj-orig', title: 'Paineis Parede', qty: 12, category: 'Estrutura' }],
  travel: [{ id: 'tv1', fairId: 'f1', type: 'Voo', company: 'Ryanair', date: '2026-09-17' }],
  accommodation: [{ id: 'ac1', fairId: 'f1', hotel: 'Hotel Fiera', checkin: '2026-09-17', checkout: '2026-09-26' }],
  fair_transport_doc: [{ id: 'd1', fairId: 'f1', docType: 'CMR', ref: 'CMR-001' }]
});

assert.ok(briefcaseHtml.toLowerCase().startsWith('<!doctype html>'), 'Generates standalone HTML5 document');
// v0.50: a Mala deixa de ter checklist de carga, guias CMR, documento de identificação e credencial de recinto
assert.ok(briefcaseHtml.includes('<title>Mala da Feira'), 'Includes briefcase title');
assert.ok(!briefcaseHtml.includes('MALA DIGITAL AUTOCONTIDA'), 'No product banner');
assert.ok(!briefcaseHtml.includes('Paineis Parede') && !briefcaseHtml.includes('CMR-001'), 'No checklist or CMR documents');
assert.ok(!briefcaseHtml.includes('12345678'), 'No ID document numbers in a file shared with the whole team');
assert.ok(briefcaseHtml.includes('Ryanair') && briefcaseHtml.includes('Origem → Destino'), 'Travel table shows flight route');
assert.ok(briefcaseHtml.includes('Cerâmica Luso'), 'Includes stand client name');

assert.ok(briefcaseHtml.includes('function showTab(id,btn)'), 'Includes interactive offline tab script');

// 4. Verify wiring in fair-list-ui.js & fair-project-ui.js
const fairListUiSrc = fs.readFileSync(path.join(rootDir, 'public/modules/fair-list-ui.js'), 'utf8');
assert.ok(fairListUiSrc.includes('fairViewModeBtn'), 'Kanban toggle button wired in fair-list-ui.js');
const fairProjectUiSrc = fs.readFileSync(path.join(rootDir, 'public/modules/fair-project-ui.js'), 'utf8');
assert.ok(fairProjectUiSrc.includes('fairOfflineBriefcase'), 'Offline briefcase button wired in fair-project-ui.js');
assert.ok(fairProjectUiSrc.includes('data-fair-project-clone'), 'Clone stand button wired in fair-project-ui.js');

console.log('pacote3-kanban-briefcase-smoke: OK');
