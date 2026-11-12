import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

const root = path.resolve(import.meta.dirname, '..');
const automationsCode = fs.readFileSync(path.join(root, 'app', 'automations.mjs'), 'utf8');

// 1. automations.mjs carrega trucks, transDocs e checklists
assert.ok(automationsCode.includes("trucks=all('truck')"), 'automations deve carregar trucks');
assert.ok(automationsCode.includes("transDocs=all('fair_transport_doc')"), 'automations deve carregar transDocs');
assert.ok(automationsCode.includes("checklists=all('fair_checklist')"), 'automations deve carregar checklists');

// 2. Alertas para camião sem matrícula ou motorista
assert.ok(automationsCode.includes('truck-missing-data'), 'Alerta de camião sem dados deve existir');

// 3. Alertas para checklist pendente perto da feira
assert.ok(automationsCode.includes('checklist-pending'), 'Alerta de checklist pendente deve existir');

// 4. Alertas para documentos de transporte a expirar
assert.ok(automationsCode.includes('transdoc-expiry'), 'Alerta de documento de transporte a expirar deve existir');

console.log('smart-alerts smoke: ok');
