// Modelo único das pessoas de uma feira (public/modules/people/): equipa, passes, viagens, alojamento.
import assert from 'node:assert/strict';
import { fairPeople } from '../public/modules/people/fair-people.js';
import { BADGE_STATUSES, badgeDone } from '../public/modules/people/badges.js';
import { TRAVEL_DONE, isLeg, legOf, passengerStatus } from '../public/modules/people/legs.js';
import { documentMissing, fairEnd } from '../public/modules/people/documents.js';
import { derive } from '../public/modules/fair-status/derive.js';

const today = '2026-03-01';
const fair = {
  id: 'f1',
  name: 'Feira',
  eventStart: '2026-03-12',
  eventEnd: '2026-03-15',
  dismantleEnd: '2026-03-16',
};
const workers = [
  { id: 'w1', name: 'João', role: 'Montador', ccNumber: '1', ccExpiry: '2026-03-14' },
  { id: 'w2', name: 'Ana', role: 'Chefe', passportNumber: 'P2', passportExpiry: '2027-01-01' },
  { id: 'w3', name: 'Rui', role: 'Montador' },
  { id: 'w4', name: 'Pedro', role: 'Montador' },
];
const team = [
  { id: 't1', fairId: 'f1', workerId: 'w1', badgeStatus: 'Emitido / Entregue', badgeRef: 'X1' },
  { id: 't2', fairId: 'f1', workerId: 'w2', badgeStatus: 'Não aplicável', role: 'Chefe de equipa' },
  { id: 't3', fairId: 'f1', workerId: 'w3', badgeStatus: '' },
];
const travel = [
  { id: 'v1', type: 'Voo Ida', date: '2026-03-11', workerIds: ['w1'], passengerStatus: { w1: 'Emitida' } },
  { id: 'v2', type: '', date: '2026-03-18', workerIds: ['w1'], passengerStatus: { w1: 'Por tratar' } },
  { id: 'v3', type: 'Voo', date: '2026-03-10', workerIds: ['w2'], origin: 'Porto', destination: 'Paris' },
  { id: 'v4', type: 'Voo', date: '2026-03-11', workerIds: ['w2'] },
  { id: 'v5', type: 'Aluguer de Carro', date: '2026-03-11', workerIds: ['w3'] },
  { id: 'v6', type: 'Voo', date: '2026-03-11', workerIds: ['w4'] },
];
const accommodation = [
  {
    id: 's1',
    hotel: 'Hotel A',
    workerIds: ['w1', 'w2'],
    rooms: [{ id: 'r1', type: 'SINGLE', workerIds: ['w1'] }],
  },
];
const fair_attendance = [
  { id: 'a1', workerId: 'w1', hours: 8 },
  { id: 'a2', workerId: 'w1', hours: 9.5 },
];
const fair_doc_rule = [{ id: 'r1', fairId: 'f1', types: ['CC ou Passaporte', 'A1'] }];
const full = {
  fair,
  workers,
  fair_team: team,
  travel,
  accommodation,
  fair_attendance,
  fair_doc_rule,
  documents: [],
};
const by = (p, nome) => p.pessoas.find((x) => x.nome === nome);

// Helpers
assert.deepEqual(BADGE_STATUSES, [
  'Por pedir',
  'Pedido',
  'Submetido no Portal',
  'Emitido / Entregue',
  'Não aplicável',
]);
assert.ok(badgeDone('Emitido / Entregue') && badgeDone('Não aplicável'));
assert.ok(!badgeDone('') && !badgeDone('Por pedir') && !badgeDone('Submetido no Portal'));
assert.deepEqual(TRAVEL_DONE, ['Confirmada', 'Emitida', 'Confirmada / Emitida']);
assert.equal(passengerStatus({}, 'w1'), 'Por tratar');
assert.ok(isLeg({ type: '', date: '2026-03-01' }) && isLeg({ type: 'Voo Ida', date: '2026-03-01' }));
assert.ok(!isLeg({ type: 'Aluguer de Carro', date: '2026-03-01' }) && !isLeg({ type: 'Voo' }));
assert.equal(legOf({ type: 'Voo Volta', date: '2026-03-01' }, fair), 'volta');
assert.equal(legOf({ type: 'Voo Ida', date: '2026-04-01' }, fair), 'ida');
assert.equal(legOf({ type: '', date: '2026-03-15' }, fair), 'ida');
assert.equal(legOf({ type: '', date: '2026-03-16' }, fair), 'volta');
assert.equal(fairEnd(fair), '2026-03-16');
assert.equal(fairEnd({ eventStart: '2026-03-12' }), '2026-03-12');
assert.deepEqual(documentMissing({ fair }, ['w1']), []);

// Feira sem equipa
{
  const p = fairPeople({ fair, workers }, { today });
  assert.equal(p.pessoas.length, 0);
  assert.ok(Object.values(p.totais).every((n) => n === 0));
}

const p = fairPeople(full, { today });
assert.deepEqual(
  p.pessoas.map((x) => x.nome),
  ['Ana', 'João', 'Rui'],
);

