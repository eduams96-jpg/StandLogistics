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

// Transportes (por perna: fairTransport)
// A base não tem desmontagem: só a ida é aplicável.
assert.deepEqual(texts(base(), 'transportes'), ['Sem transporte de ida']);
{
  const dism = { ...base().fair, dismantleStart: '2026-12-09', dismantleEnd: '2026-12-10' };
  const d = base({ fair: dism });
  assert.deepEqual(texts(d, 'transportes'), ['Sem transporte de ida', 'Sem transporte de volta']);
  const v = one(d, 'transportes', 'Sem transporte de volta');
  assert.equal(v.fase, 'fechar');
  assert.equal(one(d, 'transportes', 'Sem transporte de ida').fase, 'preparar');
  assert.deepEqual(v.abrir, { seccao: 'fairSecTransport', acao: 'fairTransportPanelBtn', passo: 'cotacoes' });
  const volta = base({
    fair: dism,
    truck: [{ id: 'kv', fairId: FID, leg: 'volta', status: 'Em Cotação', date: '2026-12-10' }],
  });
  const pv = one(volta, 'transportes', 'Transporte de volta por adjudicar');
  assert.equal(pv.fase, 'fechar');
  assert.equal(pv.abrir.passo, 'adjudicacao');
}
{
  const open = base({ truck: [{ id: 'k1', fairId: FID, status: 'Em Cotação', date: '2026-12-01' }] });
  const p = one(open, 'transportes', 'Transporte de ida por adjudicar');
  assert.equal(p.fase, 'preparar');
  assert.deepEqual(p.abrir, {
    seccao: 'fairSecTransport',
    acao: 'fairTransportPanelBtn',
    passo: 'adjudicacao',
  });
  const d = base({
    truck: [
      { id: 'k2', fairId: FID, status: 'Adjudicado', date: '2026-12-01' },
      { id: 'k3', fairId: FID, status: 'Em Cotação', archived: true },
    ],
  });
  assert.deepEqual(texts(d, 'transportes'), ['1 camião sem matrícula']);
  const m = one(d, 'transportes', '1 camião sem matrícula');
  assert.equal(m.prazo, '2026-11-29');
  assert.equal(m.fase, 'preparar');
  assert.deepEqual(m.abrir, { seccao: 'fairSecTransport', acao: 'fairTransportPanelBtn', passo: 'camioes' });
  const ok = base({ truck: [{ id: 'k', fairId: FID, status: 'Adjudicado', plate: 'AA-00-BB' }] });
  assert.deepEqual(texts(ok, 'transportes'), ['1 camião sem documento de transporte']);
  const doc = one(ok, 'transportes', '1 camião sem documento de transporte');
  assert.equal(doc.gravidade, 'info');
  assert.equal(doc.fase, 'montar');
  assert.deepEqual(doc.abrir, { seccao: 'fairSecTransport', acao: 'fairAddTransportDoc' });
  const withDoc = base({
    truck: [{ id: 'k', fairId: FID, status: 'Adjudicado', plate: 'AA-00-BB' }],
    fair_transport_doc: [{ id: 'd1', fairId: FID, truckId: 'k', docType: 'CMR' }],
  });
  assert.deepEqual(texts(withDoc, 'transportes'), []);
}
{
  // Adjudicada por cotação, sem camião ligado.
  const d = base({
    fair_transport_doc: [
      {
        id: 'q1',
        fairId: FID,
        docType: 'freight_quote',
        carrier: 'Riva',
        status: 'Adjudicada',
        exportPrice: 900,
      },
    ],
  });
  const p = one(d, 'transportes', 'Ida adjudicada sem camião');
  assert.ok(p);
  assert.equal(p.abrir.passo, 'camioes');
  assert.equal(p.fase, 'preparar');
}
{
  // Exporiva: camião adjudicado sem matrícula, sem "por adjudicar".
  const d = base({
    truck: [{ id: 'k', fairId: FID, company: 'Lousada', status: 'Adjudicado', date: '2026-12-01' }],
  });
  const t = texts(d, 'transportes');
  assert.ok(t.includes('1 camião sem matrícula'));
  assert.ok(!t.some((x) => /por adjudicar/.test(x)));
  assert.ok(!t.some((x) => /sem documento/.test(x)));
}
{
  // Camião ligado a uma cotação Recusada: a ida volta a "por adjudicar".
  const d = base({
    fair_transport_doc: [
      { id: 'q1', fairId: FID, docType: 'freight_quote', carrier: 'R', status: 'Recusada', exportPrice: 9 },
    ],
    truck: [{ id: 'k', fairId: FID, status: 'Adjudicado', quoteId: 'q1', plate: 'AA', date: '2026-12-01' }],
  });
  const t = texts(d, 'transportes');
  assert.ok(t.includes('Transporte de ida por adjudicar'), t.join('|'));
  assert.ok(!t.some((x) => /sem documento/.test(x)));
}
{
  // Sem documento: só adjudicados com matrícula, ida em "montar" e volta em "fechar".
  const dism = { ...base().fair, dismantleStart: '2026-12-09', dismantleEnd: '2026-12-10' };
  const d = base({
    fair: dism,
    truck: [
      { id: 'a', fairId: FID, status: 'Adjudicado', plate: 'AA', leg: 'ida' },
      { id: 'b', fairId: FID, status: 'Adjudicado', plate: 'BB', leg: 'volta' },
      { id: 'c', fairId: FID, status: 'Adjudicado', leg: 'volta' },
    ],
  });
  const docs = d.fair && texts(d, 'transportes').filter((x) => /sem documento/.test(x));
  assert.equal(docs.length, 2);
  const fases = fairStatus(d, { today })
    .pendencias.filter((p) => /sem documento/.test(p.texto))
    .map((p) => p.fase);
  assert.deepEqual(fases.sort(), ['fechar', 'montar']);
}
{
  const dobro = base({
    fair_transport_doc: [
      {
        id: 'q1',
        fairId: FID,
        docType: 'freight_quote',
        carrier: 'Riva',
        status: 'Adjudicada',
        exportPrice: 900,
      },
    ],
    truck: [{ id: 'k', fairId: FID, status: 'Adjudicado', plate: 'AA' }],
    cost: [
      ...base().cost,
      { id: 'c2', fairId: FID, linkedEntityType: 'freight_quote', linkedEntityId: 'q1' },
      { id: 'c3', fairId: FID, linkedEntityType: 'truck', linkedEntityId: 'k' },
    ],
  });
  const p = one(dobro, 'transportes', 'Transporte com custo a dobrar');
  assert.equal(p.fase, 'preparar');
  assert.deepEqual(p.abrir, { seccao: 'fairSecFinance' });
  const dano = base({
    fair_transport_doc: [{ id: 'x1', fairId: FID, docType: 'cargo_damage_claim', status: 'Pendente' }],
  });
  const pd = one(dano, 'transportes', '1 dano de carga em aberto');
  assert.equal(pd.fase, 'fechar');
  assert.deepEqual(pd.abrir, { seccao: 'fairSecTransport', acao: 'fairCargoClaimsBtn' });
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

// Viagens: voo de volta em falta (só com pelo menos uma ida registada)
{
  const done = { w0: 'Emitida', w1: 'Emitida' };
  const ida = { id: 'i', fairId: FID, date: '2026-12-01', workerIds: ['w0', 'w1'], passengerStatus: done };
  const volta = { id: 'r', fairId: FID, date: '2026-12-09', workerIds: ['w0'], passengerStatus: done };
  const d = base({ ...team(2), travel: [ida, volta] });
  const p = one(d, 'viagens', '1 pessoa sem voo de volta');
  assert.ok(p, JSON.stringify(texts(d, 'viagens')));
  assert.equal(p.gravidade, 'atencao');
  assert.equal(p.fase, 'preparar');
  assert.equal(p.abrir.seccao, 'fairSecTeam');
  assert.ok(
    !texts(base({ ...team(2), travel: [{ ...volta }] }), 'viagens').some((t) => /sem voo de volta/.test(t)),
  );
  assert.deepEqual(texts(base({ ...team(2), travel: [] }), 'viagens'), ['Sem viagens registadas']);
}

// Equipa: pessoas fora da equipa com viagem ou quarto
{
  const t = team(1);
  const d = base({
    ...t,
    workers: [...t.workers, { id: 'pedro', name: 'Pedro' }],
    accommodation: [
      {
        id: 's',
        fairId: FID,
        status: 'Adjudicado',
        rooms: [{ id: 'r', type: 'SINGLE', workerIds: ['pedro'] }],
      },
    ],
  });
  const p = one(d, 'equipa', '1 pessoa fora da equipa com viagem ou quarto');
  assert.ok(p, JSON.stringify(texts(d, 'equipa')));
  assert.equal(p.gravidade, 'info');
  assert.equal(p.fase, 'preparar');
  assert.equal(p.abrir.seccao, 'fairSecTeam');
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

// Orçamento: faturas vencidas e custos adjudicados sem fatura (lidos de fairMoney).
{
  const fin = { seccao: 'fairSecFinance', acao: 'fairFinanceDetail' };
  const inv = (id, dueDate, status = 'Pendente') => ({
    id,
    fairId: FID,
    costId: 'c1',
    amount: 50,
    dueDate,
    status,
  });
  const vencida = base({ invoice: [inv('i1', '2026-11-01')] });
  const p = one(vencida, 'orcamento', '1 fatura vencida por pagar');
  assert.ok(p, JSON.stringify(texts(vencida, 'orcamento')));
  assert.equal(p.gravidade, 'critico');
  assert.equal(p.fase, 'fechar');
  assert.equal(p.prazo, '2026-11-01');
  assert.deepEqual(p.abrir, fin);
  const duas = base({ invoice: [inv('i1', '2026-11-05'), inv('i2', '2026-10-20'), inv('i3', '2026-12-30')] });
  assert.equal(one(duas, 'orcamento', '2 faturas vencidas por pagar')?.prazo, '2026-10-20');
  const paga = base({ invoice: [inv('i1', '2026-11-01', 'Paga')] });
  assert.deepEqual(texts(paga, 'orcamento'), []);
  // Custo adjudicado sem fatura: só depois do fim da feira.
  assert.deepEqual(texts(base(), 'orcamento'), []);
  const after = '2026-12-10';
  assert.deepEqual(texts(base(), 'orcamento', after), ['1 custo adjudicado sem fatura']);
  const q = one(base(), 'orcamento', '1 custo adjudicado sem fatura', after);
  assert.equal(q.gravidade, 'info');
  assert.equal(q.fase, 'fechar');
  assert.deepEqual(q.abrir, fin);
  const dois = base({
    cost: [
      { id: 'c1', fairId: FID, amount: 100, costStage: 'Adjudicado' },
      { id: 'c2', fairId: FID, amount: 200, costStage: 'Adjudicado' },
      { id: 'c3', fairId: FID, amount: 300 },
    ],
  });
  assert.deepEqual(texts(dois, 'orcamento', after), ['2 custos adjudicados sem fatura']);
  assert.deepEqual(texts(base({ invoice: [inv('i1', '2027-01-30')] }), 'orcamento', after), []);
  // Custo de categoria fora das rubricas ("Outros") conta para o orçamento ultrapassado.
  const outros = base({
    budget: [{ id: 'b', fairId: FID, category: 'Hotel', amount: 1000 }],
    cost: [
      { id: 'c', fairId: FID, category: 'Hotel', amount: 900 },
      { id: 'o', fairId: FID, category: 'Outros', amount: 300 },
    ],
  });
  assert.deepEqual(texts(outros, 'orcamento'), ['Orçamento ultrapassado em 200,00 €']);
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
