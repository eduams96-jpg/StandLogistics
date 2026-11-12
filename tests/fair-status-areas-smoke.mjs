// Regras das 10 áreas do modelo "O que falta" — textos exatos, gravidade e destino de cada pendência.
import assert from 'node:assert/strict';
import { fairStatus } from '../public/modules/fair-status/index.js';
import { QI_CAPA_ITEMS } from '../public/modules/fair-quality-impact.js';

const today = '2026-11-12';
const FID = 'f1';
const base = (patch = {}) => ({
  fair: {
    id: FID,
    name: 'Feira Ação',
    eventStart: '2026-12-05',
    eventEnd: '2026-12-08',
    buildStart: '2026-12-02',
  },
  fair_team: [],
  workers: [],
  allTeam: [],
  allFairs: [],
  availability: [],
  documents: [],
  fair_doc_rule: [],
  project: [{ id: 'p1', fairId: FID }],
  travel: [],
  accommodation: [],
  truck: [],
  requirement: [],
  // Capa toda "Não aplicável" por omissão, para isolar cada área.
  task: QI_CAPA_ITEMS.map((c, i) => ({
    id: `t${i}`,
    fairId: FID,
    qiCapaId: c.id,
    title: c.label,
    state: 'Não aplicável',
  })),
  budget: [{ id: 'b1', fairId: FID, amount: 10000 }],
  cost: [{ id: 'c1', fairId: FID, amount: 100, costStage: 'Adjudicado' }],
  files: [{ id: 'a1' }],
  rfq: [],
  invoice: [],
  fair_attendance: [],
  fair_closeout: [],
  ...patch,
});
const team = (n) => {
  const workers = Array.from({ length: n }, (_, i) => ({
    id: `w${i}`,
    name: `Pessoa ${i}`,
    role: 'Montador',
  }));
  const fair_team = workers.map((w) => ({
    id: `ft${w.id}`,
    fairId: FID,
    workerId: w.id,
    role: 'Montador',
    badgeStatus: 'Emitido',
  }));
  return { workers, fair_team, allTeam: fair_team };
};
const texts = (data, area, t = today) =>
  fairStatus(data, { today: t })
    .pendencias.filter((p) => p.area === area)
    .map((p) => p.texto);
const one = (data, area, text, t = today) =>
  fairStatus(data, { today: t }).pendencias.find((p) => p.area === area && p.texto === text);

// Equipa
assert.deepEqual(texts(base(), 'equipa'), ['Sem equipa atribuída']);
assert.deepEqual(texts(base({ ...team(2) }), 'equipa'), ['Necessidades por função por definir']);
{
  const t = team(1);
  const d = base({ ...t, fair: { ...base().fair, staffingNeeds: [{ role: 'Montador', required: 3 }] } });
  const p = one(d, 'equipa', '2 vagas em falta');
  assert.ok(p, `vagas: ${JSON.stringify(texts(d, 'equipa'))}`);
  assert.equal(p.gravidade, 'critico');
  assert.deepEqual(p.abrir, { seccao: 'fairSecStaffing', acao: 'fairStaffingEdit' });
}

// Transportes
assert.deepEqual(texts(base(), 'transportes'), ['Sem camiões']);
{
  const d = base({
    truck: [
      { id: 'k1', fairId: FID, status: 'Em Cotação', date: '2026-12-01' },
      { id: 'k2', fairId: FID, status: 'Adjudicado', date: '2026-12-01' },
      { id: 'k3', fairId: FID, status: 'Em Cotação', archived: true },
    ],
  });
  assert.deepEqual(texts(d, 'transportes').sort(), ['1 camião por adjudicar', '1 camião sem matrícula']);
  assert.equal(one(d, 'transportes', '1 camião sem matrícula').prazo, '2026-11-29');
  assert.deepEqual(one(d, 'transportes', '1 camião por adjudicar').abrir, {
    seccao: 'fairSecTransport',
    acao: 'fairFreightQuotesBtn',
  });
  const ok = base({ truck: [{ id: 'k', fairId: FID, status: 'Adjudicado', plate: 'AA-00-BB' }] });
  assert.deepEqual(texts(ok, 'transportes'), []);
}

// Credenciação
{
  const t = team(2);
  t.fair_team[0].badgeStatus = 'Por pedir';
  t.fair_team[1].badgeStatus = '';
  const d = base({ ...t });
  const p = one(d, 'credenciacao', '2 passes por emitir');
  assert.ok(p, JSON.stringify(texts(d, 'credenciacao')));
  assert.equal(p.prazo, '2026-11-29');
  assert.deepEqual(texts(base({ ...team(2) }), 'credenciacao'), []);
}

// Viagens
{
  assert.deepEqual(texts(base({ ...team(1) }), 'viagens'), ['Sem viagens registadas']);
  assert.deepEqual(texts(base(), 'viagens'), []);
  const d = base({
    ...team(2),
    travel: [
      {
        id: 'v1',
        fairId: FID,
        date: '2026-12-01',
        workerIds: ['w0', 'w1'],
        passengerStatus: { w0: 'Emitida' },
      },
    ],
  });
  const p = one(d, 'viagens', '1 bilhete por confirmar');
  assert.ok(p, JSON.stringify(texts(d, 'viagens')));
  assert.equal(p.prazo, '2026-12-01');
}

