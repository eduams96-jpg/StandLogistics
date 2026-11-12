// v0.54: as janelas passam a ser geridas por public/modules/modal-host.js (o app.js só delega).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
assert.ok(app.includes("from './modules/modal-host.js'"), 'app.js deve importar modal-host.js');
assert.ok(!app.includes("m.className='modal'"), 'a construção da janela saiu do app.js');
assert.ok(Buffer.byteLength(app) < 41690, `app.js devia encolher: ${Buffer.byteLength(app)} bytes`);
const host = await import('../public/modules/modal-host.js');
assert.equal(typeof host.createModalHost, 'function');
console.log('PASS modal-host-extraction-smoke');
