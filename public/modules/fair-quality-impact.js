// Stand Logistics — Módulo Especial Quality Impact
// Alinhado a 100% com o Template Oficial da Empresa (Capa Unificada com Tarefas/Alertas, Custos Editáveis nas 8 Rubricas, Adjudicação Direta, Entrega Processo, Propostas)
// Fachada: reexporta os módulos de fair-page/ que fazem o trabalho (modelo da Capa, folha de entrega e
// proposta, modal da Capa, orçamento por rubrica, dossier e mapa de quartos).
import { QI_CAPA_ITEMS } from './capa-tasks.js';
import {
  exportFairCapaAndCostsCsv,
  openFairCapaAndCostsPrint,
  openPrintableHtmlWindow,
} from './money/export.js';
export { QI_CAPA_ITEMS };
export { exportFairCapaAndCostsCsv, openFairCapaAndCostsPrint, openPrintableHtmlWindow };
export { openFairsCostComparisonModal } from './money/export.js';
export { QI_CAPA_GROUPS, buildUnifiedCapaModel } from './fair-page/capa-model.js';
export {
  generateProcessDeliverySheetHtml,
  generateStandProposalHtml,
  openProcessDeliverySheet,
  openStandProposalFlow,
} from './fair-page/proposals.js';
export { openFairCapaModal } from './fair-page/capa-modal.js';
export { openRubricStandBudgetModal } from './fair-page/rubric-budget.js';
export { openFairDossierImpl } from './fair-page/dossier-view.js';
export { openRoomPlannerImpl } from './fair-page/room-planner.js';
