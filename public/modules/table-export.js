const safeFileName = (value) =>
  String(value || 'stand-logistics')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90) || 'stand-logistics';
const csvCell = (value) => {
  const s = String(value ?? '');
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const excelCell = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const text = (value) =>
  String(value?.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim();

export function exportableColumns(columns = [], state = {}) {
  const visible = new Set(state.visible || columns.map((c) => c.id));
  return columns.filter(
    (c) => c.exportable !== false && c.id !== 'actions' && (c.configurable === false || visible.has(c.id)),
  );
}

export function tableExportSnapshot(root, columns = [], state = {}) {
  const cols = exportableColumns(columns, state),
    headers = cols.map((c) => c.label || c.id),
    rows = [];
  if (!root) return { headers, rows };
  for (const row of root.querySelectorAll('.row:not(.head)')) {
    const values = cols.map((c) => text(row.querySelector(`[data-col="${c.id}"]`)));
    if (values.some(Boolean)) rows.push(values);
  }
  return { headers, rows };
}

export function csvFromRows(headers = [], rows = []) {
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n');
}
export function xlsFromRows(headers = [], rows = []) {
  return `<html><head><meta charset="utf-8"></head><body><table border="1"><thead>
    <tr>${headers.map((h) => `<th>${excelCell(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((v) => `<td>${excelCell(v)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></body></html>`;
}

function download(name, body, type) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined')
    return false;
  const blob = new Blob([body], { type }),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
  return true;
}

export function downloadTableView({
  root,
  columns,
  state,
  name = 'stand-logistics-vista',
  format = 'csv',
} = {}) {
  const { headers, rows } = tableExportSnapshot(root, columns, state),
    stamp = new Date().toISOString().slice(0, 10),
    base = safeFileName(`${name}-${stamp}`);
  if (format === 'xls')
    download(`${base}.xls`, xlsFromRows(headers, rows), 'application/vnd.ms-excel;charset=utf-8');
  else download(`${base}.csv`, csvFromRows(headers, rows), 'text/csv;charset=utf-8');
  return { headers, rows, count: rows.length, format };
}
