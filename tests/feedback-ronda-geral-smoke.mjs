import assert from 'node:assert/strict';
import {
  DEFAULT_COUNTRIES,
  DEFAULT_CITIES,
  DEFAULT_VENUES,
  comboInputHtml,
  renderFairScheduleSectionHtml,
} from '../public/modules/fair-form-helpers.js';
import { buildCredentialsModel } from '../public/modules/fair-credentials-travel.js';
import { buildSubcontractorTimesheetModel } from '../public/modules/subcontractor-timesheet.js';
import { formatBriefcaseWhatsAppText } from '../public/modules/fair-offline-briefcase.js';
import {
  QI_CAPA_ITEMS,
  generateProcessDeliverySheetHtml,
  generateStandProposalHtml,
} from '../public/modules/fair-quality-impact.js';
import {
  QI_DEFAULT_ADDRESS,
  generateTransportAdjudicationEmail,
} from '../public/modules/transport/adjudication-email.js';
import { RUBRICS } from '../public/modules/money/rubrics.js';

import { DOCUMENT_COLUMNS, documentTable } from '../public/modules/logistics-tables.js';
import { normalizeTableState } from '../public/modules/table-tools.js';

// 1. GERAL: botão Terreno ligado, sem 'SQLite local' nem 'Conectar Móvel' → e2e ui-contracts.

// 2. NOVA FEIRA: Setinhas em países, cidades, recintos e horários multi-dia
assert.ok(
  DEFAULT_COUNTRIES.includes('Alemanha') && DEFAULT_COUNTRIES.includes('Portugal'),
  'Países base em falta',
);
assert.ok(
  DEFAULT_CITIES.includes('Colónia') && DEFAULT_CITIES.includes('Frankfurt'),
  'Cidades base em falta',
);
assert.ok(
  DEFAULT_VENUES.some((v) => v.venue === 'Messe Frankfurt'),
  'Recintos Quality Impact em falta',
);
const comboHtml = comboInputHtml({
  id: 'fCountry',
  value: 'Alemanha',
  category: 'countries',
  options: DEFAULT_COUNTRIES,
});
assert.ok(
  comboHtml.includes('combo-arrow-btn') && comboHtml.includes('▾'),
  'Combo input não inclui setinha ▾',
);

const schedHtml = renderFairScheduleSectionHtml({ phaseSchedule: {} });
assert.ok(
  schedHtml.includes('data-phase-add-day="anticipation"'),
  'Botão + Adicionar Dia de Antecipação em falta',
);
assert.ok(schedHtml.includes('data-phase-add-day="build"'), 'Botão + Adicionar Dia de Montagem em falta');
assert.ok(
  schedHtml.includes('data-phase-add-day="dismantle"'),
  'Botão + Adicionar Dia de Desmontagem em falta',
);
assert.ok(
  schedHtml.includes('id="fEventStartDate"') && schedHtml.includes('id="fEventEndDate"'),
  'Datas de início/fim da Feira em falta',
);

// 3. NOVO TRABALHADOR (nacionalidade com seta, sem emergência nem competências; lista sem filtro de qualificações) → e2e ui-contracts.

// 4. DOCUMENTAÇÃO: documento sem ficheiro assinalado na tabela (filtro no ecrã → e2e ui-contracts).
const noUpload = documentTable(
  [
    {
      id: 'd1',
      worker: 'Ana',
      type: 'Formação',
      expiry: '2027-01-01',
      status: { key: 'ok', label: 'Em dia' },
      hasUpload: false,
    },
  ],
  {
    esc: String,
    fmtDate: String,
    canEdit: false,
    selected: new Set(),
    state: normalizeTableState(DOCUMENT_COLUMNS, {}),
  },
);
assert.ok(
  noUpload.includes('Sem upload de ficheiro'),
  'Alerta de falta de upload em falta na tabela de documentação',
);

// 5. FINANCEIRO: sem Radar de Vencimentos; orçamento com Grelha Completa → e2e ui-contracts.

