// Avisos de viagem/alojamento por feira (GET /api/areas/overview), mostrados no cabeçalho de cada grupo das Viagens.
import { dayMonth } from './group-head.js';

const WARNINGS = [
  ['semIda', 'sem ida', 'bad'],
  ['semVolta', 'sem volta', 'bad'],
  ['semAlojamento', 'sem alojamento', 'warn'],
  ['semQuarto', 'sem quarto', 'warn'],
];

const TEAM_TARGET = { fase: 'preparar', seccao: 'fairSecTeam' };

// 10–20/03 no mesmo mês; 28/02–03/03 entre meses.
export function datesText(start, end) {
  if (!start) return '';
  if (!end || end === start) return dayMonth(start);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${start.slice(8, 10)}–${dayMonth(end)}`;
  return `${dayMonth(start)}–${dayMonth(end)}`;
}

// Linha de /api/areas/overview → avisos do cabeçalho do grupo (só os que têm pessoas em falta).
export function fairGroupBadges(fairOverviewRow) {
  const p = fairOverviewRow?.people || {};
  return WARNINGS.filter(([k]) => Number(p[k]) > 0).map(([k, text, tone]) => ({
    label: `${Number(p[k])} ${text}`,
    tone,
    target: TEAM_TARGET,
  }));
}
