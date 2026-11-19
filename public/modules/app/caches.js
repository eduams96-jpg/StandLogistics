// Caches em memória: registos (TTL), configuração da app e contador de automações do cabeçalho.
import { $, token } from './state.js';

export const recordCache = new Map(),
  RECORD_CACHE_TTL = 10000,
  RECORD_CACHE_MAX = 24;
export function entityCacheKey(path) {
  return /^\/records\/[^/?]+\/[^/?]+$/.test(String(path || '')) ? `entity|${token}|${path}` : '';
}
export function invalidateRecordCache() {
  recordCache.clear();
}
export const automationBadgeCache = { at: 0, data: null, promise: null };
export function paintAutomationBadge(r) {
  const n = Number(r?.summary?.open || 0),
    critical = Number(r?.summary?.critical || 0),
    bell = $('#automationBellCount'),
    nav = $('#automationNavBadge');
  if (bell) {
    bell.textContent = n;
    bell.classList.toggle('hidden', !n);
    bell.classList.toggle('critical', !!critical);
  }
  if (nav) {
    nav.textContent = n;
    nav.classList.toggle('hidden', !n);
  }
}
export function setAutomationBadgeData(r) {
  automationBadgeCache.data = r;
  automationBadgeCache.at = Date.now();
  paintAutomationBadge(r);
}
export const appConfigCache = { loaded: false, at: 0, value: null, promise: null };
export function invalidateAppConfigCache() {
  appConfigCache.loaded = false;
  appConfigCache.at = 0;
  appConfigCache.value = null;
  appConfigCache.promise = null;
}
