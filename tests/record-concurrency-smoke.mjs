// Concorrência otimista (auditoria F2.3): um PATCH feito sobre uma versão antiga já não apaga
// alterações de outra pessoa. Campos diferentes juntam-se; o mesmo campo dos dois lados dá 409.
import assert from 'node:assert/strict';
import { startServer } from './e2e/helpers/server.mjs';
import { apiClient } from './e2e/helpers/session.mjs';
import { mergeStalePatch, clientRevision } from '../app/record-merge.mjs';

// Função pura.
assert.deepEqual(mergeStalePatch({ current: { a: 2, b: 1 }, base: { a: 1, b: 1 }, body: { a: 1, b: 5 } }), {
  merged: { a: 2, b: 5 },
  conflict: [],
});
assert.deepEqual(mergeStalePatch({ current: { a: 2 }, base: { a: 1 }, body: { a: 3 } }).conflict, ['a']);
assert.deepEqual(mergeStalePatch({ current: { a: 2 }, base: { a: 1 }, body: { a: 2 } }).conflict, []);
assert.deepEqual(
  mergeStalePatch({ current: { a: 2 }, base: { a: 1 }, body: { a: 3 }, lastWriteWins: true }).merged,
  { a: 3 },
);
assert.deepEqual(mergeStalePatch({ current: { a: 2 }, base: null, body: { a: 3 } }).conflict, ['*']);
assert.equal(clientRevision({ headers: { 'if-match': '"4"' } }, { _rev: 2 }), 4);
assert.equal(clientRevision({ headers: {} }, { _rev: 2 }), 2);
assert.equal(clientRevision({ headers: {} }, {}), 0);

const server = await startServer({ name: 'record-concurrency' });
try {
  const ana = await apiClient(server);
  await ana.call('/users', {
    method: 'POST',
    json: { email: 'rui@example.test', displayName: 'Rui', role: 'editor', password: 'segredo-do-rui-1' },
  });
  const rui = await apiClient({
    ...server,
    login: { email: 'rui@example.test', password: 'segredo-do-rui-1' },
  });
  const patch = (who, json) => who.call('/records/travel/T1', { method: 'PATCH', json });

  const created = (
    await ana.call('/records/travel', { method: 'POST', json: { id: 'T1', origin: 'LIS', notes: '' } })
  ).item;
  assert.equal(created._rev, 1);

  // Os dois abriram a mesma versão (rev 1). A Ana muda a origem; o Rui grava as notas com o objeto antigo.
  const a = await patch(ana, { ...created, origin: 'OPO' });
  assert.equal(a.item._rev, 2);
  const r = await patch(rui, { ...created, notes: 'Lugar à janela' });
  assert.equal(r.item.origin, 'OPO', 'a origem da Ana não se perde');
  assert.equal(r.item.notes, 'Lugar à janela');
  assert.equal(r.item._rev, 3);

  // O Rui volta a mudar a origem a partir da versão antiga: conflito, nada é gravado.
  await assert.rejects(patch(rui, { ...created, origin: 'FAO' }), /409.*record_conflict.*origin/);
  assert.equal((await ana.call('/records/travel/T1')).item.origin, 'OPO');

  // A mesma pessoa a gravar duas vezes com o mesmo objeto antigo (gravação automática): vale a última.
  const base = (await ana.call('/records/travel/T1')).item;
  await patch(ana, { ...base, origin: 'MAD' });
  const again = await patch(ana, { ...base, origin: 'BCN' });
  assert.equal(again.item.origin, 'BCN');
  assert.equal(again.item.notes, 'Lugar à janela');

  // Sem versão no pedido: comportamento antigo (junta por cima).
  const plain = await ana.call('/records/travel/T1', { method: 'PATCH', json: { notes: 'x' } });
  assert.equal(plain.item.notes, 'x');
  console.log('PASS record-concurrency-smoke');
} finally {
  await server.stop();
}
