import assert from 'node:assert';
import {
  getOfflineQueue,
  setOfflineQueue,
  enqueueOfflineAction,
  flushOfflineQueue,
  saveWorkspaceCache,
  loadWorkspaceCache,
} from '../public/modules/field-app.js';

// 1–2. field.html (viewport, câmara, separadores, estado da rede, field-app.js) e conferir um item da checklist
// (PATCH /records/fair_checklist), horas de subcontratados (POST /records/fair_attendance) e ocorrência com
// fotografia (POST /records/occurrence + /api/attachments): e2e ui-contracts. Ligação no cabeçalho: idem.

// 3. Offline queue & workspace cache unit tests
const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k),
};

setOfflineQueue([]);
assert.strictEqual(getOfflineQueue().length, 0);

enqueueOfflineAction({
  path: '/records/fair_checklist/chk_1',
  method: 'PATCH',
  json: { id: 'chk_1', checked: false },
  label: 'Checklist',
});
enqueueOfflineAction({
  path: '/records/fair_checklist/chk_1',
  method: 'PATCH',
  json: { id: 'chk_1', checked: true },
  label: 'Checklist',
});
assert.strictEqual(getOfflineQueue().length, 1, 'PATCH on same checklist item must deduplicate in queue');
assert.strictEqual(getOfflineQueue()[0].json.checked, true);

saveWorkspaceCache('fair_test', { fair: { id: 'fair_test', name: 'Batimat' } });
const cached = loadWorkspaceCache('fair_test');
assert.ok(cached && cached.fair?.name === 'Batimat', 'workspace cache must persist and reload');

let flushedCalls = 0;
const flushRes = await flushOfflineQueue(async (p, opts) => {
  flushedCalls++;
  assert.strictEqual(p, '/records/fair_checklist/chk_1');
  assert.strictEqual(opts.method, 'PATCH');
  return { ok: true };
});
assert.strictEqual(flushedCalls, 1);
assert.strictEqual(flushRes.synced, 1);
assert.strictEqual(flushRes.remaining, 0);
assert.strictEqual(getOfflineQueue().length, 0);

const mutate = { path: '/records/occurrence', method: 'POST', json: { description: 'Primeira' } };
enqueueOfflineAction(mutate);
const inFlight = flushOfflineQueue(async () => {
  enqueueOfflineAction({ ...mutate, json: { description: 'Chegou durante a sincronização' } });
  return { ok: true };
});
assert.deepEqual(await inFlight, { synced: 1, remaining: 1 });
assert.equal(getOfflineQueue()[0].json.description, 'Chegou durante a sincronização');
assert.deepEqual(
  await flushOfflineQueue(async () => {
    throw new Error('network');
  }),
  { synced: 0, remaining: 1 },
);
assert.throws(
  () =>
    enqueueOfflineAction(mutate, {
      getItem: () => null,
      setItem: () => {
        throw new Error('Quota');
      },
    }),
  /Quota/,
);

console.log('field-mobile smoke: ok');
