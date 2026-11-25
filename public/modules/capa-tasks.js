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

export const PLATE_REMINDER_CAPA_ID = 'truck_plate_driver';
const PLATE_PREFIX = 'Pedir matrícula do reboque e contacto do motorista';

// Depois de adjudicar um camião: tarefa para pedir matrícula e contacto do motorista (uma por transportador),
// com data limite 5 dias antes da antecipação (ou da montagem se não houver antecipação).
export function plateReminderTitle(vendor = '') {
  return `${PLATE_PREFIX}${vendor ? ` — ${vendor}` : ''}`;
}

export function plateReminderDueDate(fair = null, today = new Date()) {
  const ref = String(fair?.anticipationStart || fair?.buildStart || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(ref)) {
    const base = new Date(`${ref}T12:00:00Z`);
    if (!Number.isNaN(base.getTime())) {
      return new Date(base.getTime() - 5 * 86400000).toISOString().slice(0, 10);
    }
  }
  return new Date(today.getTime() + 2 * 86400000).toISOString().slice(0, 10);
}

export async function ensurePlateReminder({ fairId, fair = null, vendor = '', api, today = new Date() }) {
  if (!fairId) return null;
  const title = plateReminderTitle(vendor);
  const res = await api('/records/task?fairId=' + encodeURIComponent(fairId));
  const existing = (res?.items || []).find((t) => !t.archived && t.title === title);
  let resolvedFair = fair;
  if (!resolvedFair?.anticipationStart && !resolvedFair?.buildStart) {
    resolvedFair = (await api('/records/fair/' + encodeURIComponent(fairId)).catch(() => null))?.item || fair;
  }
  const due = plateReminderDueDate(resolvedFair, today);
  const hasAnchor = /^\d{4}-\d{2}-\d{2}$/.test(
    String(resolvedFair?.anticipationStart || resolvedFair?.buildStart || '').slice(0, 10),
  );
  if (existing) {
    if (hasAnchor && !existing.dueManuallyEdited && existing.state !== 'Concluído' && existing.due !== due) {
      await api('/records/task/' + encodeURIComponent(existing.id), {
        method: 'PATCH',
        json: { ...existing, due },
      });
      existing.due = due;
    }
    return null;
  }
  return api('/records/task', {
    method: 'POST',
    json: {
      fairId,
      group: 'Transportes',
      title,
      qiCapaId: PLATE_REMINDER_CAPA_ID,
      handledBy: 'Nós',
      state: 'Por fazer',
      due,
      notes: 'Criada automaticamente ao adjudicar o transporte.',
    },
  });
}

// Atualiza tarefas de matrícula/motorista antigas (ex. antes da v0.77.0 com "+2 dias") para 5 dias antes da antecipação/montagem.
export async function syncStalePlateReminders({ fairId, fair = null, tasks = [], api }) {
  if (!fairId || !api || !Array.isArray(tasks) || !tasks.length) return 0;
  const anchor = String(fair?.anticipationStart || fair?.buildStart || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return 0;
  const expectedDue = plateReminderDueDate(fair);
  let updated = 0;
  for (const t of tasks) {
    if (t.archived || t.state === 'Concluído' || t.dueManuallyEdited) continue;
    const isPlateTask =
      t.qiCapaId === PLATE_REMINDER_CAPA_ID || String(t.title || '').startsWith(PLATE_PREFIX);
    if (!isPlateTask || t.due === expectedDue) continue;
    await api('/records/task/' + encodeURIComponent(t.id), {
      method: 'PATCH',
      json: { ...t, due: expectedDue },
    });
    t.due = expectedDue;
    updated++;
  }
  return updated;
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

// Quando deixa de existir transporte adjudicado na feira, limpa a tarefa da matrícula e repõe a contratação como Por fazer.
export async function syncTransportRemoval({ fairId, api }) {
  if (!fairId || !api) return null;
  const fid = encodeURIComponent(fairId);
  const [docsRes, trucksRes, tasksRes] = await Promise.all([
    api('/records/fair_transport_doc?fairId=' + fid).catch(() => ({ items: [] })),
    api('/records/truck?fairId=' + fid).catch(() => ({ items: [] })),
    api('/records/task?fairId=' + fid).catch(() => ({ items: [] })),
  ]);
  const hasAwardedQuote = (docsRes?.items || []).some(
    (d) => !d.archived && d.docType === 'freight_quote' && d.status === 'Adjudicada',
  );
  const hasAwardedTruck = (trucksRes?.items || []).some((t) => !t.archived && t.status === 'Adjudicado');
  if (hasAwardedQuote || hasAwardedTruck) return null;

  const tasks = (tasksRes?.items || []).filter((t) => !t.archived);
  const ops = [];
  for (const t of tasks) {
    if (t.qiCapaId === PLATE_REMINDER_CAPA_ID || String(t.title || '').startsWith(PLATE_PREFIX)) {
      ops.push(api('/records/task/' + encodeURIComponent(t.id), { method: 'DELETE' }).catch(() => {}));
    } else if (
      t.qiCapaId === 'truck_contract' ||
      t.title === 'Contratação e adjudicação de Camião efetuada'
    ) {
      if (t.state === 'Concluído') {
        ops.push(
          api('/records/task/' + encodeURIComponent(t.id), {
            method: 'PATCH',
            json: { ...t, state: 'Por fazer', completedAt: '' },
          }).catch(() => {}),
        );
      }
    }
  }
  await Promise.all(ops);
  return ops.length;
}