// 6. FEIRAS: Painel de Terreno mantido, Empilhadores sem "Cais &", Transporte visível, Credenciais separadas, Mapa de Horas de Subcontratados
// Empilhadores sem 'Cais &' → e2e ui-contracts. Bloco 'Como é calculada a preparação' fora do meio da ficha: detalhe (text-tests.md).

const credModel = buildCredentialsModel({
  fair: { name: 'Anuga' },
  team: [
    {
      id: 'ft1',
      workerId: 'w1',
      badgeStatus: 'Emitido / Entregue',
      exhibitorBadgeStatus: 'Submetido no Portal',
    },
  ],
  workers: [{ id: 'w1', name: 'Carlos' }],
});
assert.equal(credModel.teamRows[0].badgeStatus, 'Emitido / Entregue');
assert.equal(credModel.teamRows[0].exhibitorBadgeStatus, 'Submetido no Portal');

const subModel = buildSubcontractorTimesheetModel({
  fair: { name: 'Anuga' },
  workers: [{ id: 'w2', name: 'João', company: 'Sub Externa', isSubcontractor: true }],
  team: [{ id: 'ft2', workerId: 'w2', role: 'Carpinteiro' }],
  attendances: [{ id: 'a1', workerId: 'w2', date: '2026-10-10', status: 'Presente', hours: 8 }],
});
assert.equal(subModel.totalWorkers, 1);

const waText = formatBriefcaseWhatsAppText({
  fair: { name: 'Anuga', city: 'Colónia' },
  project: [{ projectName: 'Stand A' }],
});
assert.ok(
  waText.includes('MALA OPERACIONAL COMPLETA — Anuga'),
  'Resumo WhatsApp da Mala Operacional inválido',
);

// 7. QUALITY IMPACT: Capa da Feira, Entrega de Processo, Adjudicação Lousada, Proposta Stand e 8 Rubricas
// 'Apuramento de Custos' na ficha → e2e ui-contracts.

assert.equal(RUBRICS.length, 8, 'Devem existir 8 rubricas oficiais de custo');
assert.ok(QI_DEFAULT_ADDRESS.address.includes('Lousada'), 'Morada oficial de Lousada em falta');
assert.equal(QI_DEFAULT_ADDRESS.loadingCutoffTime, '16:00', 'Horário limite de carga deve ser 16:00');
assert.equal(QI_CAPA_ITEMS.length, 19, 'Checklist da Capa deve conter 19 itens estruturados');

const emailMinuta = generateTransportAdjudicationEmail({
  fair: { name: 'Anuga', city: 'Colónia' },
  truck: { plate: 'AA-00-BB' },
});
assert.ok(
  emailMinuta.includes('irrevogável') &&
    emailMinuta.includes('16:00') &&
    emailMinuta.includes('lacrado') &&
    !emailMinuta.includes('IRREVOG'),
  'Minuta de adjudicação com regras de Lousada inválida',
);

const deliveryHtml = generateProcessDeliverySheetHtml({ fair: { name: 'Anuga' } });
assert.ok(
  deliveryHtml.includes('FOLHA DE ENTREGA DE PROCESSO DA FEIRA') &&
    deliveryHtml.includes('Rubrica / Assinatura'),
  'Folha de entrega de processo inválida',
);

const standPropHtml = generateStandProposalHtml({
  fair: { name: 'Anuga' },
  project: { projectName: 'Stand Exemplo', budget: 15000 },
  lang: 'en',
});
assert.ok(
  standPropHtml.includes('BUDGET PROPOSAL') &&
    standPropHtml.includes('50%') &&
    standPropHtml.includes('Included Services'),
  'Proposta de orçamento de stand inválida',
);
const standPropPt = generateStandProposalHtml({
  fair: { name: 'Anuga' },
  project: { projectName: 'Stand Exemplo', budget: 15000 },
});
assert.ok(
  standPropPt.includes('PROPOSTA DE ORÇAMENTO') &&
    standPropPt.includes('Serviços Incluídos') &&
    !standPropPt.includes('Dear Sirs'),
  'Proposta em português inválida',
);

console.log('PASS feedback-ronda-geral-smoke');
