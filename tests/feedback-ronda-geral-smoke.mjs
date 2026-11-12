import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_COUNTRIES,
  DEFAULT_CITIES,
  DEFAULT_VENUES,
  comboInputHtml,
  renderFairScheduleSectionHtml
} from '../public/modules/fair-form-helpers.js';
import { buildCredentialsModel } from '../public/modules/fair-credentials-travel.js';
import { buildSubcontractorTimesheetModel } from '../public/modules/subcontractor-timesheet.js';
import { formatBriefcaseWhatsAppText } from '../public/modules/fair-offline-briefcase.js';
import {
  QI_COST_RUBRICS,
  QI_DEFAULT_ADDRESS,
  QI_CAPA_ITEMS,
  generateTransportAdjudicationEmail,
  generateProcessDeliverySheetHtml,
  generateStandProposalHtml
} from '../public/modules/fair-quality-impact.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const index = read('public/index.html');
const app = read('public/app.js');
const fairList = read('public/modules/fair-list-ui.js');
const fairProject = read('public/modules/fair-project-ui.js');
const workerUi = read('public/modules/worker-ui.js');
const listTables = read('public/modules/list-tables.js');
const docsUi = read('public/modules/documents-ui.js');
const logTables = read('public/modules/logistics-tables.js');
const financeUi = read('public/modules/finance-ui.js');
const procUi = read('public/modules/procurement-ui.js');
const fieldLead = read('public/modules/field-lead-dashboard.js');

// 1. GERAL: Cabeçalho, Botão Terreno funcional, remoção de Conectar Telemóvel e SQLite local
assert.ok(index.includes('id="headerFieldBtn"'), 'Botão Terreno em falta no cabeçalho');
assert.ok(!index.includes('SQLite local'), 'Texto SQLite local ainda presente no index.html');
assert.ok(!index.includes('📱 Conectar Móvel'), 'Botão Conectar Móvel ainda visível no index.html');
assert.ok(!fairProject.includes('id="fairConnectMobile"'), 'Botão Conectar Móvel ainda visível na feira');
assert.ok(app.includes('openFieldLeadFromHeader'), 'Botão Terreno do cabeçalho não está ligado ao launcher');

// 2. NOVA FEIRA: Setinhas em países, cidades, recintos e horários multi-dia
assert.ok(DEFAULT_COUNTRIES.includes('Alemanha') && DEFAULT_COUNTRIES.includes('Portugal'), 'Países base em falta');
assert.ok(DEFAULT_CITIES.includes('Colónia') && DEFAULT_CITIES.includes('Frankfurt'), 'Cidades base em falta');
assert.ok(DEFAULT_VENUES.some(v => v.venue === 'Messe Frankfurt'), 'Recintos Quality Impact em falta');
const comboHtml = comboInputHtml({ id: 'fCountry', value: 'Alemanha', category: 'countries', options: DEFAULT_COUNTRIES });
assert.ok(comboHtml.includes('combo-arrow-btn') && comboHtml.includes('▾'), 'Combo input não inclui setinha ▾');

const schedHtml = renderFairScheduleSectionHtml({ phaseSchedule: {} });
assert.ok(schedHtml.includes('data-phase-add-day="anticipation"'), 'Botão + Adicionar Dia de Antecipação em falta');
assert.ok(schedHtml.includes('data-phase-add-day="build"'), 'Botão + Adicionar Dia de Montagem em falta');
assert.ok(schedHtml.includes('data-phase-add-day="dismantle"'), 'Botão + Adicionar Dia de Desmontagem em falta');
assert.ok(schedHtml.includes('id="fEventStartDate"') && schedHtml.includes('id="fEventEndDate"'), 'Datas de início/fim da Feira em falta');

// 3. NOVO TRABALHADOR: Nacionalidade com setinha, sem Contacto de Emergência e sem Qualificações
assert.ok(workerUi.includes("category:'nationalities'"), 'Nacionalidade do trabalhador não usa combo com setinha');
assert.ok(!workerUi.includes('Contacto de emergência'), 'Contacto de emergência ainda presente no formulário de trabalhador');
assert.ok(!workerUi.includes('Competências & certificações'), 'Competências & certificações ainda presente no formulário de trabalhador');
assert.ok(!listTables.includes('Todas as qualificações'), 'Filtro Todas as qualificações ainda presente na página de trabalhadores');

// 4. DOCUMENTAÇÃO: Alerta de falta de upload de ficheiro
assert.ok(logTables.includes('Sem upload de ficheiro'), 'Alerta de falta de upload em falta na tabela de documentação');
assert.ok(docsUi.includes('Sem upload de ficheiro'), 'Filtro de documentos sem ficheiro em falta');

// 5. FINANCEIRO: Remover Radar de Vencimentos e Novo Orçamento estruturado
assert.ok(!financeUi.includes('finInvoiceRadarBtn'), 'Botão Radar de Vencimentos ainda presente no Financeiro');
assert.ok(!procUi.includes('procInvoiceRadarBtn'), 'Botão Radar de Vencimentos ainda presente em Compras');
assert.ok(financeUi.includes('Grelha Completa da Feira'), 'Novo formulário de orçamento multi-rubrica em falta');

