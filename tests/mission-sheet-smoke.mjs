import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';

const root = path.resolve(import.meta.dirname, '..');
const fairUiFile = path.join(root, 'public', 'modules', 'fair-project-ui.js');
const fairUiCode = fs.readFileSync(fairUiFile, 'utf8');

// 1. O botão da Ficha de Missão existe na interface da Feira
assert.ok(fairUiCode.includes('id="fairMission"'), 'Botão fairMission em falta no HTML da Feira');
assert.ok(fairUiCode.includes('Ficha de Missão'), 'Texto "Ficha de Missão" em falta no cabeçalho');

// 2. O evento de clique abre a janela de forma síncrona para evitar bloqueio de popup
assert.ok(fairUiCode.includes("$('#fairMission').onclick="), 'Handler onclick do fairMission em falta');
assert.ok(/openFairMissionSheet\([^,]+,\s*w\)/.test(fairUiCode), 'openFairMissionSheet não reutiliza a janela pré-aberta w');

// 3. A função openFairMissionSheet existe e é exportada pelo módulo
assert.ok(fairUiCode.includes('async function openFairMissionSheet('), 'Função openFairMissionSheet em falta');
assert.ok(fairUiCode.includes('openFairMissionSheet'), 'openFairMissionSheet não é retornado pelo módulo');

// 4. Estrutura e secções essenciais da Ficha de Missão
assert.ok(fairUiCode.includes('FICHA DE MISSÃO NO TERRENO'), 'Cabeçalho da ficha de missão em falta');
assert.ok(fairUiCode.includes('Stands & Projetos a Montar'), 'Secção de projetos/stands a montar em falta');
assert.ok(fairUiCode.includes('Equipa no Terreno & Contactos Rápidos'), 'Secção de equipa e contactos rápidos em falta');
assert.ok(fairUiCode.includes('Logística de Viagem & Deslocação'), 'Secção de viagens e deslocação em falta');
assert.ok(fairUiCode.includes('Alojamento & Estadia'), 'Secção de alojamento e estadia em falta');
assert.ok(fairUiCode.includes('Equipamento de Proteção Individual (EPIs)'), 'Aviso de EPIs obrigatórios em falta');
assert.ok(fairUiCode.includes('tel:'), 'Links clicáveis tel: para chamadas diretas em falta');

// 5. Garantir privacidade comercial: custos e orçamentos não entram na Ficha de Missão
const missionFnMatch = fairUiCode.match(/async function openFairMissionSheet\([\s\S]*?^}/m);
assert.ok(missionFnMatch, 'Não foi possível extrair a função openFairMissionSheet');
const missionFnCode = missionFnMatch[0];
assert.ok(!missionFnCode.includes('d.cost.map'), 'Ficha de missão não pode listar custos');
assert.ok(!missionFnCode.includes('Orçamento & Custos'), 'Ficha de missão não pode ter secção de custos/orçamento');

console.log('mission-sheet smoke: ok');
