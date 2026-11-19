export const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
// Difere de propósito de app/record-helpers.mjs; não unificar sem teste.
export const uniq = (a) => [...new Set(a.filter(Boolean).map(String))];
export function issue(out, severity, code, entityType, entityId, title, detail = '', extra = {}) {
  out.push({
    id: `${code}:${entityType}:${entityId || 'none'}`,
    severity,
    code,
    entityType,
    entityId: String(entityId || ''),
    title,
    detail,
    ...extra,
  });
}
export function dupGroups(items, keyFn) {
  const m = new Map();
  for (const x of items) {
    const k = keyFn(x);
    if (!k) continue;
    const a = m.get(k) || [];
    a.push(x);
    m.set(k, a);
  }
  return [...m.entries()].filter(([, a]) => a.length > 1);
}
