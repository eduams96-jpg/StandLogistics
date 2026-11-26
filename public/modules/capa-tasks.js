// Alíneas-padrão da Capa da feira e tarefas criadas automaticamente (sem dependências de UI).

export const QI_CAPA_ITEMS = [
  // 1. Documentação
  { id: 'doc_forms', group: 'Documentação', label: 'Formulários da Feira submetidos' },
  { id: 'doc_anticipation', group: 'Documentação', label: 'Pedido de Antecipação' },
  // 2. Camiões
  { id: 'truck_contract', group: 'Camiões', label: 'Adjudicação de transporte' },
  { id: 'truck_load_factory', group: 'Camiões', label: 'Carga nas nossas instalações de Lousada' },
  { id: 'truck_unload_fair', group: 'Camiões', label: 'Descarga do camião no pavilhão da feira' },
  { id: 'truck_reload_fair', group: 'Camiões', label: 'Carregamento do camião no final da desmontagem' },
  { id: 'truck_unload_factory', group: 'Camiões', label: 'Descarga nas nossas instalações' },
  // 3. Logística em Feira
  { id: 'req_forklift', group: 'Logística em Feira', label: 'Requisição de Empilhador' },
  { id: 'req_storage', group: 'Logística em Feira', label: 'Requisição de Armazenamento' },
  { id: 'req_electric', group: 'Logística em Feira', label: 'Requisição de Eletricidade' },
  { id: 'req_rigging', group: 'Logística em Feira', label: 'Requisição de Pontos de Suspensão' },
  // 4. Equipamentos
  { id: 'eq_rent_lift', group: 'Equipamentos', label: 'Aluguer do manual lift / porta-paletes elétrico' },
  { id: 'eq_pickup_lift', group: 'Equipamentos', label: 'Levantamento do manual lift' },
  { id: 'eq_return_lift', group: 'Equipamentos', label: 'Devolução do manual lift' },
  // 5. Passes & Acessos
  { id: 'pass_truck_build', group: 'Passes & Acessos', label: 'Passe de Camião — Montagem' },
  { id: 'pass_truck_dis', group: 'Passes & Acessos', label: 'Passe de Camião — Desmontagem' },
  { id: 'pass_parking', group: 'Passes & Acessos', label: 'Passes de Estacionamento' },
  {
    id: 'pass_team_build',
    group: 'Passes & Acessos',
    label: 'Credenciais de Equipa — Montagem / Desmontagem',
  },
  { id: 'pass_team_expo', group: 'Passes & Acessos', label: 'Passes de Expositor — Feira' },
  // 6. Viagens – Hotel – Mobilidade
  ...[
    ['staff', 'Funcionários'],
    ['board', 'Direção'],
    ['graphics', 'Gráficos'],
  ].flatMap(([key, who]) => [
    { id: `trip_flights_${key}`, group: 'Viagens – Hotel – Mobilidade', label: `Marcação Viagens – ${who}` },
    { id: `trip_hotel_${key}`, group: 'Viagens – Hotel – Mobilidade', label: `Marcação Hotel – ${who}` },
    { id: `trip_car_${key}`, group: 'Viagens – Hotel – Mobilidade', label: `Marcação Rent a Car – ${who}` },
  ]),
  // 7. Vários
  {
    id: 'misc_pallet_files',
    group: 'Vários',
    label: 'Criação pasta / ficheiros para o embalamento apontar as paletes',
  },
  { id: 'misc_client_samples', group: 'Vários', label: 'Amostras dos clientes' },
];

// Modelo da Capa editável em Definições/Capa (app_config.main.capaTemplate):
//   { labels: {id: 'novo nome'}, groups: {id: 'grupo'}, hidden: [id], extra: [{id, group, label}] }
// Aplica-se a todas as feiras. Sem modelo guardado ficam as alíneas-padrão acima.
let capaTemplate = null;

