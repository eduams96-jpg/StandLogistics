import { uiPerfStats } from './ui-performance.js';
const DEFAULT_SIZE = 80;
const DEFAULT_STEP = 80;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export function createRenderWindow({
  size = DEFAULT_SIZE,
  step = DEFAULT_STEP,
  perfLabel = '',
  minSize = 40,
  maxSize = 160,
} = {}) {
  const configured = Math.max(20, Number(size) || DEFAULT_SIZE),
    increment = Math.max(20, Number(step) || DEFAULT_STEP),
    min = Math.min(configured, Math.max(20, Number(minSize) || 40)),
    max = Math.max(configured, Number(maxSize) || 160);
  let base = configured,
    limit = base,
    key = '';
  const adapt = () => {
    if (!perfLabel) return base;
    const s = uiPerfStats(perfLabel, { last: 4 });
    if (s.count < 2) return base;
    const next = s.avg > 28 ? Math.round(base * 0.72) : s.avg < 9 ? Math.round(base * 1.25) : base;
    base = clamp(next, min, max);
    return base;
  };
  const reset = (nextKey) => {
    const k = String(nextKey ?? '');
    if (k !== key) {
      key = k;
      adapt();
      limit = base;
    }
    return limit;
  };
  const slice = (items = [], nextKey = '') => {
    reset(nextKey);
    return items.slice(0, limit);
  };
  const controlsHtml = (total, { label = 'registos' } = {}) => {
    const n = Math.max(0, Number(total) || 0),
      shown = Math.min(limit, n);
    if (n <= base) return '';
    return `<div class="table-window-controls" data-table-window>
      <span><b>${shown}</b> de ${n} ${label}</span>${
        shown < n
          ? `<div class="actions"><button class="btn"
      data-window-more>+ ${Math.min(increment, n - shown)}</button><button class="btn"
      data-window-all>Mostrar tudo</button></div>`
          : '<span class="tag">Tudo visível</span>'
      }</div>`;
  };
  const bind = (root, total, onChange) => {
    if (!root) return;
    const n = Math.max(0, Number(total) || 0);
    root.onclick = (e) => {
      if (e.target.closest('[data-window-more]')) {
        limit = Math.min(n, limit + increment);
        onChange?.();
      } else if (e.target.closest('[data-window-all]')) {
        limit = n;
        onChange?.();
      }
    };
  };
  return {
    slice,
    reset,
    controlsHtml,
    bind,
    get limit() {
      return limit;
    },
    get size() {
      return base;
    },
    get configuredSize() {
      return configured;
    },
  };
}
