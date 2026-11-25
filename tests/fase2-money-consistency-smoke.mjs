// Auditoria F2.1/F2.2: os mesmos números em Dinheiro, Análises, Central de Adjudicações e /api/dashboard,
// uma só definição de "feira ativa", rent-a-car reconhecido pelo fairMoney e moeda configurada nos textos.
import assert from 'node:assert/strict';
import { startServer } from './e2e/helpers/server.mjs';
import { apiClient } from './e2e/helpers/session.mjs';
import { isActiveFair } from '../public/modules/fair-status/active.js';
import { fairMoney } from '../public/modules/money/fair-money.js';
import { adjudicatedByOrigin } from '../public/modules/fair-page/sections/adjudications.js';
import { formatMoney, setCurrency } from '../public/modules/money/currency.js';
import { deleteImpactText } from '../public/modules/delete-confirm.js';

// Feira ativa: uma só regra.
assert.equal(isActiveFair({ state: 'Em preparação' }), true);
for (const f of [
  { archived: true },
  { isClosed: true },
  { state: 'Concluída' },
  { state: 'Cancelada' },
  null,
])
  assert.equal(isActiveFair(f), false, JSON.stringify(f));

// Rent-a-car: o custo ligado a um fair_transport_doc 'support_van' tem origem própria.
const ws = {
  fair: { id: 'F' },
  fair_transport_doc: [{ id: 'V1', fairId: 'F', docType: 'support_van', rentalCompany: 'Sixt' }],
  cost: [
    {
      id: 'c1',
      fairId: 'F',
      amount: 300,
      costStage: 'Adjudicado',
      linkedEntityType: 'support_van',
      linkedEntityId: 'V1',
    },
    { id: 'c2', fairId: 'F', amount: 50, costStage: 'Gasto' },
    { id: 'c3', fairId: 'F', amount: 70, costStage: 'Adjudicado' },
  ],
};
const fm = fairMoney(ws);
const line = fm.rubricas.flatMap((r) => r.linhas).find((l) => l.id === 'c1');
assert.equal(line.origem, 'rent_a_car');
assert.equal(line.origemNome, 'Sixt');
const byOrigin = adjudicatedByOrigin(fm);
assert.equal(byOrigin.rent_a_car, 300);
assert.equal(byOrigin.outros, 70, 'custos "Gasto" não contam como adjudicados');

// Moeda configurada.
setCurrency('GBP');
assert.match(formatMoney(12.5), /12,50\s£/);
assert.match(
  deleteImpactText('Eliminar?', [{ costsDeleted: [10], costsKept: [], attachments: 2 }]),
  /10,00\s£[\s\S]*2 anexos/,
);
setCurrency('EUR');

const server = await startServer({ name: 'fase2-money' });
try {
  const api = await apiClient(server);
  const post = (type, json) => api.call(`/records/${type}`, { method: 'POST', json });
  await post('fair', { id: 'F1', name: 'Feira 2026', eventStart: '2026-05-10', state: 'Em preparação' });
  await post('fair', { id: 'F2', name: 'Feira cancelada', eventStart: '2026-06-10', state: 'Cancelada' });
  await post('budget', { id: 'B1', fairId: 'F1', amount: 1000, category: 'Transportes' });
  await post('cost', {
    id: 'K1',
    fairId: 'F1',
    amount: 400,
    costStage: 'Adjudicado',
    category: 'Transportes',
  });
  await post('cost', { id: 'K2', fairId: 'F1', amount: 100, costStage: 'Gasto', category: 'Transportes' });
  await post('cost', { id: 'K3', fairId: 'F1', amount: 999, costStage: 'Gasto', archived: true });
  await post('cost', {
    id: 'K4',
    fairId: 'F1',
    amount: 20,
    costStage: 'Gasto',
    category: 'Rubrica inventada',
  });

  const money = (await api.call('/money/overview')).fairs.find((f) => f.fairId === 'F1').money.totais;
  const analytics = (await api.call('/analytics?year=2026')).fairs.find((f) => f.id === 'F1');
  assert.equal(analytics.budget, money.orcamentado);
  assert.equal(analytics.adjudicated, money.adjudicado);
  assert.equal(analytics.spent, money.gasto, 'Análises ignora custos arquivados, como o Dinheiro');
  const categories = (await api.call('/analytics?year=2026')).categories.map((c) => c.name);
  assert.ok(!categories.includes('Rubrica inventada'), 'Análises agrupa por rubrica oficial');

  const dash = await api.call('/dashboard');
  assert.equal(dash.activeFairs, 1, 'feira Cancelada não é ativa');
  assert.equal(dash.spent, money.gasto);
  assert.equal(dash.adjudicated, money.adjudicado);
  console.log('PASS fase2-money-consistency-smoke');
} finally {
  await server.stop();
}