// 6. FEIRAS: Painel de Terreno mantido, Empilhadores sem "Cais &", Transporte visível, Credenciais separadas, Mapa de Horas de Subcontratados
assert.ok(fairProject.includes('id="fairFieldDashboardBtn"'), 'Painel do Encarregado de Terreno foi removido da Feira');
assert.ok(!fairProject.includes('${preparationExplanationHtml(r.preparation,{esc})}'), 'Bloco Como é calculada a preparação ainda está no meio da página');
assert.ok(fairProject.includes('<section class="card" id="fairSecTransport">'), 'Secção de Transporte ainda está escondida como fair-secondary');
assert.ok(fairProject.includes('🏗️ Empilhadores') && fieldLead.includes('🏗️ Empilhadores'), 'Label Empilhadores sem Cais & em falta');

const credModel = buildCredentialsModel({
  fair: { name: 'Anuga' },
  team: [{ id: 'ft1', workerId: 'w1', badgeStatus: 'Emitido / Entregue', exhibitorBadgeStatus: 'Submetido no Portal' }],
  workers: [{ id: 'w1', name: 'Carlos' }]
});
assert.equal(credModel.teamRows[0].badgeStatus, 'Emitido / Entregue');
assert.equal(credModel.teamRows[0].exhibitorBadgeStatus, 'Submetido no Portal');

const subModel = buildSubcontractorTimesheetModel({
  fair: { name: 'Anuga' },
  workers: [{ id: 'w2', name: 'João', company: 'Sub Externa', isSubcontractor: true }],
  team: [{ id: 'ft2', workerId: 'w2', role: 'Carpinteiro' }],
  attendances: [{ id: 'a1', workerId: 'w2', date: '2026-10-10', status: 'Presente', hours: 8 }]
});
assert.equal(subModel.totalWorkers, 1);

const waText = formatBriefcaseWhatsAppText({ fair: { name: 'Anuga', city: 'Colónia' }, project: [{ projectName: 'Stand A' }] });
assert.ok(waText.includes('MALA OPERACIONAL COMPLETA — Anuga'), 'Resumo WhatsApp da Mala Operacional inválido');

// 7. QUALITY IMPACT: Capa da Feira, Entrega de Processo, Adjudicação Lousada, Proposta Stand e 8 Rubricas
assert.ok(app.includes('const fairActive'), 'Definição de fairActive em falta no app.js');
assert.ok(fairProject.includes('id="fairCapaBtn"'), 'Botão Capa da Feira em falta na feira');
assert.ok(fairProject.includes('id="fairProcessDeliveryBtn"'), 'Botão Entrega Processo em falta na feira');
assert.ok(fairProject.includes('id="fairStandProposalBtn"'), 'Botão Proposta Stand em falta nos projetos');
assert.ok(fairProject.includes('id="fairSecAdjudicationBtn"'), 'Botão Minuta Lousada em falta no Transporte');
assert.ok(fairProject.includes('Apuramento de Custos'), 'Grelha de 8 Rubricas da Quality Impact em falta no Financeiro da Feira');

assert.equal(QI_COST_RUBRICS.length, 8, 'Devem existir 8 rubricas oficiais de custo');
assert.ok(QI_DEFAULT_ADDRESS.address.includes('Lousada'), 'Morada oficial de Lousada em falta');
assert.equal(QI_DEFAULT_ADDRESS.loadingCutoffTime, '16:00', 'Horário limite de carga deve ser 16:00');
assert.equal(QI_CAPA_ITEMS.length, 19, 'Checklist da Capa deve conter 19 itens estruturados');

const emailMinuta = generateTransportAdjudicationEmail({ fair: { name: 'Anuga', city: 'Colónia' }, truck: { plate: 'AA-00-BB' } });
assert.ok(emailMinuta.includes('irrevogável') && emailMinuta.includes('16:00') && emailMinuta.includes('lacrado') && !emailMinuta.includes('IRREVOG'), 'Minuta de adjudicação com regras de Lousada inválida');

const deliveryHtml = generateProcessDeliverySheetHtml({ fair: { name: 'Anuga' } });
assert.ok(deliveryHtml.includes('FOLHA DE ENTREGA DE PROCESSO DA FEIRA') && deliveryHtml.includes('Rubrica / Assinatura'), 'Folha de entrega de processo inválida');

const standPropHtml = generateStandProposalHtml({ fair: { name: 'Anuga' }, project: { projectName: 'Stand Exemplo', budget: 15000 }, lang: 'en' });
assert.ok(standPropHtml.includes('BUDGET PROPOSAL') && standPropHtml.includes('50%') && standPropHtml.includes('Included Services'), 'Proposta de orçamento de stand inválida');
const standPropPt = generateStandProposalHtml({ fair: { name: 'Anuga' }, project: { projectName: 'Stand Exemplo', budget: 15000 } });
assert.ok(standPropPt.includes('PROPOSTA DE ORÇAMENTO') && standPropPt.includes('Serviços Incluídos') && !standPropPt.includes('Dear Sirs'), 'Proposta em português inválida');

console.log('PASS feedback-ronda-geral-smoke');
