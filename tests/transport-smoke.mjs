// Modelo puro do transporte (public/modules/transport/): pernas, adjudicação, camiões e documentos.
import assert from 'node:assert/strict';
import { fairTransport } from '../public/modules/transport/fair-transport.js';
import { quoteLegs, voltaIncluida, buildFreightQuotesModel } from '../public/modules/transport/quotes.js';
import { truckLeg, transportDocKind } from '../public/modules/transport/legs.js';

const fair = { id: 'f1', eventEnd: '2026-03-15', dismantleEnd: '2026-03-16' };
const today = '2026-03-01';
const run = (data) => fairTransport({ fair, ...data }, { today });
const quote = (o) => ({ id: 'q1', docType: 'freight_quote', carrier: 'Riva', ...o });

// Sem nada
{
  const t = run({});
  assert.equal(t.pernas.ida.estado, 'sem_transporte');
  assert.equal(t.pernas.volta.aplicavel, true);
  assert.deepEqual(t.totais, {
    camioes: 0,
    porAdjudicar: 0,
    semMatricula: 0,
    semDocumento: 0,
    cotacoesSemDecisao: 0,
  });
  assert.equal(t.custoADobrar, false);
  assert.deepEqual(t.danos, { total: 0, abertos: 0 });
}
// Feira sem desmontagem
assert.equal(
  fairTransport({ fair: { id: 'f2', eventEnd: '2026-03-15' } }, { today }).pernas.volta.aplicavel,
  false,
);

// quoteLegs / voltaIncluida
assert.deepEqual(quoteLegs({ exportPrice: 1000 }), ['ida']);
assert.deepEqual(quoteLegs({ exportPrice: 1000, importPrice: 900 }), ['ida', 'volta']);
assert.deepEqual(quoteLegs({ priceBase: 500 }), ['ida']);
const riva = { exportPrice: 1750, importPrice: 0, route: 'Riva (Exportação e Importação)' };
assert.deepEqual(quoteLegs(riva), ['ida', 'volta']);
assert.equal(voltaIncluida(riva), true);
assert.deepEqual(quoteLegs({ ...riva, includesReturn: false }), ['ida']);
assert.equal(voltaIncluida({ ...riva, includesReturn: false }), false);
assert.deepEqual(quoteLegs({ importPrice: 900 }), ['volta']);

// precoPerna com sobretaxa; volta incluída vale 0
{
  const m = buildFreightQuotesModel({
    transportDocs: [
      quote({ id: 'a', exportPrice: 1000, importPrice: 500, surchargePct: 10 }),
      quote({ id: 'b', ...riva }),
      quote({ id: 'c', priceBase: 800, surchargePct: 5 }),
    ],
  });
  const [a, b, c] = m.quotes;
  assert.deepEqual(a.precoPerna, { ida: 1100, volta: 550 });
  assert.equal(a.priceTotal, 1650);
  assert.deepEqual(b.precoPerna, { ida: 1750, volta: 0 });
  assert.equal(b.voltaIncluida, true);
  assert.deepEqual(c.precoPerna, { ida: 840, volta: 0 });
  assert.deepEqual(c.pernas, ['ida']);
}

// truckLeg
assert.equal(truckLeg({ leg: 'volta', date: '2026-03-01' }, fair), 'volta');
assert.equal(truckLeg({ date: '2026-03-20' }, fair), 'volta');
assert.equal(truckLeg({ date: '2026-03-15T23:00' }, fair), 'ida');

// Duas cotações Recebidas
{
  const t = run({
    fair_transport_doc: [
      quote({ id: 'a', exportPrice: 1850, route: 'X (Exportação e Importação)' }),
      quote({ id: 'b', exportPrice: 1750, route: 'Y (Exportação e Importação)' }),
    ],
  });
  assert.equal(t.pernas.ida.estado, 'em_cotacao');
  assert.equal(t.pernas.ida.cotacoes, 2);
  assert.equal(t.pernas.ida.melhorPreco, 1750);
  assert.equal(t.pernas.volta.estado, 'em_cotacao');
  assert.equal(t.totais.porAdjudicar, 2);
  assert.equal(t.totais.cotacoesSemDecisao, 2);
}

