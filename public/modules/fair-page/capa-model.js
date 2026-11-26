import {
  capaTemplateItems,
  getCapaTemplate,
  taskMatchesCapaDef,
  capaDisplayLabel,
  normalizeCapaGroup,
} from '../capa-tasks.js';

export const QI_CAPA_GROUPS = [
  'Documentação',
  'Camiões',
  'Logística em Feira',
  'Equipamentos',
  'Passes & Acessos',
  'Viagens – Hotel – Mobilidade',
  'Vários',
  'Outros Pontos Operacionais',
];

// Grupos pela ordem do modelo + grupos do modelo editado; fair.capaGroupOrder (setas ↑↓ na Capa) manda.
export function capaGroupsFor(fair = {}, rows = []) {
  const extraGroups = [
    ...Object.values(getCapaTemplate().groups || {}),
    ...(getCapaTemplate().extra || []).map((x) => x.group),
  ];
  const all = [...new Set([...QI_CAPA_GROUPS, ...extraGroups, ...rows.map((x) => x.group)])];
  const order = Array.isArray(fair.capaGroupOrder) ? fair.capaGroupOrder : [];
  const pos = (g) => {
    const i = order.indexOf(g);
    return i < 0 ? order.length + all.indexOf(g) : i;
  };
  return all.sort((a, b) => pos(a) - pos(b));
}

// Chave estável de uma linha (para guardar a ordem): alínea-padrão pelo id, resto pelo registo.
export const capaRowOrderKey = (row) => row.qiCapaId || `${row.recordType}:${row.recordId}`;

function sortByFairOrder(rows, fair) {
  const order = Array.isArray(fair.capaRowOrder) ? fair.capaRowOrder : [];
  if (!order.length) return rows;
  const idx = new Map(order.map((k, i) => [k, i]));
  return rows
    .map((r, i) => [r, i])
    .sort(([a, ia], [b, ib]) => {
      const pa = idx.has(capaRowOrderKey(a)) ? idx.get(capaRowOrderKey(a)) : order.length + ia;
      const pb = idx.has(capaRowOrderKey(b)) ? idx.get(capaRowOrderKey(b)) : order.length + ib;
      return pa - pb;
    })
    .map(([r]) => r);
}

// Constrói a lista unificada de alíneas da Capa + Tarefas + Requisitos
export function buildUnifiedCapaModel(fair = {}, tasks = [], requirements = []) {
  const removedIds = new Set(Array.isArray(fair.removedCapaIds) ? fair.removedCapaIds : []);
  const usedTaskIds = new Set();
  const usedReqIds = new Set();
  const rows = [];

  for (const def of capaTemplateItems()) {
    if (removedIds.has(def.id)) continue;
    const t = (tasks || []).find(
      (x) => !x.archived && !usedTaskIds.has(String(x.id)) && taskMatchesCapaDef(x, def),
    );
    if (t) usedTaskIds.add(String(t.id));
    rows.push({
      key: t ? `task:${t.id}` : `def:${def.id}`,
      qiCapaId: def.id,
      recordType: 'task',
      recordId: t?.id || '',
      group: normalizeCapaGroup(t?.group) || def.group,
      label: t ? capaDisplayLabel(t, def) : def.label,
      state: t?.state || 'Por fazer',
      handledBy: t?.handledBy || 'Nós',
      due: t?.due || '',
      dueManuallyEdited: !!t?.dueManuallyEdited,
      notes: t?.notes || '',
      noteColor: t?.noteColor || '',
      link: t?.link || '',
      subItems: Array.isArray(t?.subItems) ? t.subItems : [],
      completed: t?.state === 'Concluído',
    });
  }

  for (const t of (tasks || []).filter((x) => !x.archived && !usedTaskIds.has(String(x.id)))) {
    rows.push({
      key: `task:${t.id}`,
      qiCapaId: t.qiCapaId || '',
      recordType: 'task',
      recordId: t.id,
      group: normalizeCapaGroup(t.group) || 'Outros Pontos Operacionais',
      label: t.title || 'Tarefa',
      state: t.state || 'Por fazer',
      handledBy: t.handledBy || 'Nós',
      due: t.due || '',
      dueManuallyEdited: !!t.dueManuallyEdited,
      notes: t.notes || '',
      noteColor: t.noteColor || '',
      link: t.link || '',
      subItems: Array.isArray(t.subItems) ? t.subItems : [],
      completed: t.state === 'Concluído',
    });
  }

  for (const r of (requirements || []).filter((x) => !x.archived && !usedReqIds.has(String(x.id)))) {
    rows.push({
      key: `requirement:${r.id}`,
      qiCapaId: '',
      recordType: 'requirement',
      recordId: r.id,
      group: normalizeCapaGroup(r.group) || 'Logística em Feira',
      label: r.title || 'Requisito',
      state: r.state || 'Por tratar',
      handledBy: r.handledBy || 'Nós',
      due: r.due || '',
      notes: r.notes || '',
      noteColor: r.noteColor || '',
      completed: r.state === 'Concluído',
    });
  }

  return sortByFairOrder(rows, fair);
}