// Voos: ida/volta
{
  const j = by(p, 'João');
  assert.equal(j.ida.confirmada, true);
  assert.equal(j.ida.travelId, 'v1');
  assert.equal(j.volta.data, '2026-03-18');
  assert.equal(j.volta.confirmada, false);
  const a = by(p, 'Ana');
  assert.equal(a.ida.data, '2026-03-10');
  assert.equal(a.ida.rota, 'Porto → Paris');
  assert.equal(a.volta, null);
  const r = by(p, 'Rui');
  assert.equal(r.ida, null);
  assert.equal(r.volta, null);
  assert.equal(p.totais.semIda, 1);
  assert.equal(p.totais.semVolta, 2);
  assert.deepEqual(p.foraDaEquipa, [
    { workerId: 'w4', nome: 'Pedro', onde: 'viagem', voo: '', existe: true },
  ]);
}

// Alojamento
{
  assert.notEqual(by(p, 'João').alojamento.quarto, '');
  assert.equal(by(p, 'João').alojamento.hotel, 'Hotel A');
  assert.equal(by(p, 'Ana').alojamento.quarto, '');
  assert.equal(by(p, 'Rui').alojamento, null);
  assert.deepEqual(p.roomUnassigned, ['w2']);
  assert.deepEqual(p.missingStay, ['w3']);
  assert.equal(p.totais.semQuarto, 1);
  assert.equal(p.totais.semAlojamento, 1);
  const none = fairPeople(
    { ...full, accommodation: [], fair: { ...fair, preparationApplicability: { accommodation: false } } },
    { today },
  );
  assert.equal(none.alojamentoAplicavel, false);
  assert.equal(none.totais.semAlojamento, 0);
}

// Fora da equipa: só alojamento, e viagem + alojamento
{
  const q = fairPeople(
    {
      ...full,
      accommodation: [...accommodation, { id: 's2', hotel: 'Hotel B', workerIds: ['w5', 'w4'] }],
    },
    { today },
  );
  assert.deepEqual(q.foraDaEquipa, [
    { workerId: 'w4', nome: 'Pedro', onde: 'viagem', voo: '', existe: true },
    { workerId: 'w5', nome: 'Trabalhador', onde: 'alojamento', voo: '', existe: false },
  ]);
}

// Fora da equipa: mostra o voo (o mais cedo, sem o prefixo "Voo"); sem número fica vazio
{
  const q = fairPeople(
    {
      ...full,
      travel: [
        ...travel,
        { id: 'v7', type: 'Voo Volta', date: '2026-03-18', workerIds: ['w4'], flightNumber: 'TP433' },
        { id: 'v8', type: 'Voo Ida', date: '2026-03-10', workerIds: ['w4'], flightNumber: 'Voo TP432' },
      ],
    },
    { today },
  );
  assert.deepEqual(q.foraDaEquipa, [
    { workerId: 'w4', nome: 'Pedro', onde: 'viagem', voo: 'TP432', existe: true },
  ]);
}

// Fora da equipa: um voo sem data não passa à frente dos que têm data
{
  const base = {
    ...full,
    travel: [...travel, { id: 'v7', type: 'Voo', workerIds: ['w4'], flightNumber: 'XX1' }],
  };
  assert.equal(fairPeople(base, { today }).foraDaEquipa[0].voo, 'XX1'); // só há esse
  const q = fairPeople(
    {
      ...base,
      travel: [
        ...base.travel,
        { id: 'v8', type: 'Voo', date: '2026-03-12', workerIds: ['w4'], flightNumber: 'TP2' },
      ],
    },
    { today },
  );
  assert.equal(q.foraDaEquipa[0].voo, 'TP2');
}

// Registos de equipa duplicados para o mesmo trabalhador contam uma só vez
{
  const dup = { ...full, fair_team: [...team, { id: 't1b', fairId: 'f1', workerId: 'w1', badgeStatus: '' }] };
  const q = fairPeople(dup, { today });
  assert.equal(q.pessoas.length, 3);
  assert.equal(q.team.length, 3);
  assert.equal(q.totais.passesPorEmitir, p.totais.passesPorEmitir);
  assert.equal(q.totais.equipa, 3);
  assert.equal(by(q, 'João').passe.ref, 'X1');
  assert.equal(derive(dup, { today }).team.length, 3);
}

// O plano de cobertura calcula-se uma vez: quem já o tem passa-o (fairPeople e derive)
{
  let reads = 0;
  const counted = { ...full, fair: { ...fair } };
  Object.defineProperty(counted.fair, 'staffingNeeds', {
    get() {
      reads += 1;
      return [];
    },
  });
  const first = fairPeople(counted, { today });
  assert.equal(reads, 1);
  const again = fairPeople(counted, { today, plano: first.plano });
  assert.equal(reads, 1, 'fairPeople recalculou o plano que lhe passaram');
  assert.equal(again.plano, first.plano);
  derive(counted, { today, people: first });
  assert.equal(reads, 1, 'derive recalculou as pessoas que lhe passaram');
  derive(counted, { today });
  assert.equal(reads, 2);
}

