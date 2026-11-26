import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
const { resolveDataDir, validateChosenDir, fallbackChoice, samePath, isReservedDir } = createRequire(
  import.meta.url,
)('../desktop/data-dir.cjs');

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

assert.equal(fallbackChoice(0), 'retry');
assert.equal(fallbackChoice(1), 'default');
assert.equal(fallbackChoice(2), 'quit');
assert.equal(fallbackChoice(undefined), 'quit');
assert.equal(fallbackChoice(9), 'quit');

assert.equal(samePath('C:/Dados/X', 'c:/dados/x/', 'win32'), true);
assert.equal(samePath('/a/B', '/a/b', 'linux'), false);
assert.equal(samePath('/a/b/', '/a/b', 'linux'), true);
const R = path.resolve('/x/root');
assert.equal(isReservedDir(path.join(R, 'backups'), R), true);
assert.equal(isReservedDir(path.join(R, 'logs', 'sub'), R), true);
assert.equal(isReservedDir(path.join(R, 'updates'), R), true);
assert.equal(isReservedDir(path.join(R, 'data'), R), false);
assert.equal(isReservedDir(path.resolve('/x/outra'), R), false);
assert.deepEqual(
  validateChosenDir(path.join(R, 'backups'), {
    exists: () => true,
    isEmpty: () => true,
    hasDb: () => false,
    root: R,
  }),
  { ok: false, reason: 'reserved' },
);
console.log('v093-data-dir-smoke OK');
