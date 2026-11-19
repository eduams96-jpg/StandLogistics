import { n, date } from './record-helpers.mjs';

// Difere de propósito de app/record-helpers.mjs (tolera undefined; fairStart/fairEnd têm outra ordem de datas).
export const uniq = (a) => [...new Set((a || []).filter(Boolean).map(String))];
export const today = () => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d;
};
export const daysTo = (v) => {
  const d = date(v);
  return d ? Math.round((d - today()) / 86400000) : null;
};
export const fairStart = (f) => f.anticipationStart || f.buildStart || f.eventStart || f.eventEnd || '';
export const fairEnd = (f) =>
  f.dismantleEnd || f.dismantleStart || f.eventEnd || f.eventStart || fairStart(f);
export const money = (v) => Math.round(n(v) * 100) / 100;
export function severityRank(v) {
  return { critical: 0, high: 1, medium: 2, low: 3 }[String(v || '').toLowerCase()] ?? 9;
}
export function targetFor(e) {
  if (['rfq', 'invoice'].includes(e.type)) return 'procurement';
  if (e.type === 'budget') return 'finance';
  if (e.type === 'document') return 'documents';
  if (e.type === 'travel') return 'travel';
  if (e.type === 'availability') return 'team';
  if (e.type === 'accommodation') return e.fairId ? 'fairs' : 'travel';
  if (['task', 'requirement'].includes(e.type)) return e.fairId ? 'fairs' : 'alerts';
  return e.fairId ? 'fairs' : 'alerts';
}

export function groupByFair(items) {
  const out = new Map();
  for (const item of items) {
    const key = String(item.fairId || '');
    if (!key) continue;
    const rows = out.get(key);
    if (rows) rows.push(item);
    else out.set(key, [item]);
  }
  return out;
}
