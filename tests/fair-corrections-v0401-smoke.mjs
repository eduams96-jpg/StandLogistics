import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {staffingNeedsEditorHtml} from '../public/modules/staffing-planning.js';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

const index=read('public/index.html');
const list=read('public/modules/fair-list-ui.js');
const fair=read('public/modules/fair-project-ui.js');
const app=read('public/app.js');
const command=read('public/modules/command-ui.js');
const finance=read('public/modules/finance-ui.js');
const operations=read('app/operations.mjs');
const upload=read('public/modules/attachment-upload.js');
const css=read('public/styles.css');

// Modelos deixa de ser navegação principal, mas continua acessível dentro de Feiras.
assert.ok(!/data-page=["']templates["']/.test(index),'Modelos ainda está exposto na coluna lateral');
assert.ok(list.includes('id="fairTemplates"'),'Feiras não expõe o atalho Modelos');
assert.ok(list.includes("$('#fairTemplates').onclick=()=>go('templates')"),'Atalho Modelos em Feiras não navega para Modelos');

// Datas e horas por fase, sem inventar 00:00 em registos antigos.
for(const id of ['fAntStartDate','fAntStartTime','fBuildStartDate','fBuildStartTime','fEventStartDate','fEventStartTime','fDisStartDate','fDisStartTime']){
  assert.ok(list.includes(id),`campo de fase em falta: ${id}`);
}
assert.ok(list.includes('type="time"'),'editor de Feira não restaurou horas');
assert.ok(list.includes('const phaseValue='),'editor de Feira não recompõe date+time');
assert.ok(list.includes("time?`${date}T${time}`:date"),'datas sem hora estão a ser forçadas artificialmente');

// Necessidades simples de Feira não mostram qualificações/certificações.
const simple=staffingNeedsEditorHtml([{role:'Montagem',required:2,skills:['PEMP'],certifications:['SST']}],{simple:true});
assert.ok(simple.includes('Função')&&simple.includes('N.º'),'editor simples perdeu função/quantidade');
assert.ok(!simple.includes('Competências obrigatórias'),'editor simples ainda mostra competências obrigatórias');
assert.ok(!simple.includes('Certificações obrigatórias'),'editor simples ainda mostra certificações obrigatórias');
assert.ok(!simple.includes('data-staff-skills')&&!simple.includes('data-staff-certs'),'editor simples ainda cria inputs avançados');
assert.ok(list.includes('simple:true'),'Feira não está a usar o editor simplificado de necessidades');

// Timeline só mostra fases que tenham efetivamente datas e apresenta horas quando existem.
assert.ok(fair.includes('timelinePhases')&&fair.includes('.filter(([,a,z])=>a||z)'),'Timeline não filtra fases vazias');
assert.ok(fair.includes("match(/[T ](\\d{2}:\\d{2})/)")&&fair.includes('fmtPhase'),'Timeline não preserva/apresenta hora das fases');

// Preparação começa no que está configurado, não em 100% com penalizações.
assert.ok(fair.includes('const configured=!!'),'detalhe de Feira não distingue operação por configurar');
assert.ok(fair.includes('fairPreparation('),'detalhe não usa a política partilhada de preparação');
assert.ok(!fair.includes('let score=100'),'score local ainda parte de 100');
assert.ok(operations.includes('fairPreparation('),'backend não usa a política partilhada de preparação');
assert.ok(operations.includes("readiness:state,configured"),'backend não expõe estado de configuração');
assert.ok(operations.includes('setupFairs'),'Command Center não contabiliza Feiras por configurar');

// Dossier abre a janela no clique, antes de qualquer await, evitando o bloqueio do browser.
assert.ok(fair.includes("window.open('about:blank','_blank')"),'Dossier não abre a janela de forma síncrona');
assert.ok(/openFairDossier\([^,]+,w\)/.test(fair),'janela pré-aberta não é reutilizada pelo dossier');

// Gerir equipa tem a dependência que anteriormente originava ReferenceError.
assert.ok(app.includes('paintOnInput,renderFairs,editFair,editProject'),'fairProjectPage não injeta paintOnInput');
assert.ok(fair.includes('paintOnInput')&&fair.includes('fairBulkTeam'),'módulo de Feira não tem a dependência usada em Gerir Equipa');

// Novo custo deve aproveitar categorias do orçamento, mantendo fallback para exceções.
assert.ok(command.includes("records('budget'")&&command.includes('Selecionar categoria orçamentada'),'Novo custo rápido não usa categorias orçamentadas');
assert.ok(finance.includes('budgetCategories')&&finance.includes('Outra categoria…'),'Financeiro não usa categorias orçamentadas com fallback');

// Upload de ficheiro explica armazenamento e mantém streaming/limite.
assert.ok(app.includes('Guardar ficheiro'),'fluxo de adicionar ficheiro não tem ação explícita');
assert.ok(app.includes('Como funciona'),'fluxo de adicionar ficheiro não explica o comportamento');
assert.ok(app.includes('Máximo 25 MB · upload por streaming, sem Base64.'),'upload perdeu limite/streaming explícito');
assert.ok(upload.includes('/api/attachments/raw'),'upload deixou de usar o endpoint binário');

// Legibilidade específica do detalhe de Feira.
assert.ok(css.includes('v0.40.1 — Fair workflow corrections and readability'),'camada CSS de correção de Feira em falta');
assert.ok(css.includes('.fair-phase-row'),'estilos das fases em falta');

console.log('fair corrections v0.40.1 smoke: ok');
