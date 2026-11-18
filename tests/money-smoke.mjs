// Modelo único do dinheiro de uma feira (public/modules/money/): rubricas, totais, faturas, origens.
import assert from 'node:assert/strict';
import { RUBRICS, RUBRIC_BY_KEY, OTHER, rubricOf } from '../public/modules/money/rubrics.js';
import { fairMoney } from '../public/modules/money/fair-money.js';
import { derive } from '../public/modules/fair-status/derive.js';
import { financeSectionHtml } from '../public/modules/fair-page/sections/finance.js';
import { readFileSync } from 'node:fs';
import { saveDirectRubricAmount } from '../public/modules/money/direct-amount.js';
import {
  moneyRowsForExport,
  costCsvRows,
  comparisonRows,
  fairCapaAndCostsPrintHtml,
} from '../public/modules/money/export.js';
import {
  financeFairRows,
  financeFairsHtml,
  financeFairsOverviewHtml,
} from '../public/modules/money/finance-fairs.js';
import { moneyRoute, normalizePage, MONEY_TABS } from '../public/modules/money-page/routes.js';

const today = '2026-11-17';
const OFFICIAL = [
  'Camiões',
  'Empilhador',
  'Armazenamento',
  'Antecipações',
  'Porta Paletes Elétrico / Manual Lift',
  'Hotel',
  'Despesas de Mobilidade',
  'Viagens',
];
const fair = { id: 'f1', name: 'Feira' };
const sum = (list, k) => list.reduce((s, x) => s + x[k], 0);
const rub = (fm, label) => fm.rubricas.find((r) => r.rubrica === label);

// Rubricas
assert.deepEqual(
  RUBRICS.map((r) => r.label),
  OFFICIAL,
);
assert.equal(RUBRICS[4].short, 'Porta-Paletes');
assert.ok(RUBRICS.every((r) => r.id && r.hint));
assert.equal(RUBRIC_BY_KEY.trucks, 'Camiões');
assert.equal(RUBRIC_BY_KEY.flights, 'Viagens');
assert.equal(RUBRIC_BY_KEY.travel, 'Viagens');
assert.equal(RUBRIC_BY_KEY.pallet_lift, 'Porta Paletes Elétrico / Manual Lift');
assert.equal(OTHER, 'Outras despesas');
assert.equal(rubricOf({ category: ' Hotel ' }), 'Hotel');
assert.equal(rubricOf({ rubric: 'Viagens' }), 'Viagens');
assert.equal(rubricOf({ category: 'Outros' }), OTHER);
assert.equal(rubricOf({}), OTHER);

// Feira vazia: 8 rubricas pela ordem oficial, tudo a 0, sem "Outras despesas".
const empty = fairMoney({ fair }, { today });
assert.deepEqual(
  empty.rubricas.map((r) => r.rubrica),
  OFFICIAL,
);
for (const r of empty.rubricas) {
  for (const k of ['orcamentado', 'adjudicado', 'gasto', 'comprometido', 'faturado', 'saldo'])
    assert.equal(r[k], 0);
  assert.deepEqual(r.linhas, []);
  assert.deepEqual(r.linhasOrcamento, []);
}
assert.deepEqual(empty.totais, {
  orcamentado: 0,
  adjudicado: 0,
  gasto: 0,
  comprometido: 0,
  faturado: 0,
  pago: 0,
  porPagar: 0,
  saldo: 0,
});
assert.deepEqual(empty.faturasSemCusto, []);
assert.deepEqual(empty.vencidas, []);
assert.deepEqual(empty.semFatura, []);
assert.deepEqual(fairMoney({}, { today }).totais, empty.totais, 'sem fair não rebenta');

// Categoria fora das 8 → "Outras despesas"; soma das rubricas = total.
const other = fairMoney(
  {
    fair,
    cost: [
      { id: 'c0', fairId: 'f1', category: 'Outros', amount: 100 },
      { id: 'cH', fairId: 'f1', category: 'Hotel', amount: 50 },
    ],
  },
  { today },
);
assert.equal(other.rubricas.length, 9);
assert.equal(other.rubricas[8].rubrica, OTHER);
assert.equal(other.rubricas[8].gasto, 100);
assert.equal(other.rubricas[8].comprometido, 100);
assert.equal(other.totais.comprometido, sum(other.rubricas, 'comprometido'));
assert.equal(other.totais.comprometido, 150);

