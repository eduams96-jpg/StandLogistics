// Custos ligados a entidades adjudicadas (auditoria v0.89, C1/C2), pelo servidor real:
// eliminar uma viagem/camião/cotação em qualquer ecrã leva o custo; um custo com fatura nunca é apagado.
import assert from 'node:assert/strict';
import { startServer } from './e2e/helpers/server.mjs';
import { apiClient } from './e2e/helpers/session.mjs';

const server = await startServer({ name: 'linked-costs' });
try {
  const api = await apiClient(server);
  const post = (type, json) => api.call(`/records/${type}`, { method: 'POST', json });
  const del = (type, id) => api.call(`/records/${type}/${id}`, { method: 'DELETE' });
  const adjudicate = (json) =>
    api.call('/adjudications/cost', { method: 'POST', json: { fairId: 'F1', ...json } });
  const costs = async () => (await api.call('/records/cost?fairId=F1')).items;

  await post('fair', { id: 'F1', name: 'Feira de teste' });

  // 1. Eliminar uma viagem adjudicada (ex.: lista Viagens) leva o custo ligado.
  await post('travel', { id: 'T1', fairId: 'F1', origin: 'LIS', destination: 'FRA' });
  const r1 = await adjudicate({ rubricKey: 'travel', entityType: 'travel', entityId: 'T1', amount: 480 });
  assert.equal(r1.item.costStage, 'Adjudicado');
  assert.equal(r1.created, true);
  const d1 = await del('travel', 'T1');
  assert.deepEqual(d1.linkedCosts, { kept: [], deleted: [r1.item.id] });
  assert.equal((await costs()).length, 0);

  // 2. Camião eliminado em Transportes com custo já faturado: o custo fica "Gasto", sem ligação.
  await post('truck', { id: 'K1', fairId: 'F1', company: 'TransLousada' });
  const r2 = await adjudicate({ rubricKey: 'trucks', entityType: 'truck', entityId: 'K1', amount: 2650 });
  await post('invoice', { id: 'I1', fairId: 'F1', costId: r2.item.id, amount: 2650, status: 'Paga' });
  const d2 = await del('truck', 'K1');
  assert.deepEqual(d2.linkedCosts, { kept: [r2.item.id], deleted: [] });
  const [kept] = await costs();
  assert.equal(kept.id, r2.item.id);
  assert.equal(kept.costStage, 'Gasto');
  assert.equal(kept.linkedEntityType, undefined);
  assert.equal(kept.releasedFrom.id, 'K1');

  // 3. Desadjudicar um alojamento faturado não apaga o custo; readjudicar não reescreve o valor faturado.
  await post('accommodation', { id: 'H1', fairId: 'F1', hotel: 'Messe Hotel' });
  const r3 = await adjudicate({
    rubricKey: 'hotel',
    entityType: 'accommodation',
    entityId: 'H1',
    amount: 900,
  });
  await post('invoice', { id: 'I2', fairId: 'F1', costId: r3.item.id, amount: 950, status: 'Por pagar' });
  const again = await adjudicate({
    rubricKey: 'hotel',
    entityType: 'accommodation',
    entityId: 'H1',
    amount: 1200,
  });
  assert.deepEqual(again.kept, [r3.item.id]);
  assert.equal(again.item.amount, 900);
  const off = await adjudicate({
    rubricKey: 'hotel',
    entityType: 'accommodation',
    entityId: 'H1',
    amount: 0,
    isAdjudicated: false,
  });
  assert.deepEqual(off.kept, [r3.item.id]);
  assert.equal((await costs()).find((c) => c.id === r3.item.id).costStage, 'Gasto');

  // 4. Diagnóstico: um custo ligado a uma entidade inexistente é reportado.
  await post('cost', {
    id: 'C_ORF',
    fairId: 'F1',
    amount: 10,
    costStage: 'Adjudicado',
    linkedEntityType: 'travel',
    linkedEntityId: 'NAO_EXISTE',
  });
  const diag = await api.call('/diagnostics');
  assert.ok(diag.issues.some((x) => x.kind === 'orphan_linked_cost' && x.id === 'C_ORF'));

  // 5. Pedidos inválidos são recusados sem escrever nada.
  await assert.rejects(adjudicate({ entityType: 'nave', entityId: 'x', amount: 1 }));
  console.log('PASS linked-costs-smoke');
} finally {
  await server.stop();
}
