// Mapa fase → secções e ações da ficha da feira (separadores por fase). Puro, sem DOM.
export const PHASES = ['orcamentar', 'preparar', 'montar', 'feira', 'fechar'];
export const TABS = [...PHASES, 'tudo'];
export const TAB_LABELS = {
  orcamentar: 'Orçamentar',
  preparar: 'Preparar',
  montar: 'Montar',
  feira: 'Feira',
  fechar: 'Fechar',
  tudo: 'Ver tudo',
};

export const SECTION_PHASES = {
  fairSecContext: ['orcamentar'],
  fairSecTimeline: ['orcamentar'],
  fairSecData: ['orcamentar'],
  fairSecProjects: ['orcamentar'],
  fairSecStaffing: ['preparar'],
  fairSecTeam: ['preparar', 'montar'],
  fairSecTasks: ['preparar'],
  fairSecDocs: ['preparar'],
  fairSecStayTravel: ['preparar'],
  fairSecTravel: ['preparar'],
  fairSecContacts: ['feira'],
  fairSecOccurrences: ['feira'],
  fairSecTransport: ['preparar', 'fechar'],
  fairSecAttendance: ['montar', 'feira'],
  fairSecFinance: ['orcamentar', 'fechar'],
  fairSecCloseout: ['fechar'],
};

export function phaseAttr(sectionId) {
  const phases = SECTION_PHASES[sectionId];
  if (!phases) throw new Error(`Secção sem fases: ${sectionId}`);
  return `data-phases="${phases.join(' ')}"`;
}

// move = o próprio botão passa a viver na barra; proxy = botão data-phase-click que clica no original.
export const PHASE_ACTIONS = {
  orcamentar: [
    { id: 'fairStandProposalBtn', label: 'Proposta ao cliente', kind: 'proxy' },
    { id: 'fairFreightQuotesBtn', label: '💶 Cotações de frete', kind: 'proxy' },
    { id: 'fairTripAdjMap', label: '✈️ Voos e hotel em cotação', kind: 'proxy' },
  ],
  preparar: [
    {
      id: 'fairCapaBtn',
      label: '📋 Capa da Feira',
      title: 'Capa Operacional, Requisitos, Tarefas & Prazos',
      kind: 'move',
      primary: true,
    },
    { id: 'fairCredMatrixBtn', label: 'Credenciação', kind: 'proxy' },
    {
      id: 'fairConflictsBtn',
      label: '📅 Conflitos',
      title: 'Detetor e Mapa Visual de Sobreposições de Equipa e Camiões',
      kind: 'move',
    },
  ],
  montar: [
    {
      id: 'fairFieldDashboardBtn',
      label: '👷 Painel de Terreno',
      title: 'Painel do Encarregado de Terreno / Modo Dia de Montagem',
      kind: 'move',
    },
    {
      id: 'fairOfflineBriefcase',
      label: '💼 Mala Offline',
      title: 'Mala Offline (PDF, WhatsApp ou Painel com Botões)',
      kind: 'move',
    },
    { id: 'fairMission', label: 'Ficha de Missão', kind: 'move' },
    {
      id: 'fairProcessDeliveryBtn',
      label: '📝 Entrega Processo',
      title: 'Folha de Entrega de Processo para Assinatura dos Montadores',
      kind: 'move',
    },
    { id: 'fairVenueHandlingBtn', label: '🏗️ Empilhadores / Time-slots', kind: 'proxy' },
    { id: 'fairCargoClaimsBtn', label: '⚠️ Danos de carga', kind: 'proxy' },
  ],
  feira: [
    { id: 'fairNotesBtn', label: '📝 Notas', kind: 'proxy' },
    { id: 'fairAddOccurrence', label: '+ Ocorrência', kind: 'proxy' },
  ],
  fechar: [
    { id: 'fairCloseoutBtn', label: '📋 Pós-Feira', kind: 'move' },
    { id: 'fairFinanceDetail', label: 'Faturas e custos', kind: 'proxy' },
    { id: 'fairClose', label: 'Encerrar Feira', kind: 'proxy' },
  ],
};

const ymd = (v) => String(v || '').slice(0, 10);

export function truckLeg(truck, fair) {
  const d = ymd(truck?.date);
  const end = ymd(fair?.eventEnd);
  return d && end && d > end ? 'volta' : 'ida';
}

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
