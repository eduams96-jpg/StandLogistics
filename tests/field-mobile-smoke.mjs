import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import {
  getOfflineQueue,
  setOfflineQueue,
  enqueueOfflineAction,
  flushOfflineQueue,
  saveWorkspaceCache,
  loadWorkspaceCache
} from '../public/modules/field-app.js';

const root = path.resolve(import.meta.dirname, '..');
const fieldHtml = fs.readFileSync(path.join(root, 'public', 'field.html'), 'utf8');
const fieldApp = fs.readFileSync(path.join(root, 'public', 'modules', 'field-app.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');

// 1. Mobile viewport and structure in field.html
assert.ok(fieldHtml.includes('viewport'), 'field.html must define viewport meta');
assert.ok(fieldHtml.includes('capture="environment"'), 'field.html must support mobile camera capture');
assert.ok(fieldHtml.includes('tabChecklist'), 'field.html must have checklist tab');
assert.ok(fieldHtml.includes('tabSubcontractors'), 'field.html must have subcontractors hours tab');
assert.ok(fieldHtml.includes('tabOccurrence'), 'field.html must have occurrence tab');
assert.ok(fieldHtml.includes('tabMission'), 'field.html must have mission tab');
assert.ok(fieldHtml.includes('fieldNetStatus'), 'field.html must have offline/online network status pill');
assert.ok(fieldHtml.includes('/modules/field-app.js'), 'field.html must load field-app.js');

// 2. Mobile field-app.js business logic
assert.ok(fieldApp.includes('/records/fair_checklist'), 'field-app must handle checklists');
assert.ok(fieldApp.includes('/records/fair_attendance'), 'field-app must handle subcontractor attendance');
assert.ok(fieldApp.includes('/records/occurrence'), 'field-app must handle occurrence creation');
assert.ok(fieldApp.includes('/api/attachments'), 'field-app must handle photo attachment uploads');
assert.ok(fieldApp.includes('subcontractor'), 'field-app must specifically filter/target subcontractors');

// 3. Offline queue & workspace cache unit tests
const memStore = new Map();
globalThis.localStorage = {
  getItem: k => memStore.has(k) ? memStore.get(k) : null,
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: k => memStore.delete(k)
};

setOfflineQueue([]);
assert.strictEqual(getOfflineQueue().length, 0);

enqueueOfflineAction({
  path: '/records/fair_checklist/chk_1',
  method: 'PATCH',
  json: { id: 'chk_1', checked: false },
  label: 'Checklist'
});
enqueueOfflineAction({
  path: '/records/fair_checklist/chk_1',
  method: 'PATCH',
  json: { id: 'chk_1', checked: true },
  label: 'Checklist'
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

// 4. Desktop index.html navigation link
assert.ok(indexHtml.includes('/field.html'), 'index.html header must have direct link to Modo Terreno');

console.log('field-mobile smoke: ok');
