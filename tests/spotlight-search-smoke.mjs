import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

const root = path.resolve(import.meta.dirname, '..');
const dbCode = fs.readFileSync(path.join(root, 'app', 'db.mjs'), 'utf8');
const searchUiCode = fs.readFileSync(path.join(root, 'public', 'modules', 'search-ui.js'), 'utf8');
const commandUiCode = fs.readFileSync(path.join(root, 'public', 'modules', 'command-ui.js'), 'utf8');

// 1. Backend: db.mjs SEARCHABLE_TYPES inclui tipos operacionais
for (const t of ['fair_transport_doc', 'fair_checklist', 'truck', 'accommodation']) {
  assert.ok(dbCode.includes(`'${t}'`), `db.mjs deve incluir ${t} em SEARCHABLE_TYPES`);
}

// 2. search-ui.js formata title e meta dos tipos operacionais
assert.ok(searchUiCode.includes('fair_transport_doc:'), 'search-ui deve formatar fair_transport_doc');
assert.ok(searchUiCode.includes('fair_checklist:'), 'search-ui deve formatar fair_checklist');
assert.ok(searchUiCode.includes('truck:'), 'search-ui deve formatar truck');
assert.ok(searchUiCode.includes('accommodation:'), 'search-ui deve formatar accommodation');

// 3. command-ui.js pesquisa e faz auto-jump para a secção correta da feira
assert.ok(commandUiCode.includes("'fair_transport_doc'"), 'command-ui deve pesquisar fair_transport_doc');
assert.ok(commandUiCode.includes('fairSecTransport'), 'command-ui deve saltar para fairSecTransport');
assert.ok(commandUiCode.includes('fairSecChecklist'), 'command-ui deve saltar para fairSecChecklist');
assert.ok(commandUiCode.includes('fairSecStay'), 'command-ui deve saltar para fairSecStay');

console.log('spotlight-search smoke: ok');