// Passes
{
  assert.equal(by(p, 'Rui').passe.estado, 'Por pedir');
  assert.equal(by(p, 'João').passe.ref, 'X1');
  assert.equal(by(p, 'Ana').funcao, 'Chefe de equipa');
  assert.equal(by(p, 'João').funcao, 'Montador');
  assert.equal(by(p, 'Ana').teamId, 't2');
  assert.equal(p.totais.passesPorEmitir, 1);
}

// Documentos e identificação
{
  assert.deepEqual(by(p, 'João').documentosEmFalta, ['CC ou Passaporte', 'A1']);
  assert.equal(by(p, 'João').identificacao, 'atencao');
  assert.deepEqual(by(p, 'Ana').documentosEmFalta, ['A1']);
  assert.equal(by(p, 'Ana').identificacao, 'ok');
  assert.equal(p.totais.documentosEmFalta, 5);
  assert.equal(p.totais.pessoasComDocumentosEmFalta, 3);
}

// Presenças
assert.deepEqual(by(p, 'João').presencas, { dias: 2, horas: 17.5 });
assert.deepEqual(by(p, 'Ana').presencas, { dias: 0, horas: 0 });
assert.equal(p.totais.comPresencas, 1);

// Feira sem datas: tudo é ida e a identificação usa hoje + 30 dias
{
  const open = { ...full, fair: { id: 'f1' } };
  const q = fairPeople(open, { today });
  assert.equal(by(q, 'João').volta, null);
  assert.equal(by(q, 'João').ida.data, '2026-03-11');
  assert.equal(by(q, 'João').identificacao, 'atencao'); // CC até 03-14 < hoje + 30 (03-31)
  assert.equal(by(q, 'Ana').identificacao, 'ok');
  assert.equal(q.totais.semVolta, 3);
}

// Arquivados são ignorados
{
  const arch = {
    ...full,
    fair_team: [...team, { id: 't9', fairId: 'f1', workerId: 'w4', archived: true }],
    travel: [...travel, { id: 'v9', type: 'Voo', date: '2026-03-11', workerIds: ['w3'], archived: true }],
    accommodation: [...accommodation, { id: 's9', hotel: 'X', workerIds: ['w3'], archived: true }],
    documents: [{ id: 'd9', workerId: 'w2', type: 'A1', archived: true }],
  };
  const q = fairPeople(arch, { today });
  assert.equal(q.pessoas.length, 3);
  assert.equal(by(q, 'Rui').ida, null);
  assert.equal(by(q, 'Rui').alojamento, null);
  assert.deepEqual(by(q, 'Ana').documentosEmFalta, ['A1']);
  assert.deepEqual(q.totais, p.totais);
}

// Mesmos números que a v0.56.1 (constantes copiadas do derive() atual para este fixture)
assert.equal(p.totais.bilhetesPorConfirmar, 5);
assert.equal(p.totais.viajantes, 6);
assert.equal(p.totais.semAlojamento, 1);
assert.equal(p.totais.semQuarto, 1);
assert.equal(p.totais.alojamentosPorAdjudicar, 1);
assert.equal(p.totais.documentosEmFalta, 5);
{
  const d = derive(full, { today });
  assert.equal(p.totais.bilhetesPorConfirmar, d.pendingTravel);
  assert.equal(p.totais.viajantes, d.travelPeople);
  assert.equal(p.totais.semAlojamento, d.missingStay.length);
  assert.equal(p.totais.semQuarto, d.roomUnassigned.length);
  assert.equal(p.totais.alojamentosPorAdjudicar, d.stayOpen);
  assert.equal(p.totais.documentosEmFalta, d.docMissing.length);
  assert.equal(p.pendingFlights.length, d.pendingFlights.length);
  assert.deepEqual(p.teamIds, d.teamIds);
}

// Revisão final: trabalhadores arquivados mantêm nome e função; dois hotéis preferem o sem quarto
{
  const q = fairPeople(
    {
      ...full,
      workers: workers.map((w) => (w.id === 'w3' ? { ...w, archived: true } : w)),
      fair_team: team,
    },
    { today },
  );
  const r = q.pessoas.find((x) => x.workerId === 'w3');
  assert.notEqual(r.nome, 'Trabalhador');
  assert.equal(r.nome, workers.find((w) => w.id === 'w3').name);
  const two = fairPeople(
    {
      ...full,
      accommodation: [
        { id: 'sA', hotel: 'A', workerIds: ['w1'], rooms: [{ id: 'r1', type: 'SINGLE', workerIds: ['w1'] }] },
        { id: 'sB', hotel: 'B', workerIds: ['w1'], rooms: [{ id: 'r2', type: 'SINGLE', workerIds: [] }] },
      ],
    },
    { today },
  );
  const a = two.pessoas.find((x) => x.workerId === 'w1').alojamento;
  assert.equal(a.hotel, 'B');
  assert.equal(a.quarto, '');
}

console.log('people smoke OK');
