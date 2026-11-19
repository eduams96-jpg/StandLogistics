// Ajudantes de registos partilhados (corpo idêntico ao que existia em operations.mjs e intelligence.mjs).
export const n = (v) => Number(v) || 0;
export const s = (v) => String(v ?? '').trim();
export const norm = (v) =>
  s(v)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export const date = (v) => {
  if (!v) return null;
  const d = new Date(String(v).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
};
export const activeFair = (f) =>
  !f.archived && !f.isClosed && !['Concluída', 'Concluído', 'Fechada', 'Cancelada'].includes(f.state);
