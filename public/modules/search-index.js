const flat = (v) =>
  Array.isArray(v)
    ? v.map(flat).join(' ')
    : v && typeof v === 'object'
      ? Object.values(v).map(flat).join(' ')
      : String(v ?? '');
export const normalizeSearch = (v) =>
  flat(v)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-PT')
    .replace(/\s+/g, ' ')
    .trim();
export const withSearch = (row, ...parts) => Object.assign(row, { _search: normalizeSearch(parts) });
export const searchMatch = (row, q) => !q || String(row?._search || '').includes(normalizeSearch(q));
