// O relatório de compras do servidor (/procurement/overview) usa os mesmos números do modelo de dinheiro
// (/money/overview = fairMoney por feira): totais, linhas por feira e a soma das categorias.
import assert from 'node:assert/strict';
import { startServer } from './e2e/helpers/server.mjs';
import { apiClient } from './e2e/helpers/session.mjs';
import { createFair } from './e2e/helpers/fixtures.mjs';

const server = await startServer({ name: 'procurement-report-same' });
try {
  const api = await apiClient(server);
  const post = async (type, json) => (await api.call(`/records/${type}`, { method: 'POST', json })).item;
  const a = await createFair(api, { name: 'Feira A', eventStart: '2026-12-01', eventEnd: '2026-12-03' });
  const b = await createFair(api, { name: 'Feira B', eventStart: '2026-12-10', eventEnd: '2026-12-12' });
  for (const [f, k] of [
    [a, 1],
    [b, 2],
  ]) {
    await post('budget', { fairId: f.id, category: 'Hotel', amount: 3000 * k });
    await post('budget', { fairId: f.id, category: 'Camiões', amount: 2000 * k });
    const c1 = await post('cost', { fairId: f.id, category: 'Hotel', costStage: 'Gasto', amount: 1200 * k });
    await post('cost', { fairId: f.id, category: 'Camiões', costStage: 'Adjudicado', amount: 900 * k });
    await post('invoice', { fairId: f.id, costId: c1.id, amount: 1200 * k, status: 'Paga' });
  }
  const { overview } = await api.call('/procurement/workspace');
  const { totals, fairs } = await api.call('/money/overview');
  const t = overview.totals;
  assert.deepEqual(
    [t.planned, t.awarded, t.spent, t.invoiced, t.paid, t.remaining, t.committed],
    [
      totals.orcamentado,
      totals.adjudicado,
      totals.gasto,
      totals.faturado,
      totals.pago,
      totals.saldo,
      totals.comprometido,
    ],
  );
  for (const row of overview.fairs) {
    const m = fairs.find((x) => x.fairId === row.fairId).money.totais;
    assert.deepEqual(
      [row.planned, row.awarded, row.spent, row.invoiced, row.paid, row.remaining],
      [m.orcamentado, m.adjudicado, m.gasto, m.faturado, m.pago, m.saldo],
      row.name,
    );
  }
  assert.equal(overview.fairs.length, 2);
  const sum = (k) => Math.round(overview.categories.reduce((s, c) => s + c[k], 0) * 100) / 100;
  assert.deepEqual([sum('planned'), sum('awarded'), sum('spent')], [t.planned, t.awarded, t.spent]);
  console.log('PASS procurement-report-same-numbers-smoke');
} finally {
  await server.stop();
}
