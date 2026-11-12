// Regras da preparação herdadas da v0.50.1 (antes em preparation-applicability, operational-regressions e
// feedback-round3), agora verificadas no modelo único "O que falta".
import assert from 'node:assert/strict';
import { fairStatus } from '../public/modules/fair-status/index.js';

const today = '2026-11-12';
const base = (fair, patch = {}) => ({
  fair,
  fair_team: [],
  allTeam: [],
  workers: [],
  allFairs: [fair],
  availability: [],
  documents: [],
  fair_doc_rule: [],
  project: [],
  travel: [],
  accommodation: [],
  truck: [],
  requirement: [],
  task: [],
  budget: [],
  cost: [],
  files: [],
  ...patch,
});
const pct = (data) => fairStatus(data, { today }).preparacao.pct;

// Datas valem pouco: só datas (com montagem) = 10%; datas + 1 stand + 1 ficheiro + 1 pessoa sem plano = 39%.
{
  const fair = {
    id: 'f',
    eventStart: '2027-05-03',
    eventEnd: '2027-05-05',
    buildStart: '2027-05-01',
    buildEnd: '2027-05-02',
  };
  assert.equal(pct(base({ ...fair, preparationApplicability: { projects: true } })), 10, 'só datas');
  const team = [{ id: 't', fairId: 'f', workerId: 'w' }];
  const data = base(fair, {
    project: [{ id: 'p', fairId: 'f' }],
    files: [{ id: 'a' }],
    fair_team: team,
    allTeam: team,
    workers: [{ id: 'w', name: 'Ana' }],
  });
  assert.equal(pct(data), 39, 'datas + stand + ficheiro + 1 pessoa sem plano');
}

// Atribuição em conflito com outra feira não dá pontos de equipa; sem conflito, equipa coberta conta 25.
{
  const fair = { id: 'f', eventStart: '2027-05-01', eventEnd: '2027-05-03', staffingNeeds: { Montagem: 1 } };
  const worker = { id: 'w', name: 'Ana', role: 'Montador' };
  const overlap = { id: 'overlap', eventStart: '2027-05-02', eventEnd: '2027-05-04' };
  const own = { id: 't1', fairId: 'f', workerId: 'w' };
  const other = { id: 't2', fairId: 'overlap', workerId: 'w' };
  const conflict = base(fair, {
    fair_team: [own],
    allTeam: [own, other],
    workers: [worker],
    allFairs: [fair, overlap],
  });
  assert.equal(pct(conflict), 5, 'conflito não soma pontos (só as datas 3+2)');
  const clean = base(fair, {
    fair_team: [own],
    allTeam: [own],
    workers: [worker],
    allFairs: [fair, overlap],
  });
  assert.equal(pct(clean), 30, 'datas 5 + equipa 25');
  assert.equal(
    pct(base({ id: 'x', eventStart: '2027-05-01', eventEnd: '2027-05-02' })),
    0,
    'nada configurado',
  );
}

// Aplicabilidade: tudo "não aplicável" → 100% só com as datas; registos existentes continuam a contar.
{
  const keys = ['build', 'projects', 'team', 'points', 'travel', 'accommodation', 'budget', 'evidence'];
  const fair = {
    id: 'f',
    eventStart: '2027-05-01',
    eventEnd: '2027-05-02',
    preparationApplicability: Object.fromEntries(keys.map((k) => [k, false])),
  };
  const s = fairStatus(base(fair), { today }).preparacao;
  assert.equal(s.pct, 100);
  assert.equal(
    s.criterios.filter((c) => c.aplicavel).reduce((n, c) => n + c.peso, 0),
    5,
  );
  const withTravel = base(fair, {
    travel: [{ id: 'v', fairId: 'f', workerIds: ['w'], passengerStatus: {} }],
  });
  const t = fairStatus(withTravel, { today }).preparacao;
  assert.equal(
    t.criterios.find((c) => c.key === 'travel').aplicavel,
    true,
    'viagens existentes não ficam escondidas',
  );
  assert.ok(t.pct < 100);
}

// Documentos obrigatórios em falta são críticos; com o documento válido deixam de o ser.
{
  const fair = { id: 'f', eventStart: '2027-05-01', eventEnd: '2027-05-02' };
  const team = [{ id: 't', fairId: 'f', workerId: 'w' }];
  const withRule = (documents) =>
    base(fair, {
      fair_team: team,
      allTeam: team,
      workers: [{ id: 'w', role: 'Montador' }],
      documents,
      fair_doc_rule: [{ id: 'r', fairId: 'f', types: ['Seguro'] }],
    });
  const missing = fairStatus(withRule([]), { today }).pendencias.find((p) => p.area === 'documentos');
  assert.equal(missing?.gravidade, 'critico');
  const ok = fairStatus(withRule([{ id: 'd', workerId: 'w', type: 'Seguro', expiry: '2027-06-01' }]), {
    today,
  });
  assert.ok(!ok.pendencias.some((p) => p.area === 'documentos' && p.gravidade === 'critico'));
}

console.log('PASS fair-status-preparation-rules-smoke');

// Revisão final v0.53 — (1) feira só com tarefas em aberto (ou só voos/cotações) conta como configurada.
{
  const fair = { id: 'f', eventStart: '2027-05-01', eventEnd: '2027-05-02' };
  const onlyTasks = base(fair, {
    task: [{ id: 't', fairId: 'f', title: 'Pedir planta', state: 'Por fazer', due: '2026-11-01' }],
  });
  assert.equal(fairStatus(onlyTasks, { today }).preparacao.configurada, true, 'tarefas em aberto');
  const onlyFlights = base(fair, {
    travel: [{ id: 'v', fairId: 'f', workerIds: ['w'], passengerStatus: {} }],
  });
  assert.equal(fairStatus(onlyFlights, { today }).preparacao.configurada, true, 'voos por confirmar');
  const onlyRfq = base(fair, { rfq: [{ id: 'q', fairId: 'f' }] });
  assert.equal(fairStatus(onlyRfq, { today }).preparacao.configurada, true, 'cotações');
}

// (2) "Hoje" é o dia local, não o dia UTC.
{
  const { localDay } = await import('../public/modules/fair-status/text.js');
  assert.equal(localDay(new Date(2026, 5, 1, 0, 30)), '2026-06-01');
  const d = new Date();
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ended = base({ id: 'f', eventStart: local, eventEnd: local });
  assert.equal(fairStatus(ended).fase, 'feira', 'sem today explícito usa o dia local');
}
console.log('PASS revisão v0.53');
