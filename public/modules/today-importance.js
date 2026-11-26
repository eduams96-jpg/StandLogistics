// Importância de uma linha do Hoje (pura): late > over > soon > normal.
const DAY = 864e5;
const LATE_STATES = new Set(['late', 'overdue', 'critical']);
const dayNumber = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : NaN;
};
export function importanceOf({ date, state, overBudget } = {}, today) {
  const diff = dayNumber(date) - dayNumber(today);
  if (LATE_STATES.has(String(state || '').toLowerCase()) || diff < 0) return 'late';
  if (overBudget) return 'over';
  return diff <= 3 ? 'soon' : 'normal';
}
export function clampDays(n) {
  const v = Math.trunc(Number(n));
  if (!Number.isFinite(v) || v < 1) return 7;
  return Math.min(90, v);
}
