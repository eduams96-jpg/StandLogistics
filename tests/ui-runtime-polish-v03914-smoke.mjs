import assert from 'node:assert/strict';
import { createInflightPool, frameCoalesce, pageErrorHtml } from '../public/modules/runtime-polish.js';

const pool = createInflightPool();
let calls = 0;
const factory = async () => {
  calls++;
  await new Promise((r) => setTimeout(r, 10));
  return 42;
};
const [a, b, c] = await Promise.all([
  pool.run('same', factory),
  pool.run('same', factory),
  pool.run('same', factory),
]);
assert.deepEqual([a, b, c], [42, 42, 42]);
assert.equal(calls, 1);
assert.equal(pool.size, 0);
await pool.run('same', factory);
assert.equal(calls, 2, 'completed requests must not become stale cache');

let queued = null,
  cancelled = 0,
  value = 0;
const raf = (cb) => {
    queued = cb;
    return 1;
  },
  caf = () => {
    cancelled++;
  };
const fn = frameCoalesce(
  (v) => {
    value = v;
  },
  { raf, caf },
);
fn(1);
fn(2);
assert.ok(cancelled >= 1);
queued();
assert.equal(value, 2);
const html = pageErrorHtml('Feiras', '<falha>');
assert.match(html, /data-view-retry/);
assert.ok(!html.includes('<falha>'));
assert.match(html, /&lt;falha&gt;/);
console.log('ui runtime polish v0.39.14 smoke ok');
