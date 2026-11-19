import assert from 'node:assert/strict';
import {
  createOperationalRuntime,
  fairBounds,
  travelStatusNormalized,
  accommodationRoomStats,
} from '../public/modules/operational-runtime.js';

const types = [];
const runtime = createOperationalRuntime({
  records: async (type) => {
    types.push(type);
    return [{ id: type }];
  },
});
const first = await runtime.loadOpsData();
const second = await runtime.loadOpsData();
assert.equal(types.length, 14, 'warm operational snapshot should not refetch records');
assert.equal(first, second, 'warm operational snapshot should be reused');
assert.equal(runtime.peekOpsData(), first, 'peek should reuse warm snapshot');
runtime.invalidate();
await runtime.loadOpsData();
assert.equal(types.length, 28, 'invalidated operational snapshot should refetch');
runtime.dispose();
assert.equal(runtime.peekOpsData(), null, 'dispose should release operational snapshot');

assert.deepEqual(fairBounds({ buildStart: '2026-01-01', eventEnd: '2026-01-04' }), {
  start: '2026-01-01',
  end: '2026-01-04',
});
assert.equal(travelStatusNormalized('Confirmada / Emitida'), 'Emitida');
assert.deepEqual(
  accommodationRoomStats({
    rooms: [
      { type: 'TWIN', workerIds: ['w1'] },
      { type: 'SINGLE', workerIds: ['w2'] },
    ],
  }),
  {
    rooms: [
      { id: 'room_1', type: 'TWIN', label: 'Quarto 1', workerIds: ['w1'] },
      { id: 'room_2', type: 'SINGLE', label: 'Quarto 2', workerIds: ['w2'] },
    ],
    assigned: ['w1', 'w2'],
    capacity: 3,
    people: ['w1', 'w2'],
    unassigned: [],
    free: 1,
  },
);

// Retrato válido 30 s (SNAPSHOT_TTL): peek devolve-o antes, e deixa de o devolver depois (antigos ui-domain-lazy-v03923, runtime-batch-v03929).
const realNow = Date.now;
let now = 1_000_000;
Date.now = () => now;
try {
  const ttl = createOperationalRuntime({ records: async (type) => [{ id: type }] });
  const snap = await ttl.loadOpsData();
  now += 29_000;
  assert.equal(ttl.peekOpsData(), snap, 'retrato com 29 s ainda é reutilizado');
  now += 2_000;
  assert.equal(ttl.peekOpsData(), null, 'retrato com 31 s já não é reutilizado');
  ttl.dispose();
} finally {
  Date.now = realNow;
}
console.log('PASS', JSON.stringify({ operationalLazy: true, opsWarmCalls: 14, snapshotTtlMs: 30000 }));
