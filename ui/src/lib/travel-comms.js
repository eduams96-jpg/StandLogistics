import { fmtDate } from './api.js';

export function buildAgencyListText(fair, people = [], workers = []) {
  const wMap = new Map(workers.map((w) => [w.id, w]));
  const lines = [
    `LISTA DE PASSAGEIROS — ${fair?.name || 'Feira'}`,
    `Local: ${[fair?.city, fair?.country].filter(Boolean).join(' · ') || '—'}`,
    `Montagem: ${fmtDate(fair?.buildStart)} | Evento: ${fmtDate(fair?.eventStart)} → ${fmtDate(fair?.eventEnd)} | Desmontagem: ${fmtDate(fair?.dismantleEnd)}`,
    '',
  ];
  if (!people.length) {
    lines.push('Sem colaboradores atribuídos.');
    return lines.join('\n');
  }
  people.forEach((p, idx) => {
    const w = wMap.get(p.workerId);
    const extras = [p.funcao, w?.phone, w?.email, w?.idNumber && `Doc: ${w.idNumber}`].filter(Boolean).join(' · ');
    lines.push(`${idx + 1}. ${p.nome}${extras ? ` — ${extras}` : ''}`);
  });
  return lines.join('\n');
}

export function buildWorkerItineraryText(fair, person) {
  const lines = [
    `*Itinerário de Missão — ${fair?.name || 'Feira'}*`,
    `Colaborador: *${person?.nome || '—'}*${person?.funcao ? ` (${person.funcao})` : ''}`,
    `Local: ${[fair?.venue, fair?.city, fair?.country].filter(Boolean).join(' · ') || '—'}`,
    `Datas: Montagem ${fmtDate(fair?.buildStart)} · Evento ${fmtDate(fair?.eventStart)} → ${fmtDate(fair?.eventEnd)}`,
    '',
    `• *Passe do Recinto:* ${person?.passe || 'Por pedir'}`,
    `• *Voo / Viagem Ida:* ${person?.ida?.rota || 'Por confirmar'}`,
    `• *Voo / Viagem Volta:* ${person?.volta?.rota || 'Por confirmar'}`,
    `• *Alojamento:* ${person?.alojamento ? `${person.alojamento.hotel}${person.alojamento.quarto ? ` (Quarto ${person.alojamento.quarto})` : ''}` : 'Por atribuir'}`,
  ];
  return lines.join('\n');
}
