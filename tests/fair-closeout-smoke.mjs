import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

const root = path.resolve(import.meta.dirname, '..');
const fairUiFile = path.join(root, 'public', 'modules', 'fair-project-ui.js');
const fairUiCode = fs.readFileSync(fairUiFile, 'utf8');
const serverFile = path.join(root, 'app', 'server.mjs');
const serverCode = fs.readFileSync(serverFile, 'utf8');

// 1. Backend: fair_closeout está nos remoteTypes de /api/fairs/:id/workspace
assert.ok(serverCode.includes("'fair_closeout'"), "fair_closeout deve constar nos remoteTypes em app/server.mjs");

// 2. UI: fairData trata fair_closeout
assert.ok(fairUiCode.includes('fair_closeout'), "fairData deve suportar fair_closeout");

// 3. UI: Secção e navegação do Closeout / Pós-Feira
assert.ok(fairUiCode.includes('id="fairSecCloseout"'), "Secção fairSecCloseout em falta");
assert.ok(fairUiCode.includes('id="fairCloseoutBtn"'), "Botão fairCloseoutBtn em falta no menu Mais");
assert.ok(fairUiCode.includes('Encerramento & Pós-Feira'), "Título do bloco pós-feira em falta");

// 4. Funções de suporte
assert.ok(fairUiCode.includes('async function fairCloseoutModal('), "Função fairCloseoutModal em falta");

// 5. Avaliação de fornecedores e lições aprendidas
assert.ok(fairUiCode.includes('co-sup-rating') || fairUiCode.includes('coMaterial'), "Campos do closeout modal em falta");

console.log('fair-closeout smoke: ok');
