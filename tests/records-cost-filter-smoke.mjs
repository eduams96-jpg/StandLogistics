// GET /api/records/invoice?costId=… devolve só as faturas desse custo; sem costId, tudo (contrato antigo).
import assert from 'node:assert/strict';
import { startServer } from './e2e/helpers/server.mjs';
import { apiClient } from './e2e/helpers/session.mjs';

const server = await startServer({ name: 'records-cost-filter' });
try {
  const api = await apiClient(server);
  const post = (type, json) => api.call(`/records/${type}`, { method: 'POST', json });
  await post('invoice', { id: 'i1', costId: 'cA', amount: 1, status: 'Aguardando' });
  await post('invoice', { id: 'i2', costId: 'cB', amount: 2, status: 'Aguardando' });
  await post('invoice', { id: 'i3', costId: 'cA', amount: 3, status: 'Paga' });
  const ids = async (q) => (await api.call(`/records/invoice${q}`)).items.map((i) => i.id).sort();
  assert.deepEqual(await ids('?costId=cA'), ['i1', 'i3']);
  assert.deepEqual(await ids('?costId=cB'), ['i2']);
  assert.deepEqual(await ids('?costId=nada'), []);
  assert.deepEqual(await ids(''), ['i1', 'i2', 'i3']);
  console.log('PASS records-cost-filter-smoke');
} finally {
  await server.stop();
}