// Adjudicado vs gasto.
const stage = fairMoney(
  {
    fair,
    cost: [
      { id: 'a', fairId: 'f1', category: 'Camiões', amount: 1000, costStage: 'Adjudicado' },
      { id: 'b', fairId: 'f1', category: 'Camiões', amount: '200' },
    ],
  },
  { today },
);
const cam = rub(stage, 'Camiões');
assert.equal(cam.adjudicado, 1000);
assert.equal(cam.gasto, 200);
assert.equal(cam.comprometido, 1200);
assert.equal(cam.linhas.find((l) => l.id === 'a').estado, 'Adjudicado');
assert.equal(cam.linhas.find((l) => l.id === 'b').estado, 'Gasto');
assert.equal(stage.totais.adjudicado, 1000);
assert.equal(stage.totais.gasto, 200);

// Origem e nome da origem.
const orig = fairMoney(
  {
    fair,
    truck: [{ id: 't1', company: 'Transportes Ribeirão' }],
    accommodation: [{ id: 'h1', hotel: 'Hotel Sol' }],
    travel: [{ id: 'v1', origin: 'Porto', destination: 'Paris', company: 'TAP' }],
    fair_transport_doc: [{ id: 'q1', docType: 'freight_quote', carrier: 'Frete Lda' }],
    supplier: [{ id: 's1', name: 'Fornecedor Um' }],
    project: [{ id: 'p1', projectName: 'Stand A' }],
    cost: [
      {
        id: 'c1',
        fairId: 'f1',
        category: 'Camiões',
        amount: 10,
        linkedEntityType: 'truck',
        linkedEntityId: 't1',
        supplierId: 's1',
      },
      {
        id: 'c2',
        fairId: 'f1',
        category: 'Hotel',
        amount: 10,
        linkedEntityType: 'accommodation',
        linkedEntityId: 'h1',
      },
      {
        id: 'c3',
        fairId: 'f1',
        category: 'Viagens',
        amount: 10,
        linkedEntityType: 'travel',
        linkedEntityId: 'v1',
      },
      {
        id: 'c4',
        fairId: 'f1',
        category: 'Camiões',
        amount: 10,
        linkedEntityType: 'freight_quote',
        linkedEntityId: 'q1',
      },
      { id: 'c5', fairId: 'f1', category: 'Empilhador', amount: 10, isDirectRubricEntry: true },
      {
        id: 'c6',
        fairId: 'f1',
        category: 'Armazenamento',
        amount: 10,
        vendor: 'Armazéns X',
        projectId: 'p1',
        description: 'Vazios',
      },
      {
        id: 'c7',
        fairId: 'f1',
        category: 'Camiões',
        amount: 10,
        linkedEntityType: 'truck',
        linkedEntityId: 'gone',
        vendor: 'Antigo',
      },
    ],
  },
  { today },
);
const line = (id) => orig.rubricas.flatMap((r) => r.linhas).find((l) => l.id === id);
assert.equal(line('c1').origem, 'camiao');
assert.equal(line('c1').origemNome, 'Transportes Ribeirão');
assert.equal(line('c1').fornecedor, 'Fornecedor Um');
assert.equal(line('c1').fornecedorId, 's1', 'id do fornecedor para abrir o perfil');
assert.equal(line('c6').fornecedorId, '', 'sem supplierId → sem id');
assert.equal(line('c2').origem, 'alojamento');
assert.equal(line('c2').origemNome, 'Hotel Sol');
assert.equal(line('c3').origem, 'viagem');
assert.equal(line('c3').origemNome, 'Porto → Paris');
assert.equal(line('c4').origem, 'cotacao_frete');
assert.equal(line('c4').origemNome, 'Frete Lda');
assert.equal(line('c5').origem, 'direto');
assert.equal(line('c6').origem, 'manual');
assert.equal(line('c6').fornecedor, 'Armazéns X');
assert.equal(line('c6').projeto, 'Stand A');
assert.equal(line('c6').descricao, 'Vazios');
assert.equal(line('c7').origemNome, 'Antigo', 'sem entidade → vendor');
// data.suppliers também serve.
const sup2 = fairMoney(
  {
    fair,
    suppliers: [{ id: 's1', name: 'Via suppliers' }],
    cost: [{ id: 'x', fairId: 'f1', category: 'Hotel', amount: 1, supplierId: 's1' }],
  },
  { today },
);
assert.equal(rub(sup2, 'Hotel').linhas[0].fornecedor, 'Via suppliers');

