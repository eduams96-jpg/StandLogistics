import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

const root = path.resolve(import.meta.dirname, '..');
const fairUiFile = path.join(root, 'public', 'modules', 'fair-project-ui.js');
const fairUiCode = fs.readFileSync(fairUiFile, 'utf8');
const serverFile = path.join(root, 'app', 'server.mjs');
const serverCode = fs.readFileSync(serverFile, 'utf8');

// 1. Backend: fair_transport_doc está nos remoteTypes de /api/fairs/:id/workspace
assert.ok(serverCode.includes("'fair_transport_doc'"), "fair_transport_doc deve constar nos remoteTypes em app/server.mjs");

// 2. UI: fairData trata fair_transport_doc
assert.ok(fairUiCode.includes("'fair_transport_doc'"), "fairData deve suportar fair_transport_doc");

// 3. UI: Secção e navegação de Camiões & Documentação de Transporte
assert.ok(fairUiCode.includes('id="fairSecTransport"'), "Secção fairSecTransport em falta");
assert.ok(fairUiCode.includes('data-fair-jump="fairSecTransport"'), "Atalho fairSecTransport em falta no jump nav");
assert.ok(fairUiCode.includes('id="fairAddTransportDoc"'), "Botão fairAddTransportDoc em falta");

// 4. UI: Ações por viatura e edição
assert.ok(fairUiCode.includes('data-truck-add-doc'), "Atributo data-truck-add-doc em falta");
assert.ok(fairUiCode.includes('data-transport-doc-edit'), "Atributo data-transport-doc-edit em falta");

// 5. Funções de suporte
assert.ok(fairUiCode.includes('async function fairQuickTransportDoc('), "Função fairQuickTransportDoc em falta");

// 6. Integração na Ficha de Missão
assert.ok(fairUiCode.includes('3b. Guias de Transporte & Documentação de Acesso'), "Ficha de Missão deve incluir a secção 3b de transport docs");

// 7. Duplicação de feira clona transport docs como template
assert.ok(fairUiCode.includes("api('/records/fair_transport_doc'"), "duplicateFair deve clonar transport docs");

console.log('fair-transport-doc smoke: ok');
