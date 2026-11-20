// Hoje: os totais do cabeçalho (stats) e as linhas das feiras vêm do mesmo modelo (todayCounts):
// tarefas "Não aplicável" não contam, nem para os cartões nem para o total.
import assert from 'node:assert/strict';
import { startServer } from './e2e/helpers/server.mjs';
import { apiClient } from './e2e/helpers/session.mjs';
import { createFair } from './e2e/helpers/fixtures.mjs';

const server = await startServer({ name: 'today-counts' });
try {
  const api = await apiClient(server);
  const post = async (type, json) => (await api.call(`/records/${type}`, { method: 'POST', json })).item;
  const fair = await createFair(api, { name: 'Feira Contagens' });
  await post('task', { fairId: fair.id, title: 'Aberta', state: 'Por fazer' });
  await post('task', { fairId: fair.id, title: 'Não se aplica', state: 'Não aplicável' });
  await post('task', { fairId: fair.id, title: 'Feita', state: 'Concluído' });
  const today = await api.call('/operations/today');
  const rows = today.command.fairs;
  const sum = (k) => rows.reduce((z, x) => z + Number(x[k] || 0), 0);
  assert.equal(rows.find((x) => x.fairId === fair.id).openPoints, 1);
  assert.equal(today.stats.openPoints, sum('openPoints'), 'stats.openPoints = soma das linhas');
  assert.equal(today.stats.pendingTravel, sum('pendingTravel'), 'stats.pendingTravel = soma das linhas');
  console.log('PASS today-counts-smoke');
} finally {
  await server.stop();
}