// Várias faturas num custo (sinal + restante): parcial, pago, porPagar, vencida.
const inv = fairMoney(
  {
    fair,
    cost: [
      { id: 'k1', fairId: 'f1', category: 'Camiões', amount: 1000, costStage: 'Adjudicado' },
      { id: 'k2', fairId: 'f1', category: 'Hotel', amount: 500 },
      { id: 'k3', fairId: 'f1', category: 'Hotel', amount: 0 },
    ],
    invoice: [
      {
        id: 'i1',
        fairId: 'f1',
        costId: 'k1',
        number: 'FT 1',
        amount: 400,
        status: 'Paga',
        dueDate: '2026-10-01',
      },
      {
        id: 'i2',
        fairId: 'f1',
        costId: 'k1',
        number: 'FT 2',
        amount: 300,
        status: 'Recebida',
        dueDate: '2026-11-16T00:00',
      },
      {
        id: 'i3',
        fairId: 'f1',
        costId: 'k2',
        number: 'FT 3',
        amount: 500,
        status: 'Pago',
        dueDate: '2026-11-01',
      },
      {
        id: 'i4',
        fairId: 'f1',
        costId: 'k2',
        number: 'FT 4',
        amount: 0,
        status: 'Aguardando',
        dueDate: '2026-11-17',
      },
    ],
  },
  { today },
);
const k1 = rub(inv, 'Camiões').linhas[0];
assert.equal(k1.faturas.length, 2);
assert.equal(k1.estadoFatura, 'parcial');
assert.deepEqual(Object.keys(k1.faturas[0]).sort(), [
  'costId',
  'estado',
  'id',
  'numero',
  'pago',
  'valor',
  'vencida',
  'vencimento',
]);
assert.deepEqual(k1.faturas[0], {
  id: 'i1',
  costId: 'k1',
  numero: 'FT 1',
  valor: 400,
  estado: 'Paga',
  pago: true,
  vencimento: '2026-10-01',
  vencida: false,
});
assert.equal(k1.faturas[1].vencida, true);
assert.equal(rub(inv, 'Camiões').faturado, 700);
assert.equal(rub(inv, 'Camiões').pago, 400);
assert.equal(rub(inv, 'Hotel').linhas.find((l) => l.id === 'k2').estadoFatura, 'faturado');
assert.equal(rub(inv, 'Hotel').linhas.find((l) => l.id === 'k3').estadoFatura, 'sem');
assert.equal(inv.totais.faturado, 1200);
assert.equal(inv.totais.pago, 900);
assert.equal(inv.totais.porPagar, 300);
assert.deepEqual(
  inv.vencidas.map((f) => f.id),
  ['i2'],
  'vence hoje não está vencida; paga não está vencida',
);
assert.deepEqual(inv.semFatura, [], 'k3 tem valor 0 → não conta');

const one = fairMoney(
  {
    fair,
    cost: [{ id: 'k1', fairId: 'f1', category: 'Camiões', amount: 1000 }],
    invoice: [
      { id: 'i1', fairId: 'f1', costId: 'k1', amount: 400, status: 'Paga' },
      { id: 'i2', fairId: 'f1', costId: 'k1', amount: 300, status: 'Recebida', dueDate: '2026-11-10' },
    ],
  },
  { today },
);
assert.equal(one.totais.faturado, 700);
assert.equal(one.totais.pago, 400);
assert.equal(one.totais.porPagar, 300);
assert.equal(rub(one, 'Camiões').linhas[0].estadoFatura, 'parcial');
assert.deepEqual(
  one.vencidas.map((f) => f.id),
  ['i2'],
);

// Faturas sem custo e de custos de outra feira.
const loose = fairMoney(
  {
    fair,
    cost: [
      { id: 'mine', fairId: 'f1', category: 'Hotel', amount: 100 },
      { id: 'theirs', fairId: 'f2', category: 'Hotel', amount: 999 },
    ],
    invoice: [
      { id: 'n1', fairId: 'f1', amount: 50, status: 'Paga' },
      { id: 'n2', fairId: 'f1', costId: 'theirs', amount: 30, status: 'Recebida', dueDate: '2026-01-01' },
      { id: 'n3', fairId: 'f2', costId: 'mine', amount: 1000, status: 'Paga' },
      { id: 'n4', fairId: 'f1', costId: 'mine', amount: 20, status: 'Validada', archived: true },
    ],
  },
  { today },
);
assert.deepEqual(
  loose.faturasSemCusto.map((f) => f.id),
  ['n1', 'n2'],
);
assert.equal(loose.totais.faturado, 80);
assert.equal(loose.totais.pago, 50);
assert.equal(loose.totais.porPagar, 30);
assert.equal(loose.totais.comprometido, 100, 'custo de outra feira não conta');
assert.equal(rub(loose, 'Hotel').faturado, 0);
assert.deepEqual(
  loose.vencidas.map((f) => f.id),
  ['n2'],
);
assert.deepEqual(
  loose.semFatura.map((l) => l.id),
  ['mine'],
);