// Alojamento
{
  assert.deepEqual(texts(base({ ...team(1) }), 'alojamento'), ['Sem alojamento']);
  const d = base({
    ...team(3),
    accommodation: [
      {
        id: 's1',
        fairId: FID,
        status: 'Em Cotação',
        workerIds: ['w1'],
        rooms: [{ id: 'r', type: 'SINGLE', workerIds: ['w0'] }],
      },
    ],
  });
  assert.deepEqual(texts(d, 'alojamento'), [
    '1 pessoa sem alojamento',
    '1 pessoa sem quarto',
    '1 alojamento por adjudicar',
  ]);
  const na = base({
    ...team(1),
    fair: { ...base().fair, preparationApplicability: { accommodation: false } },
  });
  assert.deepEqual(texts(na, 'alojamento'), []);
}

// Capa & Tarefas
{
  const d = base();
  d.task[0].state = 'Por fazer';
  d.task[0].due = '2026-11-01';
  d.task[1].state = 'Por fazer';
  d.task[1].handledBy = 'Cliente';
  d.task.push({ id: 'x', fairId: FID, title: 'Pedir planta', state: 'Por fazer', due: '2026-11-20' });
  d.task.push({ id: 'y', fairId: FID, title: 'Arquivada', state: 'Por fazer', archived: true });
  const s = fairStatus(d, { today });
  const capa = s.pendencias.filter((p) => p.area === 'capa');
  assert.deepEqual(
    capa.map((p) => p.texto).sort(),
    [QI_CAPA_ITEMS[0].label, `${QI_CAPA_ITEMS[1].label} · Cliente`, 'Pedir planta'].sort(),
  );
  assert.equal(capa.find((p) => p.texto === QI_CAPA_ITEMS[0].label).gravidade, 'critico');
  assert.equal(capa.find((p) => p.texto === 'Pedir planta').gravidade, 'atencao');
  const removed = base({ fair: { ...base().fair, removedCapaIds: [QI_CAPA_ITEMS[0].id] } });
  removed.task = removed.task.slice(1);
  assert.deepEqual(texts(removed, 'capa'), []);
}

// Orçamento
{
  assert.deepEqual(texts(base({ budget: [] }), 'orcamento'), ['Sem orçamento']);
  const noProjects = one(base({ project: [] }), 'orcamento', 'Sem projetos / stands');
  assert.deepEqual(noProjects?.abrir, { seccao: '', acao: 'fairAddProject' });
  const over = base({
    budget: [{ id: 'b', fairId: FID, amount: 1000 }],
    cost: [{ id: 'c', fairId: FID, amount: 1500 }],
  });
  const p = fairStatus(over, { today }).pendencias.find((x) => x.area === 'orcamento');
  assert.match(p.texto, /^Orçamento ultrapassado em 500,00 €$/);
  assert.equal(p.gravidade, 'critico');
  const nodates = base({ fair: { id: FID, name: 'Sem datas' } });
  const first = fairStatus(nodates, { today }).pendencias[0];
  assert.equal(first.texto, 'Define as datas da feira');
  assert.deepEqual(first.abrir, { seccao: 'fairStatusPanel', acao: 'fairEdit' });
}

// Documentos
{
  const t = team(1);
  const d = base({ ...t, fair_doc_rule: [{ id: 'r', fairId: FID, types: ['Seguro'] }] });
  const p = one(d, 'documentos', '1 documento obrigatório em falta');
  assert.ok(p, JSON.stringify(texts(d, 'documentos')));
  assert.equal(p.gravidade, 'critico');
  assert.deepEqual(texts(base({ files: [], cost: [] }), 'documentos'), ['Sem ficheiros anexados']);
}

// Presenças e Encerramento dependem da data.
assert.deepEqual(texts(base(), 'presencas'), []);
assert.deepEqual(texts(base(), 'presencas', '2026-12-03'), ['Sem registos de presença']);
assert.deepEqual(texts(base(), 'encerramento'), []);
assert.deepEqual(texts(base(), 'encerramento', '2026-12-10'), ['Relatório pós-feira em falta']);
assert.deepEqual(
  texts(base({ fair_closeout: [{ id: 'z', fairId: FID }] }), 'encerramento', '2026-12-10'),
  [],
);

// Feira completa: tudo em dia.
{
  const t = team(1);
  const full = base({
    ...t,
    fair: { ...base().fair, staffingNeeds: [{ role: 'Montador', required: 1 }] },
    truck: [{ id: 'k', fairId: FID, status: 'Adjudicado', plate: 'AA' }],
    travel: [{ id: 'v', fairId: FID, workerIds: ['w0'], passengerStatus: { w0: 'Emitida' } }],
    accommodation: [
      { id: 's', fairId: FID, status: 'Adjudicado', rooms: [{ id: 'r', type: 'SINGLE', workerIds: ['w0'] }] },
    ],
  });
  const s = fairStatus(full, { today });
  const notOk = Object.entries(s.areas).filter(([, a]) => a.estado !== 'ok');
  assert.deepEqual(notOk, [], JSON.stringify(s.pendencias.map((p) => `${p.area}: ${p.texto}`)));
  assert.equal(s.semaforo.label, 'Em dia');
}

console.log('PASS fair-status-areas-smoke');
