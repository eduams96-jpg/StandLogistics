import { downloadTableView } from './table-export.js';
const PREFS_KEY = 'slTablePrefsV1';
const VIEWS_KEY = 'slTableSavedViewsV1';
const storage = () => (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
const parse = (raw, fallback) => {
  try {
    return JSON.parse(raw) || fallback;
  } catch {
    return fallback;
  }
};
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const storeRead = (key, fallback = {}) => {
  const s = storage();
  return s ? parse(s.getItem(key), fallback) : fallback;
};
const storeWrite = (key, value) => {
  const s = storage();
  if (s) s.setItem(key, JSON.stringify(value));
};

export function normalizeTableState(columns, state = {}, defaults = {}) {
  const ids = columns.map((c) => c.id),
    configurable = columns.filter((c) => c.configurable !== false).map((c) => c.id),
    fixed = columns.filter((c) => c.configurable === false).map((c) => c.id);
  let visible = Array.isArray(state.visible)
    ? state.visible.filter((x) => ids.includes(x))
    : Array.isArray(defaults.visible)
      ? defaults.visible.filter((x) => ids.includes(x))
      : ids.slice();
  fixed.forEach((id) => {
    if (!visible.includes(id)) visible.push(id);
  });
  if (!visible.some((id) => configurable.includes(id)) && configurable[0]) visible.push(configurable[0]);
  const sortable = columns.filter((c) => c.sortable !== false).map((c) => c.id),
    fallbackSort =
      defaults.sortKey && sortable.includes(defaults.sortKey) ? defaults.sortKey : sortable[0] || '';
  const sortKey = sortable.includes(state.sortKey) ? state.sortKey : fallbackSort;
  const sortDir = state.sortDir === 'desc' ? 'desc' : 'asc';
  return { visible, sortKey, sortDir };
}

export function loadTableState(tableKey, columns, defaults = {}) {
  const all = storeRead(PREFS_KEY, {});
  return normalizeTableState(columns, all[tableKey] || {}, defaults);
}
export function saveTableState(tableKey, state) {
  const all = storeRead(PREFS_KEY, {});
  all[tableKey] = state;
  storeWrite(PREFS_KEY, all);
}
export function savedTableViews(tableKey) {
  return storeRead(VIEWS_KEY, {})[tableKey] || [];
}
export function saveNamedTableView(tableKey, name, state, filters = {}) {
  const all = storeRead(VIEWS_KEY, {}),
    list = all[tableKey] || [],
    entry = {
      name: String(name || 'Vista')
        .trim()
        .slice(0, 60),
      state: { ...state, visible: [...(state.visible || [])] },
      filters: { ...filters },
    };
  all[tableKey] = [entry, ...list.filter((x) => x.name.toLowerCase() !== entry.name.toLowerCase())].slice(
    0,
    12,
  );
  storeWrite(VIEWS_KEY, all);
  return all[tableKey];
}
export function deleteNamedTableView(tableKey, name) {
  const all = storeRead(VIEWS_KEY, {});
  all[tableKey] = (all[tableKey] || []).filter((x) => x.name !== name);
  storeWrite(VIEWS_KEY, all);
  return all[tableKey];
}

export function visibleColumns(columns, state) {
  const visible = new Set(state.visible || []);
  return columns.filter((c) => c.configurable === false || visible.has(c.id));
}
export function tableGrid(columns, state, { select = false } = {}) {
  return `${select ? '34px ' : ''}${visibleColumns(columns, state)
    .map((c) => c.width || '1fr')
    .join(' ')}`.trim();
}

function sortableValue(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return v;
  const s = String(v).trim();
  if (s !== '' && Number.isFinite(Number(s))) return Number(s);
  return s.toLocaleLowerCase('pt-PT');
}
export function sortRows(items, state, getters = {}) {
  const key = state?.sortKey,
    dir = state?.sortDir === 'desc' ? -1 : 1,
    get = getters[key] || ((x) => x?.[key]);
  if (!key || typeof get !== 'function') return [...items];
  return [...items].sort((a, b) => {
    const av = sortableValue(get(a)),
      bv = sortableValue(get(b));
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
    return String(av).localeCompare(String(bv), 'pt-PT', { numeric: true, sensitivity: 'base' }) * dir;
  });
}

export function tableToolsHtml({ tableKey, columns, state, views = savedTableViews(tableKey) } = {}) {
  const configurable = columns.filter((c) => c.configurable !== false),
    sortable = columns.filter((c) => c.sortable !== false);
  return `<div class="table-tools" data-table-tools="${esc(tableKey)}">
    <div class="table-tool-group"><span>Ordenar</span><select data-table-sort>${sortable
      .map(
        (c) => `<option
      value="${esc(c.id)}"
      ${state.sortKey === c.id ? 'selected' : ''}>${esc(c.label)}</option>`,
      )
      .join('')}</select><button
      class="btn icon-btn" data-table-dir
      title="Inverter ordenação">${state.sortDir === 'desc' ? '↓' : '↑'}</button></div>
    <details class="table-columns"><summary>Colunas</summary><div>${configurable
      .map(
        (c) => `<label><input
      type="checkbox" data-table-column="${esc(c.id)}"
      ${(state.visible || []).includes(c.id) ? 'checked' : ''}> ${esc(c.label)}</label>`,
      )
      .join('')}</div>
      </details>
    <div class="table-tool-group table-export-tools"><span>Exportar vista</span><button class="btn" data-table-export="csv">CSV</button><button class="btn" data-table-export="xls">Excel</button></div>
    <div class="table-tool-group saved-views"><span>Vista</span><select data-table-view><option
      value="">Atual</option>${views
        .map(
          (v) => `<option
      value="${esc(v.name)}">${esc(v.name)}</option>`,
        )
        .join('')}</select><button class="btn"
      data-view-save>Guardar</button><button class="btn" data-view-delete title="Apagar vista guardada"
      disabled>Apagar</button></div>
  </div>`;
}

export function bindTableTools(
  root,
  {
    tableKey,
    columns,
    state,
    getFilters = () => ({}),
    setFilters = () => {},
    onChange = () => {},
    askName,
    exportRoot = null,
    exportHtml = null,
    exportName = '',
    onExport = () => {},
  } = {},
) {
  if (!root) return;
  const sort = root.querySelector('[data-table-sort]'),
    dir = root.querySelector('[data-table-dir]'),
    view = root.querySelector('[data-table-view]'),
    del = root.querySelector('[data-view-delete]');
  const persist = () => saveTableState(tableKey, state),
    refresh = () => {
      persist();
      onChange(state);
    };
  if (sort)
    sort.onchange = () => {
      state.sortKey = sort.value;
      refresh();
    };
  if (dir)
    dir.onclick = () => {
      state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
      refresh();
    };
  root.querySelectorAll('[data-table-column]').forEach(
    (box) =>
      (box.onchange = () => {
        const id = box.dataset.tableColumn,
          vis = new Set(state.visible || []);
        if (box.checked) vis.add(id);
        else vis.delete(id);
        const configurable = columns.filter((c) => c.configurable !== false).map((c) => c.id);
        if (![...vis].some((x) => configurable.includes(x))) {
          box.checked = true;
          vis.add(id);
          return;
        }
        state.visible = [...vis];
        refresh();
      }),
  );
  const reloadViews = () => {
    const views = savedTableViews(tableKey);
    if (!view) return;
    const selected = view.value;
    view.innerHTML =
      '<option value="">Atual</option>' +
      views.map((v) => `<option value="${esc(v.name)}">${esc(v.name)}</option>`).join('');
    view.value = views.some((v) => v.name === selected) ? selected : '';
    if (del) del.disabled = !view.value;
  };
  if (view)
    view.onchange = () => {
      if (del) del.disabled = !view.value;
      if (!view.value) return;
      const v = savedTableViews(tableKey).find((x) => x.name === view.value);
      if (!v) return;
      const next = normalizeTableState(columns, v.state || {}, state);
      state.visible = next.visible;
      state.sortKey = next.sortKey;
      state.sortDir = next.sortDir;
      setFilters(v.filters || {});
      refresh();
    };
  const save = root.querySelector('[data-view-save]');
  if (save)
    save.onclick = () => {
      const proposed = askName ? askName() : globalThis.prompt?.('Nome desta vista:', 'A minha vista');
      if (!proposed) return;
      saveNamedTableView(tableKey, proposed, state, getFilters());
      reloadViews();
      if (view) {
        view.value = String(proposed).trim().slice(0, 60);
        if (del) del.disabled = false;
      }
    };
  const resolveExportRoot = () =>
    typeof exportRoot === 'function'
      ? exportRoot()
      : typeof exportRoot === 'string'
        ? globalThis.document?.querySelector(exportRoot)
        : exportRoot;
  root.querySelectorAll('[data-table-export]').forEach(
    (btn) =>
      (btn.onclick = () => {
        let target = resolveExportRoot(),
          temp = null;
        if (typeof exportHtml === 'function' && typeof document !== 'undefined') {
          temp = document.createElement('div');
          temp.innerHTML = exportHtml();
          target = temp;
        }
        if (!target) return;
        const format = btn.dataset.tableExport === 'xls' ? 'xls' : 'csv',
          name =
            typeof exportName === 'function' ? exportName() : exportName || `stand-logistics-${tableKey}`;
        const result = downloadTableView({ root: target, columns, state, name, format });
        temp?.replaceChildren();
        onExport(result);
      }),
  );
  if (del)
    del.onclick = () => {
      if (!view?.value) return;
      const name = view.value;
      if (globalThis.confirm && !globalThis.confirm(`Apagar a vista “${name}”?`)) return;
      deleteNamedTableView(tableKey, name);
      reloadViews();
    };
}
