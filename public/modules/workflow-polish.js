const safe = (s) =>
  String(s ?? '').replace(
    /[&<>'"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c],
  );

export function quickStatusSelectHtml({
  scope,
  id,
  value = '',
  options = [],
  esc = safe,
  locked = false,
  label = 'Alterar estado',
} = {}) {
  const current = String(value || '');
  if (locked) return `<span class="tag quick-status-locked">${esc(current || '—')}</span>`;
  const xs = [...new Set(options.map(String).filter(Boolean))];
  if (current && !xs.includes(current)) xs.unshift(current);
  return `<select class="quick-status" data-quick-${esc(scope)}-status="${esc(id)}"
    aria-label="${esc(label)}">${xs
      .map(
        (x) => `<option value="${esc(x)}"
    ${x === current ? 'selected' : ''}>${esc(x)}</option>`,
      )
      .join('')}</select>`;
}

export function nextIsoDay(value, days = 1) {
  if (!value) return '';
  const d = new Date(String(value).slice(0, 10) + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + Number(days || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fairContextMetrics({
  projects = 0,
  files = 0,
  budget = 0,
  committed = 0,
  start = '',
  today = new Date(),
} = {}) {
  const startDate = start ? new Date(String(start).slice(0, 10) + 'T12:00:00') : null,
    now = today instanceof Date ? new Date(today) : new Date(today);
  if (now && !Number.isNaN(now.getTime())) now.setHours(12, 0, 0, 0);
  const days =
    startDate && !Number.isNaN(startDate.getTime()) && !Number.isNaN(now?.getTime())
      ? Math.round((startDate - now) / 86400000)
      : null;
  return {
    projects: Number(projects || 0),
    files: Number(files || 0),
    budget: Number(budget || 0),
    committed: Number(committed || 0),
    daysToStart: days,
  };
}

export function filterCountText(visible, total, noun = 'registos') {
  const v = Number(visible || 0),
    t = Number(total || 0);
  return v === t ? `${t} ${noun}` : `${v} de ${t} ${noun}`;
}
