// Fase atual da feira, calculada pelas datas (spec do subprojeto 1, §2).
import { day, addDays } from './text.js';

export const PHASES = ['orcamentar', 'preparar', 'montar', 'feira', 'fechar'];

export function currentPhase(fair = {}, today, { hasAwardedCost = false } = {}) {
  const start = day(fair.eventStart);
  if (!start) return 'orcamentar';
  const build = day(fair.buildStart) || start;
  const end = day(fair.eventEnd) || start;
  if (!hasAwardedCost && today < addDays(build, -30)) return 'orcamentar';
  if (today < build) return 'preparar';
  if (today < start) return 'montar';
  if (today <= end) return 'feira';
  return 'fechar';
}
