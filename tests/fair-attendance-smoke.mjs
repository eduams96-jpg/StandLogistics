import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

const root = path.resolve(import.meta.dirname, '..');
const fairUiFile = path.join(root, 'public', 'modules', 'fair-project-ui.js');
const fairUiCode = fs.readFileSync(fairUiFile, 'utf8');
const serverFile = path.join(root, 'app', 'server.mjs');
const serverCode = fs.readFileSync(serverFile, 'utf8');

// 1. Backend: fair_attendance está nos remoteTypes de /api/fairs/:id/workspace
assert.ok(serverCode.includes("'fair_attendance'"), "fair_attendance deve constar nos remoteTypes em app/server.mjs");

// 2. UI: fairData mapeia fair_attendance
assert.ok(fairUiCode.includes("'fair_attendance'"), "fairData deve suportar fair_attendance");

// 3. UI: Secção e navegação de Presenças
assert.ok(fairUiCode.includes('id="fairSecAttendance"'), "Secção fairSecAttendance em falta");
assert.ok(fairUiCode.includes('data-fair-jump="fairSecAttendance"'), "Atalho fairSecAttendance em falta no jump nav");
assert.ok(fairUiCode.includes('Presenças & Horas no Terreno'), "Título do bloco de presenças em falta");

// 4. UI: Ações e ligações
// v0.50: a grelha "Gerir Presenças" foi retirada; as horas vêm do Mapa de Horas de Subcontratados
assert.ok(!fairUiCode.includes('id="fairOpenAttendance"') && fairUiCode.includes('id="fairSubTimesheetBtn"'), "Presenças devem abrir o Mapa de Horas");
assert.ok(fairUiCode.includes('data-att-worker'), "Atributo data-att-worker em falta");

// 5. Funções de suporte
assert.ok(fairUiCode.includes('async function fairAttendanceGrid('), "Função fairAttendanceGrid em falta");
assert.ok(fairUiCode.includes('async function fairAttendanceWorkerDetail('), "Função fairAttendanceWorkerDetail em falta");

// 6. Regressão: dias com 0h (Folga/Falta) não podem ser contados como 8h no resumo
assert.ok(!/hours\|\|8/.test(fairUiCode), "Resumo de presenças não pode usar hours||8 (conta Folga/Falta como 8h)");

console.log('fair-attendance smoke: ok');