// Arquivados ignorados; semFatura.
const arch = fairMoney(
  {
    fair,
    cost: [
      { id: 'z1', fairId: 'f1', category: 'Hotel', amount: 100, archived: true },
      { id: 'z2', fairId: 'f1', category: 'Viagens', amount: 40 },
      { id: 'z3', fairId: 'f1', category: 'Camiões', amount: 60 },
    ],
    budget: [{ id: 'bz', fairId: 'f1', category: 'Hotel', amount: 300, archived: true }],
    invoice: [{ id: 'iz', fairId: 'f1', costId: 'z3', amount: 60, status: 'Recebida' }],
  },
  { today },
);
assert.equal(rub(arch, 'Hotel').comprometido, 0);
assert.equal(rub(arch, 'Hotel').orcamentado, 0);
assert.equal(arch.totais.comprometido, 100);
assert.deepEqual(
  arch.semFatura.map((l) => l.id),
  ['z2'],
);

// Orçamento: linhas por stand e linha direta somam; saldo = orçamentado − comprometido.
const bud = fairMoney(
  {
    fair,
    project: [{ id: 'p1', projectName: 'Stand A' }],
    budget: [
      {
        id: 'b1',
        fairId: 'f1',
        category: 'Hotel',
        amount: 800,
        isStandBudget: true,
        projectId: 'p1',
        description: 'Stand A',
      },
      { id: 'b2', fairId: 'f1', category: 'Hotel', amount: 200, isDirectRubricEntry: true },
      { id: 'b3', fairId: 'f1', category: 'Diversos', amount: 50 },
    ],
    cost: [{ id: 'c', fairId: 'f1', category: 'Hotel', amount: 1300 }],
  },
  { today },
);
const hotel = rub(bud, 'Hotel');
assert.equal(hotel.orcamentado, 1000);
assert.equal(hotel.saldo, -300);
assert.deepEqual(hotel.linhasOrcamento[0], {
  id: 'b1',
  descricao: 'Stand A',
  projeto: 'Stand A',
  valor: 800,
  direto: false,
});
assert.equal(hotel.linhasOrcamento[1].direto, true);
assert.equal(rub(bud, OTHER).orcamentado, 50);
assert.equal(bud.totais.orcamentado, 1050);
assert.equal(bud.totais.saldo, 1050 - 1300);
assert.equal(bud.totais.orcamentado, sum(bud.rubricas, 'orcamentado'));

