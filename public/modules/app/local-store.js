// Preferências locais (localStorage com cache): filtros, páginas recentes e favoritas, entidades recentes, separador de Dados.
import { normalizePage } from '../lazy-ui.js';

export const jsonLocalCache = new Map();
export function readJsonLocal(key, fallback) {
  if (jsonLocalCache.has(key)) return jsonLocalCache.get(key);
  let value = fallback;
  try {
    value = JSON.parse(localStorage.getItem(key) || '') ?? fallback;
  } catch {}
  jsonLocalCache.set(key, value);
  return value;
}
export function writeJsonLocal(key, value) {
  jsonLocalCache.set(key, value);
  localStorage.setItem(key, JSON.stringify(value));
}
export function uiFilter(key, fallback = '') {
  return readJsonLocal('slLiteFilters', {})[key] ?? fallback;
}
export function setUiFilter(key, value) {
  const all = readJsonLocal('slLiteFilters', {});
  all[key] = value;
  writeJsonLocal('slLiteFilters', all);
}
const pageList = (k) => [...new Set(readJsonLocal(k, []).map(normalizePage))];
export function recentPages() {
  return pageList('slLiteRecentPages');
}
export function favoritePages() {
  return pageList('slLiteFavoritePages');
}
export function recentEntities() {
  return readJsonLocal('slLiteRecentEntities', []);
}
export function rememberEntity(type, id, label = '', meta = '') {
  if (!type || !id) return;
  const next = [
    { type, id: String(id), label: label || String(id), meta, at: new Date().toISOString() },
    ...recentEntities().filter((x) => !(x.type === type && String(x.id) === String(id))),
  ].slice(0, 10);
  writeJsonLocal('slLiteRecentEntities', next);
}
const DATA_ROUTE_TO_TAB = {
  datahealth: 'quality',
  imports: 'import',
  files: 'files',
  migration: 'migration',
};
export const dataTabFromRoute = (page) => DATA_ROUTE_TO_TAB[page] || null;
export let pendingDataTab = uiFilter('dataTab', 'inbox');
export function setPendingDataTab(v) {
  pendingDataTab = v;
}
