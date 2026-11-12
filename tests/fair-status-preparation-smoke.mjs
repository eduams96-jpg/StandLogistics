// Preparação % e prazos do modelo "O que falta": mesma percentagem que a preparação antiga,
// coerência área ↔ critério, e prazos dos próximos 14 dias.
import assert from 'node:assert/strict';
import { fairStatus } from '../public/modules/fair-status/index.js';
import { derive } from '../public/modules/fair-status/derive.js';
import { fairPreparation } from '../public/modules/fair-preparation.js';
import { QI_CAPA_ITEMS } from '../public/modules/fair-quality-impact.js';

const today = '2026-11-12';
const FID = 'f1';
const workers = [0, 1].map((i) => ({ id: `w${i}`, name: `P${i}`, role: 'Montador' }));
const ft = workers.map((w) => ({
  id: `ft${w.id}`,
  fairId: FID,
  workerId: w.id,
  role: 'Montador',
  badgeStatus: 'Emitido',
}));
const base = (patch = {}) => ({
  fair: { id: FID, name: 'F', eventStart: '2026-12-05', eventEnd: '2026-12-08', buildStart: '2026-12-02' },
  fair_team: [],
  allTeam: [],
  workers: [],
  allFairs: [],
  availability: [],
  documents: [],
  fair_doc_rule: [],
  project: [],
  travel: [],
  accommodation: [],
  truck: [],
  requirement: [],
  task: QI_CAPA_ITEMS.map((c, i) => ({
    id: `t${i}`,
    fairId: FID,
    qiCapaId: c.id,
    title: c.label,
    state: 'Não aplicável',
  })),
  budget: [],
  cost: [],
  files: [],
  rfq: [],
  invoice: [],
  fair_attendance: [],
  fair_closeout: [],
  ...patch,
});
const withTeam = { fair_team: ft, allTeam: ft, workers };
const scenarios = {
  'só datas': base(),
  'datas + stand + 1 pessoa sem plano': base({ ...withTeam, project: [{ id: 'p', fairId: FID }] }),
  'equipa com plano coberto': base({
    ...withTeam,
    fair: { ...base().fair, staffingNeeds: [{ role: 'Montador', required: 2 }] },
  }),
  'viagens meio emitidas': base({
    ...withTeam,
    travel: [{ id: 'v', fairId: FID, workerIds: ['w0', 'w1'], passengerStatus: { w0: 'Emitida' } }],
  }),
  'alojamento com quartos e orçamento': base({
    ...withTeam,
    accommodation: [
      {
        id: 's',
        fairId: FID,
        status: 'Adjudicado',
        rooms: [{ id: 'r', type: 'TWIN', workerIds: ['w0', 'w1'] }],
      },
    ],
    budget: [{ id: 'b', fairId: FID, amount: 5000 }],
    cost: [{ id: 'c', fairId: FID, amount: 300 }],
  }),
  'alojamento não aplicável + tarefas meio feitas': base({
    ...withTeam,
    fair: { ...base().fair, preparationApplicability: { accommodation: false } },
    task: [
      { id: 'a', fairId: FID, title: 'A', state: 'Concluído' },
      { id: 'b', fairId: FID, title: 'B', state: 'Por fazer' },
    ],
  }),
};

// Mesmos argumentos que a ficha antiga passava a fairPreparation.
function legacyScore(data) {
  const d = derive(data);
  const configured = !!(
    data.project.length ||
    d.teamIds.length ||
    d.pointsDone ||
    d.travelDone ||
    d.stayCovered ||
    data.budget.length ||
    data.cost.length ||
    data.files.length
  );
  return fairPreparation({
    fair: data.fair,
    projects: data.project.length,
    workers: d.teamIds.length,
    points: d.points,
    pointsDone: d.pointsDone,
    travelPeople: d.travelPeople,
    travelDone: d.travelDone,
    stayCovered: d.stayCovered,
    hasStay: !!data.accommodation.length,
    budget: d.budget,
    evidence: d.evidence,
    configured,
    team: data.allTeam,
    workerRecords: data.workers,
    fairs: data.allFairs,
    availability: data.availability,
    documents: data.documents,
    documentRules: data.fair_doc_rule,
  }).score;
}

const AREA_OF = {
  team: 'equipa',
  travel: 'viagens',
  accommodation: 'alojamento',
  points: 'capa',
  budget: 'orcamento',
  evidence: 'documentos',
};
for (const [name, data] of Object.entries(scenarios)) {
  const s = fairStatus(data, { today });
  assert.equal(s.preparacao.pct, legacyScore(data), `${name}: ${s.preparacao.pct} ≠ ${legacyScore(data)}`);
  for (const c of s.preparacao.criterios) {
    const area = AREA_OF[c.key];
    // Coerência só onde a área tem dados: sem registos, a área não tem nada a tratar e o critério fica a 0.
    if (area && c.aplicavel && c.temDados && s.areas[area].estado === 'ok') {
      assert.equal(c.completo, 1, `${name}: área ${area} em dia mas critério ${c.key} a ${c.completo}`);
    }
  }
}
assert.equal(fairStatus(scenarios['só datas'], { today }).preparacao.pct, 0);

// Prazos: voo por adjudicar daqui a 3 dias e uma tarefa atrasada → atrasada primeiro.
const p = fairStatus(
  base({
    travel: [
      {
        id: 'v',
        fairId: FID,
        type: 'Voo Ida',
        flightNumber: 'TP432',
        date: '2026-11-15',
        status: 'Em Cotação',
      },
    ],
    task: [{ id: 'x', fairId: FID, title: 'Pedir planta', state: 'Por fazer', due: '2026-11-01' }],
  }),
  { today },
).prazos;
assert.deepEqual(
  p.map((x) => [x.data, x.texto, x.atrasado]),
  [
    ['2026-11-01', 'Pedir planta', true],
    ['2026-11-15', 'Voo Ida TP432 por adjudicar/emitir', false],
  ],
);
assert.deepEqual(p[1].abrir, { seccao: 'fairSecTravel' });

console.log('PASS fair-status-preparation-smoke');