export function normalizeCapaTemplate(raw = null) {
  const t = raw && typeof raw === 'object' ? raw : {};
  const text = (v, max = 200) =>
    String(v ?? '')
      .trim()
      .slice(0, max);
  const labels = {},
    groups = {};
  for (const [k, v] of Object.entries(t.labels || {})) if (text(v)) labels[k] = text(v);
  for (const [k, v] of Object.entries(t.groups || {})) if (text(v, 80)) groups[k] = text(v, 80);
  const extra = (Array.isArray(t.extra) ? t.extra : [])
    .map((x) => ({ id: text(x?.id, 60), group: text(x?.group, 80) || 'Vários', label: text(x?.label) }))
    .filter((x) => /^tpl_[a-z0-9_]+$/i.test(x.id) && x.label);
  const hidden = [
    ...new Set((Array.isArray(t.hidden) ? t.hidden : []).map((x) => text(x, 60)).filter(Boolean)),
  ];
  return { labels, groups, hidden, extra };
}

export function setCapaTemplate(raw = null) {
  capaTemplate = raw ? normalizeCapaTemplate(raw) : null;
}

export function getCapaTemplate() {
  return capaTemplate || normalizeCapaTemplate(null);
}

// Alíneas-padrão efetivas (modelo aplicado), pela ordem do modelo.
export function capaTemplateItems(template = capaTemplate) {
  if (!template) return QI_CAPA_ITEMS;
  const hidden = new Set(template.hidden || []);
  return [
    ...QI_CAPA_ITEMS.filter((x) => !hidden.has(x.id)).map((x) => ({
      ...x,
      label: template.labels?.[x.id] || x.label,
      group: template.groups?.[x.id] || x.group,
    })),
    ...(template.extra || []).filter((x) => !hidden.has(x.id)),
  ];
}

// Nomes usados até à v0.90 — tarefas já criadas com estes títulos/grupos passam a mostrar os novos.
export const QI_CAPA_LEGACY_LABELS = {
  doc_anticipation: ['Pedido de Antecipação de montagem aprovado'],
  truck_contract: ['Contratação e adjudicação de Camião efetuada'],
  truck_load_factory: ['Carga nas instalações de Lousada (até às 16h / Lacrado)'],
  truck_unload_factory: ['Descarga de retorno nas instalações de Lousada'],
  req_forklift: ['Requisição de Empilhador no pavilhão'],
  req_storage: ['Requisição de Armazenamento de Vazios / Caixas'],
  req_electric: ['Requisição de Eletricidade e Quadro elétrico'],
  req_rigging: ['Requisição de Pontos de Suspensão / Rigging'],
  eq_pickup_lift: ['Levantamento do manual lift no local'],
  pass_parking: ['Cartões / Passes de Estacionamento'],
};

export const QI_CAPA_LEGACY_GROUPS = {
  'Camiões & Logística': 'Camiões',
  'Requisições do Recinto': 'Logística em Feira',
};

export function normalizeCapaGroup(group) {
  return QI_CAPA_LEGACY_GROUPS[group] || group;
}

// Uma tarefa corresponde a uma alínea-padrão pelo id, pelo título atual ou por um título antigo.
export function taskMatchesCapaDef(task, def) {
  if (!task || !def) return false;
  if (task.qiCapaId) return task.qiCapaId === def.id;
  const title = String(task.title || '');
  const base = QI_CAPA_ITEMS.find((x) => x.id === def.id);
  return (
    title === def.label ||
    (base && title === base.label) ||
    (QI_CAPA_LEGACY_LABELS[def.id] || []).includes(title)
  );
}

// Título a mostrar: se a tarefa ainda tem o título antigo da alínea, mostra o novo.
export function capaDisplayLabel(task, def) {
  const title = String(task?.title || '');
  if (!title) return def?.label || '';
  const base = def && QI_CAPA_ITEMS.find((x) => x.id === def.id);
  if (def && ((QI_CAPA_LEGACY_LABELS[def.id] || []).includes(title) || (base && title === base.label)))
    return def.label;
  return title;
}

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
  const t = tasks.find((x) => !x.archived && taskMatchesCapaDef(x, def));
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
      taskMatchesCapaDef(
        t,
        QI_CAPA_ITEMS.find((x) => x.id === 'truck_contract'),
      )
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
