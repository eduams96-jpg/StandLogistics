// Alíneas-padrão da Capa da feira e tarefas criadas automaticamente (sem dependências de UI).

export const QI_CAPA_ITEMS = [
  // 1. Documentação
  { id: 'doc_forms', group: 'Documentação', label: 'Formulários da Feira submetidos' },
  { id: 'doc_anticipation', group: 'Documentação', label: 'Pedido de Antecipação de montagem aprovado' },
  // 2. Camiões
  {
    id: 'truck_contract',
    group: 'Camiões & Logística',
    label: 'Contratação e adjudicação de Camião efetuada',
  },
  {
    id: 'truck_load_factory',
    group: 'Camiões & Logística',
    label: 'Carga nas instalações de Lousada (até às 16h / Lacrado)',
  },
  { id: 'truck_unload_fair', group: 'Camiões & Logística', label: 'Descarga do camião no pavilhão da feira' },
  {
    id: 'truck_reload_fair',
    group: 'Camiões & Logística',
    label: 'Carregamento do camião no final da desmontagem',
  },
  {
    id: 'truck_unload_factory',
    group: 'Camiões & Logística',
    label: 'Descarga de retorno nas instalações de Lousada',
  },
  // 3. Requisições de Recinto
  { id: 'req_forklift', group: 'Requisições do Recinto', label: 'Requisição de Empilhador no pavilhão' },
  {
    id: 'req_storage',
    group: 'Requisições do Recinto',
    label: 'Requisição de Armazenamento de Vazios / Caixas',
  },
  {
    id: 'req_electric',
    group: 'Requisições do Recinto',
    label: 'Requisição de Eletricidade e Quadro elétrico',
  },
  {
    id: 'req_rigging',
    group: 'Requisições do Recinto',
    label: 'Requisição de Pontos de Suspensão / Rigging',
  },
  // 4. Equipamentos
  { id: 'eq_rent_lift', group: 'Equipamentos', label: 'Aluguer do manual lift / porta-paletes elétrico' },
  { id: 'eq_pickup_lift', group: 'Equipamentos', label: 'Levantamento do manual lift no local' },
  { id: 'eq_return_lift', group: 'Equipamentos', label: 'Devolução do manual lift' },
  // 5. Passes & Acessos
  { id: 'pass_truck_build', group: 'Passes & Acessos', label: 'Passe de Camião — Montagem' },
  { id: 'pass_truck_dis', group: 'Passes & Acessos', label: 'Passe de Camião — Desmontagem' },
  { id: 'pass_parking', group: 'Passes & Acessos', label: 'Cartões / Passes de Estacionamento' },
  {
    id: 'pass_team_build',
    group: 'Passes & Acessos',
    label: 'Credenciais de Equipa — Montagem / Desmontagem',
  },
  { id: 'pass_team_expo', group: 'Passes & Acessos', label: 'Passes de Expositor — Feira' },
];

// Depois de adjudicar um camião: tarefa para pedir matrícula e contacto do motorista (uma por transportador), prazo daqui a 2 dias.
export function plateReminderTitle(vendor = '') {
  return `Pedir matrícula do reboque e contacto do motorista${vendor ? ` — ${vendor}` : ''}`;
}
export async function ensurePlateReminder({ fairId, vendor = '', api, today = new Date() }) {
  if (!fairId) return null;
  const title = plateReminderTitle(vendor);
  const res = await api('/records/task?fairId=' + encodeURIComponent(fairId));
  if ((res?.items || []).some((t) => !t.archived && t.title === title)) return null;
  const due = new Date(today.getTime() + 2 * 86400000).toISOString().slice(0, 10);
  return api('/records/task', {
    method: 'POST',
    json: {
      fairId,
      group: 'Transportes',
      title,
      handledBy: 'Nós',
      state: 'Por fazer',
      due,
      notes: 'Criada automaticamente ao adjudicar o transporte.',
    },
  });
}

// Marca uma alínea-padrão da Capa como Concluída (cria a tarefa se ainda não existir); respeita 'Concluído' e 'Não aplicável'
export async function completeCapaItem({ fairId, capaId, api }) {
  const def = QI_CAPA_ITEMS.find((x) => x.id === capaId);
  if (!def || !fairId) return null;
  const tasks = (await api('/records/task?fairId=' + encodeURIComponent(fairId)))?.items || [];
  const t = tasks.find((x) => !x.archived && (x.qiCapaId === def.id || x.title === def.label));
  if (t && ['Concluído', 'Não aplicável'].includes(t.state)) return t;
  const done = { state: 'Concluído', completedAt: new Date().toISOString(), qiCapaId: def.id };
  if (t)
    return api('/records/task/' + encodeURIComponent(t.id), { method: 'PATCH', json: { ...t, ...done } });
  return api('/records/task', {
    method: 'POST',
    json: { fairId, group: def.group, title: def.label, handledBy: 'Nós', due: '', notes: '', ...done },
  });
}
