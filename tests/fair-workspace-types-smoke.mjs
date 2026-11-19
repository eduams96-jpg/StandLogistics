// A ficha da Feira lê do espaço de trabalho as presenças, a checklist de carga, o encerramento e as guias de
// transporte (antes: texto de fair-project-ui.js nos antigos fair-attendance, fair-checklist, fair-closeout e
// fair-transport-doc). O que a ficha mostra com estes dados está nos e2e fair-tabs e ui-contracts.
import assert from 'node:assert/strict';
import { createFairProjectPage } from '../public/modules/fair-project-ui.js';

const ws = {
  mode: 'full',
  fair: { id: 'f1', name: 'Expo' },
  fair_attendance: [
    { id: 'at1', fairId: 'f1', workerId: 'w1', date: '2027-01-02', hours: 0, status: 'Folga' },
  ],
  fair_checklist: [{ id: 'ck1', fairId: 'f1', title: 'Projetores', checked: false }],
  fair_closeout: [{ id: 'co1', fairId: 'f1', lessons: 'x' }],
  fair_transport_doc: [{ id: 'td1', fairId: 'f1', docType: 'CMR', ref: 'CMR-1' }],
};
const calls = [];
const page = createFairProjectPage({
  peekOpsData: () => null,
  records: async () => [],
  entityFiles: async () => [],
  api: async (p) => {
    calls.push(p);
    return structuredClone(ws);
  },
});
const d = await page.fairData('f1');
assert.deepEqual(calls, ['/fairs/f1/workspace']);
for (const type of ['fair_attendance', 'fair_checklist', 'fair_closeout', 'fair_transport_doc'])
  assert.deepEqual(
    (d[type] || []).map((x) => x.id),
    ws[type].map((x) => x.id),
    `fairData sem ${type}`,
  );
console.log('PASS', JSON.stringify({ types: 4 }));
