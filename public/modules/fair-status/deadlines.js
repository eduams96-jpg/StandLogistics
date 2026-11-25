// Prazos dos próximos `days` dias e os já atrasados — mesmas fontes de upcomingDeadlines (Mapa de Controlo).
import { taskDue, taskState } from '../task-fields.js';
import { addDays, day, active, pl } from './text.js';

export function deadlines(data, d, { today, days = 14 }) {
  const until = addDays(today, days);
  const out = [];
  const push = (date, texto, seccao) => {
    const dt = day(date);
    if (dt && dt <= until)
      out.push({ data: dt, texto, abrir: seccao ? { seccao } : {}, atrasado: dt < today });
  };
  const f = d.fair;
  for (const [nome, v] of [
    ['Antecipação', f.anticipationStart],
    ['Montagem', f.buildStart],
    ['Feira', f.eventStart],
    ['Desmontagem', f.dismantleStart],
  ]) {
    if (day(v) >= today) push(v, `Início ${nome}`, '');
  }
  for (const t of [...active(data.task), ...active(data.requirement)]) {
    if (taskDue(t) && !['Concluído', 'Não aplicável'].includes(taskState(t)))
      push(taskDue(t), t.title || 'Tarefa', 'fairSecTasks');
  }
  for (const t of active(data.travel)) {
    if (t.date && t.status !== 'Adjudicado' && day(t.date) >= today) {
      push(
        t.date,
        `${t.type || 'Viagem'}${t.flightNumber ? ` ${t.flightNumber}` : ''} por adjudicar/emitir`,
        'fairSecTravel',
      );
    }
  }
  for (const s of d.stays) {
    if (s.checkin && s.status !== 'Adjudicado' && day(s.checkin) >= today) {
      push(s.checkin, `Hotel ${s.hotel || ''} por adjudicar`.trim(), 'fairSecStay');
    }
  }
  for (const leg of ['ida', 'volta']) {
    const p = d.transport.pernas[leg];
    if (!p.data || p.data < today) continue;
    const falta =
      p.estado === 'em_cotacao'
        ? 'por adjudicar'
        : p.adjudicacao && !p.camioes.length
          ? 'sem camião'
          : p.adjudicacao && p.camioes.some((c) => !c.matricula)
            ? 'sem matrícula'
            : '';
    if (falta) push(p.data, `Transporte de ${leg}: ${falta}`, 'fairSecTransport');
  }
  const badges = d.team.filter((x) => !/emitid|não aplic/i.test(x.badgeStatus || ''));
  if (badges.length && f.buildStart && day(f.buildStart) >= today) {
    push(
      addDays(f.buildStart, -3),
      `${pl(badges.length, 'passe', 'passes')} de montagem por emitir (3 dias antes)`,
      'fairSecTeam',
    );
  }
  return out.sort((a, b) => a.data.localeCompare(b.data));
}
