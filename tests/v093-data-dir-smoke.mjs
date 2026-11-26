import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
const { resolveDataDir, validateChosenDir } = createRequire(import.meta.url)('../desktop/data-dir.cjs');

const root = path.resolve('/x/root');
const def = path.join(root, 'data');
const chosen = path.resolve('/x/outra');
const exists = (p) => p === chosen;

assert.deepEqual(resolveDataDir({ root, configText: '', exists }), { dir: def, fallback: false, reason: '' });
assert.deepEqual(resolveDataDir({ root, configText: undefined, exists }), {
  dir: def,
  fallback: false,
  reason: '',
});
assert.deepEqual(resolveDataDir({ root, configText: JSON.stringify({ dir: chosen }), exists }), {
  dir: chosen,
  fallback: false,
  reason: '',
});
assert.deepEqual(
  resolveDataDir({ root, configText: JSON.stringify({ dir: path.resolve('/x/nada') }), exists }),
  {
    dir: def,
    fallback: true,
    reason: 'missing',
  },
);
assert.deepEqual(resolveDataDir({ root, configText: '{nao json', exists }), {
  dir: def,
  fallback: true,
  reason: 'invalid',
});
assert.equal(resolveDataDir({ root, configText: '{"dir":""}', exists }).reason, 'invalid');
assert.equal(resolveDataDir({ root, configText: '{"dir":"relativa"}', exists }).reason, 'invalid');
assert.equal(resolveDataDir({ root, configText: '{"dir":5}', exists }).reason, 'invalid');

const v = (o) =>
  validateChosenDir('/d', { exists: () => true, isEmpty: () => false, hasDb: () => false, ...o });
assert.deepEqual(v({ isEmpty: () => true }), { ok: true, reason: '' });
assert.deepEqual(v({ hasDb: () => true }), { ok: true, reason: '' });
assert.deepEqual(v({}), { ok: false, reason: 'not_empty' });
assert.deepEqual(v({ exists: () => false }), { ok: false, reason: 'missing' });
assert.deepEqual(validateChosenDir('', { exists: () => true, isEmpty: () => true, hasDb: () => false }), {
  ok: false,
  reason: 'invalid',
});
console.log('v093-data-dir-smoke OK');
