// Ficha da Feira com o retrato operacional já carregado: não volta a pedir registos, pede só o
// espaço de trabalho reduzido (?base=ops), e expõe as ações que outras páginas usam (Arquivo, Capacidade).
// As fronteiras do carregamento à vez estão no lazy-boundaries-smoke.
import assert from 'node:assert/strict';
import { createFairProjectPage } from '../public/modules/fair-project-ui.js';

const cached = {
  fairs: [{ id: 'f1', name: 'Expo' }],
  projects: [{ id: 'p1', fairId: 'f1' }],
  workers: [{ id: 'w1' }],
  team: [{ id: 't1', fairId: 'f1', workerId: 'w1' }],
  travels: [{ id: 'tr1', fairId: 'f1' }],
  stays: [{ id: 'a1', fairId: 'f1' }],
  trucks: [{ id: 'tk1', fairId: 'f1' }],
  tasks: [{ id: 'ta1', fairId: 'f1' }],
  requirements: [{ id: 'r1', fairId: 'f1' }],
  budgets: [{ id: 'b1', fairId: 'f1' }],
  costs: [{ id: 'c1', fairId: 'f1' }],
  documents: [{ id: 'd1', workerId: 'w1' }],
  availability: [],
  alertState: [],
};
const recordCalls = [];
const apiCalls = [];
const page = createFairProjectPage({
  peekOpsData: () => cached,
  records: async (type, filters) => {
    recordCalls.push([type, filters]);
    return [];
  },
  entityFiles: async () => [],
  api: async (path) => {
    apiCalls.push(path);
    return {
      mode: 'ops',
      fair: cached.fairs[0],
      suppliers: [],
      contact: [],
      occurrence: [],
      rfq: [],
      invoice: [],
      fair_doc_rule: [],
      files: [],
    };
  },
});
const fairData = await page.fairData('f1');
assert.equal(fairData.fair.name, 'Expo');
assert.equal(fairData.project.length, 1);
assert.equal(fairData.fair_team.length, 1);
assert.equal(fairData.travel.length, 1);
assert.equal(fairData.cost.length, 1);
assert.deepEqual(recordCalls, []);
assert.deepEqual(apiCalls, ['/fairs/f1/workspace?base=ops']);

// Antigo ui-core-slim-v03926: depois de a Feira sair do app.js, Arquivo e Capacidade continuam a ter as ações.
const bare = createFairProjectPage({});
assert.equal(typeof bare.reopenFair, 'function', 'Arquivo: reabrir Feira');
assert.equal(typeof bare.editFairStaffingNeeds, 'function', 'Capacidade: editar necessidades de equipa');
console.log(
  'PASS',
  JSON.stringify({ warmFairRecordRequests: recordCalls.length, warmFairWorkspaceRequests: apiCalls.length }),
);
