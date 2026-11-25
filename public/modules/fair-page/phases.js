// Mapa fase → secções e ações da ficha da feira (separadores por fase). Puro, sem DOM.
import { truckLeg } from '../transport/legs.js';

export const PHASES = ['orcamentar', 'preparar', 'montar', 'feira', 'fechar'];
export const TABS = [...PHASES, 'adjudicacoes', 'tudo'];
export const TAB_LABELS = {
  orcamentar: 'Orçamentar',
  preparar: 'Preparar',
  montar: 'Montar',
  feira: 'Feira',
  fechar: 'Fechar',
  adjudicacoes: '✓ Adjudicações',
  tudo: 'Ver tudo',
};

export const SECTION_PHASES = {
  fairSecContext: ['orcamentar'],
  fairSecTimeline: ['orcamentar'],
  fairSecData: ['orcamentar'],
  fairSecProjects: ['orcamentar'],
  fairSecStaffing: ['preparar'],
  fairSecTeam: ['preparar'],
  fairSecCredentials: ['preparar'],
  fairSecTasks: ['preparar'],
  fairSecDocs: ['preparar'],
  fairSecStayTravel: ['preparar'],
  fairSecTravel: ['preparar'],
  fairSecContacts: ['feira'],
  fairSecOccurrences: ['feira'],
  fairSecTransport: ['preparar'],
  fairSecForklifts: ['preparar'],
  fairSecAttendance: ['montar'],
  fairSecFinance: ['orcamentar', 'fechar'],
  fairSecCloseout: ['fechar'],
  fairSecAdjudications: ['adjudicacoes'],
};

export function phaseAttr(sectionId) {
  const phases = SECTION_PHASES[sectionId];
  if (!phases) throw new Error(`Secção sem fases: ${sectionId}`);
  return `data-phases="${phases.join(' ')}"`;
}

// move = o próprio botão passa a viver na barra; proxy = botão data-phase-click que clica no original.
export const PHASE_ACTIONS = {
  orcamentar: [
    { id: 'fairFreightQuotesBtn', label: 'Cotações de frete', kind: 'proxy' },
    { id: 'fairTripAdjMap', label: 'Voos e hotel em cotação', kind: 'proxy' },
    { id: 'fairCompareEditions', label: 'Comparar edições', kind: 'proxy' },
  ],
  preparar: [
    {
      id: 'fairCapaBtn',
      label: 'Capa da Feira',
      title: 'Capa Operacional, Requisitos, Tarefas & Prazos',
      kind: 'move',
      primary: true,
    },
    {
      id: 'fairConflictsBtn',
      label: 'Conflitos',
      title: 'Detetor e Mapa Visual de Sobreposições de Equipa e Camiões',
      kind: 'move',
    },
  ],
  montar: [
    {
      id: 'fairOfflineBriefcase',
      label: '📋 Ficha de Feira',
      title: 'Ficha de Feira completa (PDF, WhatsApp, HTML offline, instruções e documentos por trabalhador)',
      kind: 'move',
      primary: true,
    },
    {
      id: 'fairProcessDeliveryBtn',
      label: 'Entrega Processo',
      title: 'Folha de Entrega de Processo para Assinatura dos Montadores',
      kind: 'move',
    },
  ],
  feira: [{ id: 'fairNotesBtn', label: 'Notas', kind: 'proxy' }],
  fechar: [
    { id: 'fairCloseoutBtn', label: '📋 Pós-Feira', kind: 'move' },
    { id: 'fairFinanceDetail', label: 'Faturas e custos', kind: 'proxy' },
    { id: 'fairClose', label: 'Encerrar Feira', kind: 'proxy' },
  ],
};

export { truckLeg };

export function tabCounts(status) {
  const counts = Object.fromEntries(TABS.map((t) => [t, 0]));
  for (const p of status?.pendencias || []) {
    if (p.fase in counts && p.fase !== 'tudo') counts[p.fase] += 1;
    counts.tudo += 1;
  }
  return counts;
}

export function initialTab(saved, status) {
  return TABS.includes(saved) ? saved : status?.fase;
}