// Fixture Exporiva: cotação adjudicada, camião vazio sem data nem matrícula
{
  const t = run({
    fair_transport_doc: [quote({ id: 'teste', carrier: 'teste', status: 'Adjudicada', ...riva })],
    truck: [{ id: 't1', company: '', status: 'Em Cotação' }],
  });
  const { ida, volta } = t.pernas;
  assert.equal(ida.estado, 'adjudicado');
  assert.equal(ida.adjudicacao.via, 'cotacao');
  assert.equal(ida.adjudicacao.quoteId, 'teste');
  assert.equal(ida.adjudicacao.valor, 1750);
  assert.equal(volta.estado, 'adjudicado');
  assert.equal(volta.adjudicacao.valor, 0);
  assert.equal(volta.adjudicacao.incluida, true);
  assert.equal(ida.adjudicacao.incluida, false);
  assert.equal(ida.camioes[0].viaCotacao, true);
  assert.equal(ida.camioes[0].adjudicado, true);
  assert.equal(t.totais.porAdjudicar, 0);
  assert.equal(t.totais.semMatricula, 1);
  assert.equal(t.totais.cotacoesSemDecisao, 0);
}

// Camião adjudicado sem cotação
{
  const t = run({
    truck: [{ id: 't1', company: 'Trans', status: 'Adjudicado', costAmount: 2650, plate: 'AA-00-BB' }],
  });
  assert.equal(t.pernas.ida.estado, 'pronto');
  assert.equal(t.pernas.ida.adjudicacao.via, 'camiao');
  assert.equal(t.pernas.ida.adjudicacao.valor, 2650);
  assert.equal(t.pernas.ida.camioes[0].viaCotacao, false);
}

// Camião ligado a uma cotação ativa nunca é adjudicação via camião
{
  const t = run({
    fair_transport_doc: [quote({ id: 'q1', exportPrice: 1000 })],
    truck: [{ id: 't1', status: 'Adjudicado', quoteId: 'q1' }],
  });
  assert.equal(t.pernas.ida.adjudicacao, null);
  assert.equal(t.pernas.ida.estado, 'em_cotacao');
}

// Camião ligado a uma cotação Recusada ou apagada deixa de contar como adjudicação
{
  const t = run({
    fair_transport_doc: [
      quote({ id: 'q1', status: 'Recusada', exportPrice: 1000 }),
      quote({ id: 'q2', exportPrice: 1200 }),
    ],
    truck: [{ id: 't1', status: 'Adjudicado', quoteId: 'q1', plate: 'AA' }],
  });
  assert.equal(t.pernas.ida.adjudicacao, null);
  assert.equal(t.pernas.ida.estado, 'em_cotacao');
  assert.equal(t.pernas.ida.camioes[0].adjudicado, false);
  assert.equal(t.pernas.ida.camioes[0].viaCotacao, false);
  assert.equal(t.totais.semDocumento, 0);
  const gone = run({ truck: [{ id: 't1', status: 'Adjudicado', quoteId: 'apagada', plate: 'AA' }] });
  assert.equal(gone.pernas.ida.adjudicacao, null);
  assert.equal(gone.pernas.ida.camioes[0].adjudicado, false);
  assert.equal(gone.pernas.ida.estado, 'em_cotacao');
}

// Camião ligado a uma cotação adjudicada que não cobre a sua perna não conta como adjudicado
{
  const only = quote({ id: 'q1', status: 'Adjudicada', exportPrice: 1000, includesReturn: false });
  const t = run({
    fair_transport_doc: [only],
    truck: [{ id: 't1', leg: 'volta', status: 'Adjudicado', quoteId: 'q1', plate: 'AA' }],
  });
  assert.equal(t.pernas.ida.estado, 'adjudicado');
  assert.equal(t.pernas.volta.adjudicacao, null);
  assert.equal(t.pernas.volta.camioes[0].adjudicado, false);
  assert.equal(t.pernas.volta.camioes[0].viaCotacao, false);
  assert.equal(t.totais.semDocumento, 0);
  // na perna que a cotação cobre continua adjudicado
  const ok = run({
    fair_transport_doc: [only],
    truck: [{ id: 't1', leg: 'ida', status: 'Adjudicado', quoteId: 'q1', plate: 'AA' }],
  });
  assert.equal(ok.pernas.ida.camioes[0].adjudicado, true);
  assert.equal(ok.pernas.ida.camioes[0].viaCotacao, true);
}

// Camião de volta por campo leg
{
  const t = run({ truck: [{ id: 't1', leg: 'volta' }] });
  assert.equal(t.pernas.volta.camioes.length, 1);
  assert.equal(t.pernas.ida.camioes.length, 0);
}

