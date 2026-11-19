import { s } from './record-helpers.mjs';
import { __pl, uniq, issue } from './intelligence-helpers.mjs';

export function checkLogistics(c, issues) {
  const { travels, stays, tasks, requirements, fm } = c;
  for (const a of stays.filter((x) => !x.archived)) {
    const rooms = Array.isArray(a.rooms) ? a.rooms : Array.isArray(a.roomRows) ? a.roomRows : [],
      people = uniq([...(a.workerIds || []), ...rooms.flatMap((r) => r.workerIds || [])]),
      assigned = rooms.flatMap((r) => r.workerIds || []).map(String),
      dups = assigned.filter((x, i) => assigned.indexOf(x) !== i),
      capacity = rooms.reduce(
        (z, r) => z + ({ SINGLE: 1, TWIN: 2, TRIPLE: 3 }[String(r.type || '').toUpperCase()] || 1),
        0,
      );
    if (rooms.length && people.some((x) => !assigned.includes(String(x))))
      issue(
        issues,
        'medium',
        'stay-room-unassigned',
        'accommodation',
        a.id,
        `${a.hotel || 'Alojamento'} · pessoas sem quarto`,
        `${__pl(people.filter((x) => !assigned.includes(String(x))).length, 'pessoa', 'pessoas')} no alojamento ainda sem quarto.`,
        { fairId: a.fairId || '' },
      );
    if (assigned.length > capacity)
      issue(
        issues,
        'high',
        'stay-over-capacity',
        'accommodation',
        a.id,
        `${a.hotel || 'Alojamento'} · lotação excedida`,
        `${assigned.length} pessoas para ${capacity} lugares.`,
        { fairId: a.fairId || '' },
      );
    if (dups.length)
      issue(
        issues,
        'high',
        'stay-room-duplicate',
        'accommodation',
        a.id,
        `${a.hotel || 'Alojamento'} · pessoa repetida em quartos`,
        'Revê o mapa de quartos.',
        { fairId: a.fairId || '' },
      );
  }
  for (const t of travels.filter((x) => !x.archived)) {
    if (!t.fairId || !fm.has(String(t.fairId)))
      issue(
        issues,
        'critical',
        'travel-no-fair',
        'travel',
        t.id,
        'Viagem sem Feira válida',
        t.type || 'Viagem',
        { fairId: t.fairId || '' },
      );
    const ids = (t.workerIds || [t.workerId]).filter(Boolean);
    if (!ids.length)
      issue(
        issues,
        'medium',
        'travel-no-passengers',
        'travel',
        t.id,
        `${t.type || 'Viagem'} · sem passageiros`,
        'Adiciona pelo menos um trabalhador.',
        { fairId: t.fairId || '' },
      );
    if (!t.date)
      issue(
        issues,
        'medium',
        'travel-no-date',
        'travel',
        t.id,
        `${t.type || 'Viagem'} · data em falta`,
        'Sem data, o movimento não aparece corretamente no planeamento.',
        { fairId: t.fairId || '' },
      );
  }
  for (const x of [
    ...tasks.map((v) => ({ ...v, _type: 'task' })),
    ...requirements.map((v) => ({ ...v, _type: 'requirement' })),
  ].filter((x) => !x.archived)) {
    if (!s(x.title))
      issue(
        issues,
        'medium',
        `${x._type}-no-title`,
        x._type,
        x.id,
        `${x._type === 'task' ? 'Tarefa' : 'Requisito'} sem título`,
        'Indica uma descrição curta.',
        { fairId: x.fairId || '' },
      );
    if (!x.fairId || !fm.has(String(x.fairId)))
      issue(
        issues,
        'high',
        `${x._type}-no-fair`,
        x._type,
        x.id,
        `${x.title || x._type} · Feira inválida`,
        'O ponto operacional não está ligado a uma Feira existente.',
        { fairId: x.fairId || '' },
      );
  }
}
