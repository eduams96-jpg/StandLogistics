const EURO_FORMATTER = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const DATE_FORMATTER = new Intl.DateTimeFormat('pt-PT');

export function euro(value) {
  return EURO_FORMATTER.format(Number(value) || 0);
}
export function bytes(value) {
  let n = Number(value) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}
export function esc(value = '') {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}
export function unique(values = []) {
  return [...new Set(values.filter(Boolean).map(String))];
}
export function d0(value) {
  if (!value) return null;
  const d = value instanceof Date ? new Date(value) : new Date(String(value).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : d;
}
export function fmtDate(value) {
  const d = d0(value);
  return d ? DATE_FORMATTER.format(d) : value ? esc(value) : '—';
}
export function isoDay(value) {
  const d = value instanceof Date ? new Date(value) : d0(value);
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(value, n) {
  const d = value instanceof Date ? new Date(value) : d0(value);
  if (!d) return null;
  d.setDate(d.getDate() + Number(n || 0));
  return d;
}
export function daysBetween(a, b) {
  const x = a instanceof Date ? a : d0(a),
    y = b instanceof Date ? b : d0(b);
  return x && y ? Math.round((y - x) / 86400000) : null;
}
export function overlaps(a1, a2, b1, b2) {
  const A1 = d0(a1),
    A2 = d0(a2 || a1),
    B1 = d0(b1),
    B2 = d0(b2 || b1);
  return !!(A1 && A2 && B1 && B2 && A1 <= B2 && B1 <= A2);
}
export function statusExpiry(expiry, hasValue = true, nowValue = new Date()) {
  if (!hasValue) return { key: 'missing', label: 'Em falta' };
  if (!expiry) return { key: 'missing', label: 'Sem validade' };
  const today = new Date(nowValue);
  today.setHours(0, 0, 0, 0);
  const d = d0(expiry);
  if (!d) return { key: 'missing', label: 'Data inválida' };
  const days = Math.ceil((d - today) / 86400000);
  if (days < 0) return { key: 'expired', label: 'Caducado' };
  if (days <= 30) return { key: 'soon', label: `${days}d` };
  return { key: 'ok', label: 'Em dia' };
}
export function selectOptions(
  items = [],
  value,
  labelFn = (x) => x.name || x.projectName || x.id,
  blank = 'Selecionar...',
) {
  return (
    `<option value="">${esc(blank)}</option>` +
    items
      .map(
        (x) =>
          `<option value="${esc(x.id)}" ${String(x.id) === String(value || '') ? 'selected' : ''}>${esc(labelFn(x))}</option>`,
      )
      .join('')
  );
}
