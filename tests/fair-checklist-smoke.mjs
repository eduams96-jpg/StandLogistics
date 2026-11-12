import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

const root = path.resolve(import.meta.dirname, '..');
const fairUiFile = path.join(root, 'public', 'modules', 'fair-project-ui.js');
const fairUiCode = fs.readFileSync(fairUiFile, 'utf8');
const serverFile = path.join(root, 'app', 'server.mjs');
const serverCode = fs.readFileSync(serverFile, 'utf8');

// 1. Backend: fair_checklist está nos remoteTypes de /api/fairs/:id/workspace
assert.ok(serverCode.includes("'fair_checklist'"), "fair_checklist deve constar nos remoteTypes em app/server.mjs");

// 2. UI: fairData filtra e suporta fair_checklist
assert.ok(fairUiCode.includes("'fair_checklist'"), "fairData deve mapear e limpar fair_checklist");

// 3. UI: Secção e navegação rápida da Checklist
// v0.50: a Checklist de Carga saiu da ficha da Feira a pedido do utilizador
assert.ok(!fairUiCode.includes('id="fairSecChecklist"'), "Secção fairSecChecklist devia ter saído");
assert.ok(!fairUiCode.includes('data-fair-jump="fairSecChecklist"'), "Atalho fairSecChecklist devia ter saído");
assert.ok(!fairUiCode.includes('<h4>Checklist de Carga & Material</h4>'), "Bloco de checklist devia ter saído");

// 4. UI: Botões de ação e controlos





// 5. Funções de suporte
assert.ok(fairUiCode.includes('async function fairQuickChecklist('), "Função fairQuickChecklist em falta");
assert.ok(fairUiCode.includes('async function fairLoadChecklistTemplate('), "Função fairLoadChecklistTemplate em falta");

// 6. Ficha de Missão integra a Checklist
assert.ok(fairUiCode.includes('Checklist Operacional de Carga & Material'), "Ficha de Missão deve incluir a secção da checklist operacional");

// 7. Duplicação de Feira preserva a checklist (resetando checked para false)
const dupFnMatch = fairUiCode.match(/async function duplicateFair\([\s\S]*?^}/m);
assert.ok(dupFnMatch, "Função duplicateFair não encontrada");
assert.ok(dupFnMatch[0].includes('fair_checklist'), "duplicateFair deve clonar a checklist da feira de origem");

console.log('fair-checklist smoke: ok');