// Data da perna: camião; senão quadro de adjudicação
{
  const f = {
    ...fair,
    adjudicationTable: [
      { service: 'Exportação', loadDate: '2026-03-10' },
      { service: 'Importação', loadDate: '2026-03-17' },
    ],
  };
  const t = fairTransport({ fair: f, truck: [{ id: 't1', date: '2026-03-09T08:00' }] }, { today });
  assert.equal(t.pernas.ida.data, '2026-03-09');
  assert.equal(t.pernas.volta.data, '2026-03-17');
  assert.equal(run({}).pernas.ida.data, '');
}

// Custo a dobrar
{
  const base = {
    fair_transport_doc: [quote({ id: 'q1', status: 'Adjudicada', exportPrice: 1000 })],
    truck: [{ id: 't1', status: 'Adjudicado' }],
    cost: [{ id: 'c1', linkedEntityType: 'freight_quote', linkedEntityId: 'q1' }],
  };
  assert.equal(run(base).custoADobrar, false);
  const dup = {
    ...base,
    cost: [...base.cost, { id: 'c2', linkedEntityType: 'truck', linkedEntityId: 't1' }],
  };
  assert.equal(run(dup).custoADobrar, true);
  // Só uma cotação adjudicada conta: Recebida + custo de camião não é dobro.
  const recebida = {
    ...dup,
    fair_transport_doc: [quote({ id: 'q1', status: 'Recebida', exportPrice: 1000 })],
  };
  assert.equal(run(recebida).custoADobrar, false);
}

// Documentos
{
  const truck = [
    { id: 't1', status: 'Adjudicado', plate: 'AA' },
    { id: 't2', archived: true },
  ];
  const docs = [
    { id: 'd1', docType: 'CMR / Guia Internacional', ref: 'CMR1', truckId: 't1' },
    { id: 'd2', docType: 'Passe / Autorização de Pavilhão' },
    { id: 'd3', docType: 'CMR / Guia Internacional', truckId: 't2' },
    { id: 's', docType: 'support_van' },
    { id: 'c', docType: 'cargo_damage_claim' },
    { id: 'q', docType: 'freight_quote', exportPrice: 10 },
    { id: 'r', docType: 'Time-Slot Cais' },
    { id: 'x', docType: 'CMR', truckId: 't1', archived: true },
  ];
  const t = run({ truck, fair_transport_doc: docs });
  assert.equal(t.pernas.ida.camioes.length, 1);
  assert.equal(t.pernas.ida.camioes[0].documentos.length, 1);
  assert.equal(t.pernas.ida.camioes[0].documentos[0].ref, 'CMR1');
  assert.deepEqual(
    t.documentosGerais.map((d) => d.id),
    ['d2', 'd3'],
  );
  assert.equal(t.carrinhas, 1);
  assert.equal(t.recinto, 1);
  assert.equal(t.totais.semDocumento, 0);
  assert.equal(run({ truck, fair_transport_doc: [] }).totais.semDocumento, 1);
  const noPlate = [{ id: 't1', status: 'Adjudicado' }];
  assert.equal(run({ truck: noPlate }).totais.semDocumento, 0);
  assert.equal(transportDocKind({ docType: 'Guia de Transporte Nacional' }), 'documento');
  assert.equal(transportDocKind({ docType: 'x', gate: 'P3' }), 'recinto');
  assert.equal(transportDocKind({ docType: 'Empilhador' }), 'recinto');
}

// Danos
{
  const t = run({
    fair_transport_doc: [
      { id: 'a', docType: 'cargo_damage_claim', status: 'Pendente / Em Peritagem' },
      { id: 'b', docType: 'cargo_damage_claim', status: 'Sinistro Encerrado' },
    ],
  });
  assert.deepEqual(t.danos, { total: 2, abertos: 1 });
}

// Arquivados
{
  const t = run({
    truck: [{ id: 't1', archived: true, status: 'Adjudicado' }],
    fair_transport_doc: [
      quote({ exportPrice: 1000, archived: true }),
      { id: 'd', docType: 'CMR', archived: true },
    ],
  });
  assert.equal(t.pernas.ida.estado, 'sem_transporte');
  assert.equal(t.cotacoes.length, 0);
  assert.equal(t.documentosGerais.length, 0);
  assert.equal(t.totais.camioes, 0);
}

console.log('transport-smoke OK');
