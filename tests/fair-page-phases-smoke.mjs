// Mapa fase → secções e ações da ficha da feira (public/modules/fair-page/phases.js).
import assert from 'node:assert/strict';
import {
  PHASES,
  TABS,
  TAB_LABELS,
  SECTION_PHASES,
  PHASE_ACTIONS,
  phaseAttr,
  truckLeg,
  tabCounts,
  initialTab,
} from '../public/modules/fair-page/phases.js';

assert.deepEqual(PHASES, ['orcamentar', 'preparar', 'montar', 'feira', 'fechar']);
assert.deepEqual(TABS, [...PHASES, 'tudo']);
assert.equal(TAB_LABELS.orcamentar, 'Orçamentar');
assert.equal(TAB_LABELS.tudo, 'Ver tudo');
for (const t of TABS) assert.ok(TAB_LABELS[t], t);

const table = {
  orcamentar: ['fairSecContext', 'fairSecTimeline', 'fairSecData', 'fairSecProjects'],
  preparar: ['fairSecStaffing', 'fairSecTasks', 'fairSecDocs', 'fairSecStayTravel', 'fairSecTravel'],
  feira: ['fairSecContacts', 'fairSecOccurrences'],
};
for (const [fase, ids] of Object.entries(table)) {
  for (const id of ids) assert.deepEqual(SECTION_PHASES[id], [fase], id);
}
assert.deepEqual(SECTION_PHASES.fairSecTeam, ['preparar', 'montar']);
assert.deepEqual(SECTION_PHASES.fairSecTransport, ['preparar', 'fechar']);
assert.deepEqual(SECTION_PHASES.fairSecAttendance, ['montar', 'feira']);
assert.deepEqual(SECTION_PHASES.fairSecFinance, ['orcamentar', 'fechar']);
assert.deepEqual(SECTION_PHASES.fairSecCloseout, ['fechar']);
assert.equal(Object.keys(SECTION_PHASES).length, 16);

assert.equal(phaseAttr('fairSecAttendance'), 'data-phases="montar feira"');
assert.equal(phaseAttr('fairSecTransport'), 'data-phases="preparar fechar"');
assert.equal(phaseAttr('fairSecContext'), 'data-phases="orcamentar"');
assert.throws(() => phaseAttr('x'), Error);

const ids = Object.values(PHASE_ACTIONS).flatMap((l) => l.map((a) => a.id));
assert.equal(new Set(ids).size, ids.length);
assert.equal(ids.length, 18);
for (const f of PHASES)
  for (const a of PHASE_ACTIONS[f]) assert.ok(['move', 'proxy'].includes(a.kind) && a.label, a.id);
assert.deepEqual(
  PHASE_ACTIONS.preparar.map((a) => [a.id, a.kind]),
  [
    ['fairCapaBtn', 'move'],
    ['fairCredMatrixBtn', 'proxy'],
    ['fairTransportPanelBtn', 'proxy'],
    ['fairConflictsBtn', 'move'],
  ],
);
assert.equal(PHASE_ACTIONS.preparar[0].title, 'Capa Operacional, Requisitos, Tarefas & Prazos');

assert.equal(truckLeg({ date: '2026-05-12' }, { eventEnd: '2026-05-10' }), 'volta');
assert.equal(truckLeg({ date: '2026-05-10' }, { eventEnd: '2026-05-10' }), 'ida');
assert.equal(truckLeg({}, { eventEnd: '2026-05-10' }), 'ida');
assert.equal(truckLeg({ date: '2026-05-12' }, {}), 'ida');
assert.equal(truckLeg({ date: '2026-05-12T08:00' }, { eventEnd: '2026-05-10' }), 'volta');
assert.equal(truckLeg({ date: '2026-05-10T23:00' }, { eventEnd: '2026-05-10' }), 'ida');

assert.deepEqual(
  tabCounts({ pendencias: [{ fase: 'preparar' }, { fase: 'preparar' }, { fase: 'fechar' }] }),
  {
    orcamentar: 0,
    preparar: 2,
    montar: 0,
    feira: 0,
    fechar: 1,
    tudo: 3,
  },
);
assert.equal(tabCounts({}).tudo, 0);

assert.equal(initialTab('montar', { fase: 'preparar' }), 'montar');
assert.equal(initialTab('tudo', { fase: 'preparar' }), 'tudo');
assert.equal(initialTab('xpto', { fase: 'preparar' }), 'preparar');
assert.equal(initialTab(null, { fase: 'preparar' }), 'preparar');
console.log('fair-page-phases-smoke OK');
