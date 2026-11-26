import { QI_CAPA_ITEMS, taskMatchesCapaDef, capaDisplayLabel, normalizeCapaGroup } from '../capa-tasks.js';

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

// Constrói a lista unificada de alíneas da Capa + Tarefas + Requisitos
export function buildUnifiedCapaModel(fair = {}, tasks = [], requirements = []) {
  const removedIds = new Set(Array.isArray(fair.removedCapaIds) ? fair.removedCapaIds : []);
  const usedTaskIds = new Set();
  const usedReqIds = new Set();
  const rows = [];

  for (const def of QI_CAPA_ITEMS) {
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

  return rows;
}