// "O que falta" e ficha leem os mesmos totais de fairMoney.
{
  const data = {
    fair: { id: 'f1', eventEnd: '2026-11-10' },
    budget: [{ id: 'b', fairId: 'f1', category: 'Hotel', amount: 1000 }],
    cost: [
      { id: 'c1', fairId: 'f1', category: 'Hotel', amount: 400, costStage: 'Adjudicado' },
      { id: 'c2', fairId: 'f1', category: 'Outros', amount: 100 },
      { id: 'cx', fairId: 'f2', category: 'Hotel', amount: 999 },
    ],
    invoice: [
      { id: 'i', fairId: 'f1', costId: 'c2', amount: 100, status: 'Pendente', dueDate: '2026-11-01' },
    ],
  };
  const fm = fairMoney(data, { today });
  const dd = derive(data, { today });
  assert.deepEqual(dd.money.totais, fm.totais);
  assert.equal(dd.budget, fm.totais.orcamentado);
  assert.equal(dd.committed, fm.totais.comprometido);
  assert.equal(dd.committed, 500);
  assert.equal(dd.money.vencidas.length, 1);
  const html = financeSectionHtml({
    d: data,
    r: { budget: 0 },
    money: fm,
    esc: String,
    euro: (n) => `${n}€`,
  });
  assert.match(html, /data-money-total="orcamentado" class="">1000€/);
  assert.match(html, /data-money-total="saldo" class="good">500€/);
  assert.match(html, /data-money-total="porPagar" class="">100€/);
  // "Outros" aparece em "Outras despesas", só de leitura (sem campos).
  const other = html.slice(html.indexOf('data-money-rubric="Outras despesas"'));
  assert.ok(
    other.length > 40 && !/<input/.test(other.split('data-money-lines')[0]),
    'Outras despesas sem inputs',
  );
  // Faturas sem custo: bloco próprio depois das rubricas, com o chip editável de cada uma.
  assert.ok(!html.includes('data-money-loose'), 'sem faturas sem custo → sem bloco');
  const loose = {
    ...data,
    invoice: [...data.invoice, { id: 'iz', fairId: 'f1', amount: 45, number: 'FT Z' }],
  };
  const looseHtml = financeSectionHtml({
    d: loose,
    r: {},
    money: fairMoney(loose, { today }),
    esc: String,
    euro: String,
  });
  const block = looseHtml.slice(looseHtml.indexOf('data-money-loose'));
  assert.ok(
    looseHtml.indexOf('data-money-loose') > looseHtml.lastIndexOf('data-money-rubric='),
    'depois das rubricas',
  );
  assert.match(block, /Faturas sem custo/);
  assert.match(block, /data-money-invoice="iz"[^>]*>FT Z · 45 · por pagar/);
  // Sem permissão de edição: sem "+ Fatura" e os chips das faturas não abrem o formulário.
  const ro = financeSectionHtml({
    d: loose,
    r: {},
    money: fairMoney(loose, { today }),
    esc: String,
    euro: String,
    canEdit: false,
  });
  assert.ok(!/data-money-invoice/.test(ro), 'só de leitura: sem data-money-invoice(-new)');
  assert.match(ro, /FT Z · 45 · por pagar/);
  assert.match(looseHtml, /data-money-invoice-new=/);
  const ui = readFileSync(new URL('../public/modules/fair-project-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /money,closeout,canEdit/, 'a ficha passa canEdit a v');
  assert.match(ui, /fairMoney\(d,/);
}

// Adjudicado/Gasto escrito abaixo das linhas ligadas: a direta fica a 0 e o resultado diz quanto somam (§10.8).
{
  const calls = [];
  const api = async (u, o) => calls.push([u, o]);
  const linked = { id: 'c', fairId: 'f1', category: 'Camiões', amount: 2650, linkedEntityType: 'truck' };
  const direct = { id: 'd', fairId: 'f1', category: 'Camiões', amount: 50, isDirectRubricEntry: true };
  const base = { fairId: 'f1', rubricLabel: 'Camiões', kind: 'cost', api };
  assert.deepEqual(await saveDirectRubricAmount({ ...base, amount: 100, costs: [linked] }), {
    direto: 0,
    ligadas: 2650,
    abaixo: true,
  });
  assert.equal(calls.length, 0, 'sem linha direta e alvo 0 → nada a gravar');
  const r = await saveDirectRubricAmount({ ...base, amount: 100, costs: [linked, direct] });
  assert.equal(r.abaixo, true);
  assert.equal(calls[0][1].json.amount, 0);
  const ok = await saveDirectRubricAmount({ ...base, amount: 3000, costs: [linked, direct] });
  assert.deepEqual(ok, { direto: 350, ligadas: 2650, abaixo: false });
}

// Exportação (CSV/impressão da ficha) e Comparativo Multi-Feira leem fairMoney.
{
  const data = {
    fair,
    budget: [
      { id: 'b1', fairId: 'f1', category: 'Camiões', amount: 3000 },
      { id: 'b2', fairId: 'f2', category: 'Camiões', amount: 999 },
    ],
    cost: [
      { id: 'k1', fairId: 'f1', category: 'Camiões', amount: 2650, costStage: 'Adjudicado' },
      { id: 'k2', fairId: 'f1', category: 'Outros', amount: 120 },
      { id: 'k3', fairId: 'f2', category: 'Outros', amount: 40 },
      { id: 'k4', category: 'Hotel', amount: 77 },
    ],
    invoice: [{ id: 'i1', fairId: 'f1', costId: 'k1', amount: 1000, status: 'Recebida' }],
  };
  const rows = moneyRowsForExport(fairMoney(data));
  assert.equal(rows.length, 9);
  assert.equal(rows[8].rubrica, OTHER);
  assert.equal(rows[8].comprometido, 120);
  const cam = rows.find((r) => r.rubrica === 'Camiões');
  assert.deepEqual(
    [cam.orcamentado, cam.adjudicado, cam.gasto, cam.comprometido, cam.faturado, cam.saldo],
    [3000, 2650, 0, 2650, 1000, 350],
  );
  assert.equal(moneyRowsForExport(fairMoney({ fair })).length, 8, 'sem "Outras despesas" quando vazia');

  const csv = costCsvRows(fairMoney({ ...data, cost: data.cost.filter((c) => c.fairId === 'f1') }));
  assert.equal(csv[0].at(-1), 'Faturado (€)');
  assert.deepEqual(csv[0].slice(0, 6), [
    'Rubrica Oficial',
    'Orçamentado (€)',
    'Adjudicado (€)',
    'Gasto Real (€)',
    'Total Comprometido (€)',
    'Saldo (€)',
  ]);
  assert.ok(csv.some((r) => r[0] === OTHER && r[4] === '120.00'));
  const tot = csv.at(-1);
  assert.deepEqual(
    [tot[0], tot[1], tot[4], tot[5], tot[6]],
    ['TOTAL GLOBAL', '3000.00', '2770.00', '230.00', '1000.00'],
  );

  // Comparativo: "Outros" fica em `outras`; registos sem fairId não contam em nenhuma feira.
  const cmp = comparisonRows([fair, { id: 'f2', name: 'B' }, { id: 'f3', archived: true }], {
    budgets: data.budget,
    costs: data.cost,
    invoices: data.invoice,
  });
  assert.equal(cmp.length, 2, 'feiras arquivadas ficam de fora');
  assert.equal(cmp[0].porRubrica['Camiões'], 2650);
  assert.equal(cmp[0].porRubrica.Hotel, 0);
  assert.equal(cmp[0].outras, 120);
  assert.equal(cmp[0].total, 2770);
  assert.equal(cmp[0].orcamentado, 3000);
  assert.equal(cmp[0].saldo, 230);
  assert.equal(cmp[1].outras, 40);
  assert.equal(cmp[1].total, 40);

  // Financeiro › Por feira: totais de fairMoney por feira; só o filtro de feira conta; "Sem feira" soma simples.
  const fairs = [
    { id: 'f1', name: 'A', buildStart: '2026-12-01' },
    { id: 'f2', name: 'B', buildStart: '2026-12-09' },
  ];
  const over = financeFairRows({ fairs, budgets: data.budget, costs: data.cost, invoices: data.invoice });
  assert.deepEqual(
    over.map((r) => r.id),
    ['f2', 'f1', ''],
  );
  const a = over.find((r) => r.id === 'f1');
  assert.deepEqual(
    [a.orcamentado, a.adjudicado, a.gasto, a.comprometido, a.faturado, a.saldo, a.pct],
    [3000, 2650, 120, 2770, 1000, 230, 92],
  );
  const none = over.find((r) => r.id === '');
  assert.equal(none.name, 'Sem feira');
  assert.equal(none.gasto, 77);
  const b = over.find((r) => r.id === 'f2');
  assert.equal(b.pct, 4, '40 / 999');
  const only = financeFairRows({
    fairs,
    budgets: data.budget,
    costs: data.cost,
    invoices: data.invoice,
    fairId: 'f1',
  });
  assert.deepEqual(
    only.map((r) => r.id),
    ['f1'],
  );
  // Faturas sem fairId não contam em nenhuma feira (como a ficha, que só carrega as faturas com fair_id), §10.3.
  const orphan = [...data.invoice, { id: 'i9', costId: 'k1', amount: 500, status: 'Recebida' }];
  const fin = financeFairRows({ fairs, budgets: data.budget, costs: data.cost, invoices: orphan });
  assert.equal(fin.find((r) => r.id === 'f1').faturado, 1000, 'Financeiro: fatura sem fairId fica de fora');
  const cmpOrphan = comparisonRows([fair], { budgets: data.budget, costs: data.cost, invoices: orphan });
  assert.equal(cmpOrphan[0].faturado, 1000, 'Comparativo: fatura sem fairId fica de fora');
  // Sem orçamento: gastar alguma coisa é Execução 100% (vermelho); sem nada, 0 (não divide por zero).
  const noBudget = financeFairRows({ fairs, budgets: [], costs: [{ id: 'z', fairId: 'f1', amount: 50 }] });
  assert.equal(noBudget[0].pct, 100);
  assert.match(financeFairsHtml(noBudget, { esc: String, euro: String, fmtDate: String }), /fin-bar over/);
  const zero = financeFairRows({ fairs, budgets: [], costs: [{ id: 'z', fairId: 'f1', amount: 0 }] });
  assert.equal(zero[0].pct, 0);
  // Feira só com faturas também tem linha (Faturado), e a "Sem feira" não aparece por causa delas.
  const invOnly = financeFairRows({
    fairs,
    invoices: [{ id: 'q', fairId: 'f2', amount: 70, status: 'Recebida' }],
  });
  assert.deepEqual(
    invOnly.map((r) => [r.id, r.faturado]),
    [['f2', 70]],
  );
  assert.deepEqual(financeFairRows({ fairs, budgets: [], costs: [] }), []);
}
// Exportação: "Faturas sem custo" (só Faturado) antes do TOTAL GLOBAL → TOTAL Faturado = soma das linhas.
{
  const fair = { id: 'f1', name: 'A' };
  const data = {
    budget: [
      {
        id: 'b1',
        fairId: 'f1',
        category: 'Camiões',
        amount: 1000,
        isStandBudget: true,
        description: 'Camiões · Stand A',
      },
      {
        id: 'b2',
        fairId: 'f1',
        category: 'Camiões',
        amount: 500,
        isStandBudget: true,
        description: 'Camiões',
      },
      { id: 'b3', fairId: 'f1', category: 'Hotel', amount: 200 },
    ],
    cost: [{ id: 'k1', fairId: 'f1', category: 'Camiões', amount: 800 }],
    invoice: [
      { id: 'i1', fairId: 'f1', costId: 'k1', amount: 300, status: 'Recebida' },
      { id: 'i2', fairId: 'f1', amount: 45.5, status: 'Recebida' },
    ],
  };
  const fm = fairMoney({ ...data, fair });
  const csv = costCsvRows(fm);
  const sc = csv.at(-2);
  assert.deepEqual(sc, ['Faturas sem custo', '', '', '', '', '', '45.50']);
  assert.equal(csv.at(-1)[6], '345.50');
  const sumFat = csv.slice(1, -1).reduce((s, r) => s + Number(r[6] || 0), 0);
  assert.equal(sumFat.toFixed(2), csv.at(-1)[6], 'TOTAL Faturado = soma das linhas');
  assert.ok(
    !costCsvRows(fairMoney({ fair, ...data, invoice: [data.invoice[0]] })).some(
      (r) => r[0] === 'Faturas sem custo',
    ),
  );

  // Folha de impressão: sub-linhas por stand ("Stand A", "Geral da feira") e "Faturas sem custo" antes do TOTAL.
  const html = fairCapaAndCostsPrintHtml(fair, [], data, { showCapa: false });
  assert.ok(html.includes('↳ Stand A'));
  assert.ok(html.includes('↳ Geral da feira'));
  assert.ok(!html.includes('2. '), 'só custos: sem numeração');
  const iCam = html.indexOf('<b>Camiões</b>');
  const iHotel = html.indexOf('<b>Hotel</b>');
  assert.ok(
    iCam < html.indexOf('↳ Stand A') && html.indexOf('↳ Geral da feira') < iHotel,
    'sub-linhas debaixo da rubrica',
  );
  const iSem = html.indexOf('<b>Faturas sem custo</b>');
  assert.ok(iSem > 0 && iSem < html.indexOf('TOTAL GLOBAL'));
  assert.ok(!fairCapaAndCostsPrintHtml(fair, [], { ...data, invoice: [] }).includes('Faturas sem custo'));

  // Financeiro › Por feira vazio: o texto diz se há feira escolhida.
  const fmt = { esc: String, euro: String, fmtDate: String };
  assert.match(financeFairsHtml([], fmt), /Sem orçamentos nem custos\.</);
  assert.match(
    financeFairsHtml([], { ...fmt, fairId: 'f1' }),
    /Sem orçamentos nem custos para a feira escolhida\./,
  );
  assert.match(financeFairsOverviewHtml({ fairs: [fair], fairId: 'f1' }, fmt), /para a feira escolhida/);
}
// Várias faturas por custo (sinal + restante): o custo vem de TODAS as faturas ligadas, não só da última.
{
  const { costPatchFromInvoices } = await import('../public/modules/money/invoice-sync.js');
  const { invoiceStatusPlan } = await import('../public/modules/procurement-ops.js');
  const cost = { id: 'c1', fairId: 'f1', amount: 2650, costStage: 'Adjudicado' };
  const inv = (id, amount, status, extra = {}) => ({
    id,
    costId: 'c1',
    amount,
    status,
    number: `FT ${id}`,
    adjudicatedAmount: 2650,
    ...extra,
  });
  const pick = (p) => p && [p.costStage, p.amount];
  // Uma só fatura: igual ao invoiceStatusPlan de hoje.
  for (const status of ['Paga', 'Validada', 'Aguardando', 'Recebida']) {
    const one = inv('a', 1000, status);
    const old = invoiceStatusPlan(one, cost, status).cost;
    const p = costPatchFromInvoices(cost, [one]);
    assert.deepEqual(pick(p), [old.costStage, old.amount], `uma fatura ${status}`);
    assert.equal(p.invoiceId, old.invoiceId);
  }
  // Sinal Paga + restante Aguardando: Adjudicado 2650 (mesmo com o custo já reescrito para 1000).
  const dep = inv('a', 1000, 'Paga', { createdAt: '2026-11-01' });
  const bal = inv('b', 1650, 'Aguardando', { createdAt: '2026-11-02', adjudicatedAmount: 1000 });
  const rewritten = { ...cost, amount: 1000, costStage: 'Gasto', adjudicatedAmount: 2650 };
  assert.deepEqual(pick(costPatchFromInvoices(cost, [dep, bal])), ['Adjudicado', 2650]);
  assert.deepEqual(pick(costPatchFromInvoices(rewritten, [bal, dep])), ['Adjudicado', 2650]);
  // O custo reescrito sem adjudicatedAmount guardado: a base vem da primeira fatura.
  const legacy = { ...cost, amount: 1000, costStage: 'Gasto' };
  assert.deepEqual(pick(costPatchFromInvoices(legacy, [bal, dep])), ['Adjudicado', 2650]);
  assert.equal(costPatchFromInvoices(cost, [dep, bal]).adjudicatedAmount, 2650);
  // As duas pagas: Gasto 2650.
  const both = costPatchFromInvoices(rewritten, [dep, { ...bal, status: 'Paga' }]);
  assert.deepEqual(pick(both), ['Gasto', 2650]);
  assert.equal(both.invoiceId, 'b');
  // Faturas acima do custo: Adjudicado = soma; Gasto = soma.
  const big = [dep, { ...bal, amount: 2000 }];
  assert.deepEqual(pick(costPatchFromInvoices(cost, big)), ['Adjudicado', 3000]);
  assert.deepEqual(
    pick(
      costPatchFromInvoices(
        cost,
        big.map((x) => ({ ...x, status: 'Paga' })),
      ),
    ),
    ['Gasto', 3000],
  );
  // Arquivadas e de outros custos não contam; sem faturas → null.
  assert.deepEqual(pick(costPatchFromInvoices(cost, [dep, { ...bal, archived: true }])), ['Gasto', 1000]);
  assert.deepEqual(pick(costPatchFromInvoices(cost, [dep, { ...bal, costId: 'x' }])), ['Gasto', 1000]);
  assert.equal(costPatchFromInvoices(cost, []), null);
}
// Nome do CSV com a data local (não UTC).
{
  const src = readFileSync(new URL('../public/modules/money/export.js', import.meta.url), 'utf8');
  assert.ok(!/toISOString\(\)\.slice\(0, 10\)/.test(src), 'export.js ainda usa a data UTC');
  assert.match(src, /localDay/);
}
// Página Dinheiro (v0.59): finance/procurement abrem money no separador guardado; "flow" passou a "Por feira".
{
  const f = (o) => (k) => o[k] ?? '';
  assert.deepEqual(MONEY_TABS, ['fairs', 'budget', 'cost', 'rfq', 'inv', 'history']);
  assert.deepEqual(moneyRoute('finance', f({ finTab: 'budget' })), { tab: 'budget' });
  assert.deepEqual(moneyRoute('finance', f({ finTab: 'inv' })), { tab: 'fairs' });
  assert.deepEqual(moneyRoute('procurement', f({ procTab: 'flow' })), { tab: 'fairs' });
  assert.deepEqual(moneyRoute('procurement', f({ procTab: 'history' })), { tab: 'history' });
  assert.deepEqual(moneyRoute('money', f({ moneyTab: 'cost' })), { tab: 'cost' });
  assert.deepEqual(moneyRoute('money', f({ moneyTab: 'nada' })), { tab: 'fairs' });
  assert.equal(moneyRoute('travel', f({})), null);
  // Tipos de registo como rotas: o separador do registo, qualquer que seja o guardado.
  const saved = f({ moneyTab: 'rfq', procTab: 'rfq', finTab: 'fairs' });
  assert.deepEqual(
    ['invoice', 'rfq', 'cost', 'budget'].map((t) => moneyRoute(t, saved).tab),
    ['inv', 'rfq', 'cost', 'budget'],
  );
  assert.deepEqual(['finance', 'procurement', 'money', 'fairs'].map(normalizePage), [
    'money',
    'money',
    'money',
    'fairs',
  ]);
  // "Por feira" com a coluna Pago (Sem feira: 0).
  const rows = financeFairRows({
    fairs: [{ id: 'p1', name: 'P' }],
    costs: [
      { id: 'c', fairId: 'p1', amount: 100 },
      { id: 'n', amount: 5 },
    ],
    invoices: [{ id: 'i', fairId: 'p1', costId: 'c', amount: 100, status: 'Paga' }],
  });
  assert.deepEqual(
    rows.map((r) => [r.id, r.pago]),
    [
      ['p1', 100],
      ['', 0],
    ],
  );
  assert.match(financeFairsHtml(rows, { esc: String, euro: String, fmtDate: String }), /<th>Pago<\/th>/);
}
console.log('money-smoke: OK');
