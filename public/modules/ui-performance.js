const STORE_LIMIT = 80;
const store = globalThis.__STAND_UI_PERF__ || (globalThis.__STAND_UI_PERF__ = []);
const now = () => globalThis.performance?.now?.() ?? Date.now();
export function recordUi(label, ms, meta = {}) {
  store.push({
    label: String(label || 'ui'),
    ms: Math.round(Number(ms || 0) * 10) / 10,
    at: Date.now(),
    ...meta,
  });
  if (store.length > STORE_LIMIT) store.splice(0, store.length - STORE_LIMIT);
}
export function measureUi(label, fn, meta = {}) {
  const start = now();
  let value;
  try {
    value = fn();
  } finally {
    recordUi(label, now() - start, meta);
  }
  return value;
}
export function uiPerfSnapshot() {
  return store.slice();
}
export function uiPerfStats(label, { last = 8 } = {}) {
  const xs = store.filter((x) => x.label === label).slice(-Math.max(1, last));
  if (!xs.length) return { count: 0, avg: 0, max: 0, last: 0 };
  const total = xs.reduce((n, x) => n + Number(x.ms || 0), 0);
  return {
    count: xs.length,
    avg: Math.round((total / xs.length) * 10) / 10,
    max: Math.max(...xs.map((x) => Number(x.ms || 0))),
    last: Number(xs.at(-1)?.ms || 0),
  };
}
export function uiPerfBudget(label, { warn = 24, critical = 50 } = {}) {
  const s = uiPerfStats(label);
  return {
    ...s,
    state: !s.count ? 'unknown' : s.avg >= critical ? 'critical' : s.avg >= warn ? 'warn' : 'ok',
    warn,
    critical,
  };
}
export function resetUiPerf() {
  store.splice(0);
}
