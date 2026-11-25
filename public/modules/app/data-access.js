// Acesso à API e aos registos, sessão (login/logout/ecrãs), contador de automações, configuração da app e upload de anexos.
import {
  RECORD_CACHE_MAX,
  RECORD_CACHE_TTL,
  appConfigCache,
  automationBadgeCache,
  entityCacheKey,
  invalidateAppConfigCache,
  invalidateRecordCache,
  paintAutomationBadge,
  recordCache,
  setAutomationBadgeData,
} from './caches.js';
import { closeModal } from './modal.js';
import { setCurrency } from '../money/currency.js';
import {
  $,
  desktopLocalMode,
  inflightReads,
  pageLifecycle,
  setActivePageScope,
  setToken,
  setUser,
  token,
  user,
} from './state.js';
import { callLoadedUiPage, disposeUiPages, getUiPage } from './ui-pages.js';

export async function api(path, opt = {}) {
  const method = String(opt.method || 'GET').toUpperCase(),
    eKey = method === 'GET' && !opt.json && !opt.body && !opt.signal ? entityCacheKey(path) : '',
    eHit = eKey ? recordCache.get(eKey) : null;
  if (eHit && Date.now() - eHit.at < RECORD_CACHE_TTL) return eHit.value;
  const execute = async () => {
    const h = { ...(opt.headers || {}) };
    if (token) h.Authorization = `Bearer ${token}`;
    const request = { ...opt, headers: h };
    if (opt.json !== undefined) {
      h['Content-Type'] = 'application/json';
      request.body = JSON.stringify(opt.json);
    }
    delete request.json;
    const r = await fetch('/api' + path, request);
    let b;
    try {
      b = await r.json();
    } catch {
      b = await r.text();
    }
    if (!r.ok) {
      if (r.status === 401) {
        logout(false);
      }
      // Conflito de edição (record-merge.mjs): o servidor manda a mensagem já escrita.
      if (r.status === 409) invalidateRecordCache();
      throw new Error((r.status === 409 && b?.message) || b?.error || b?.message || `HTTP ${r.status}`);
    }
    return b;
  };
  if (method === 'GET' && opt.json === undefined && !opt.body && !opt.signal) {
    const result = await inflightReads.run(`${token}|${path}`, execute);
    if (eKey) {
      recordCache.set(eKey, { at: Date.now(), value: result });
      while (recordCache.size > RECORD_CACHE_MAX) recordCache.delete(recordCache.keys().next().value);
    }
    return result;
  }
  const result = await execute();
  inflightReads.clear();
  if (method !== 'GET') {
    invalidateRecordCache();
    callLoadedUiPage('operationalRuntime', 'invalidate');
  }
  if (path.startsWith('/records/app_config')) invalidateAppConfigCache();
  if (path.startsWith('/automations/') || path.startsWith('/records/alert_state'))
    automationBadgeCache.at = 0;
  return result;
}
export async function records(type, filters = {}, opt = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v !== '' && v != null) q.set(k, v);
  const path = `/records/${encodeURIComponent(type)}${q.toString() ? `?${q}` : ''}`,
    key = `${token}|${path}`,
    now = Date.now(),
    cacheable = !opt.signal,
    hit = cacheable ? recordCache.get(key) : null;
  if (hit && now - hit.at < RECORD_CACHE_TTL) {
    recordCache.delete(key);
    recordCache.set(key, hit);
    return [...hit.items];
  }
  if (hit) recordCache.delete(key);
  const items = (await api(path, opt)).items || [];
  if (cacheable) {
    recordCache.set(key, { at: Date.now(), items });
    while (recordCache.size > RECORD_CACHE_MAX) recordCache.delete(recordCache.keys().next().value);
  }
  return [...items];
}
export function showLogin() {
  $('#firstRun')?.classList.add('hidden');
  $('#login').classList.remove('hidden');
  $('#app').classList.add('hidden');
  setTimeout(() => $('#loginEmail')?.focus(), 40);
}
export function showFirstRun() {
  $('#login').classList.add('hidden');
  $('#app').classList.add('hidden');
  $('#firstRun').classList.remove('hidden');
  setTimeout(() => $('#frCompany')?.focus(), 40);
}
export function showApp() {
  $('#firstRun')?.classList.add('hidden');
  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#userName').textContent = desktopLocalMode
    ? ''
    : `${user?.displayName || user?.email || ''}${user?.role === 'viewer' ? ' · consulta' : ''}`;
  document.body.classList.toggle('role-viewer', user?.role === 'viewer');
  document.body.classList.toggle('desktop-local-mode', desktopLocalMode);
  if ($('#logoutBtn')) $('#logoutBtn').classList.toggle('hidden', desktopLocalMode);
  if ($('#updateAppBtn')) $('#updateAppBtn').classList.toggle('hidden', user?.role !== 'admin');
}
export function logout(call = true) {
  pageLifecycle.dispose();
  setActivePageScope(null);
  invalidateRecordCache();
  disposeUiPages();
  closeModal(false);
  if (desktopLocalMode) {
    location.reload();
    return;
  }
  if (call && token) api('/auth/logout', { method: 'POST' }).catch(() => {});
  setToken('');
  setUser(null);
  localStorage.removeItem('slLiteToken');
  showLogin();
}
export async function refreshAutomationBadge(force = false) {
  if (!token) return;
  if (!force && automationBadgeCache.data && Date.now() - automationBadgeCache.at < 15000) {
    paintAutomationBadge(automationBadgeCache.data);
    return;
  }
  if (automationBadgeCache.promise) return automationBadgeCache.promise;
  automationBadgeCache.promise = api('/automations/status')
    .then(setAutomationBadgeData)
    .catch(() => {})
    .finally(() => {
      automationBadgeCache.promise = null;
    });
  return automationBadgeCache.promise;
}
export async function getAppConfig({ force = false } = {}) {
  if (!force && appConfigCache.loaded && Date.now() - appConfigCache.at < 30000) return appConfigCache.value;
  if (appConfigCache.promise) return appConfigCache.promise;
  appConfigCache.promise = records('app_config', { archived: 'all' })
    .then((all) => {
      appConfigCache.value = all.find((x) => String(x.id) === 'main') || null;
      setCurrency(appConfigCache.value?.currency);
      appConfigCache.loaded = true;
      appConfigCache.at = Date.now();
      return appConfigCache.value;
    })
    .finally(() => {
      appConfigCache.promise = null;
    });
  return appConfigCache.promise;
}
function operationalRuntime() {
  return getUiPage('operationalRuntime', 'createOperationalRuntime', () => ({ records, api }));
}
export async function withOps(ctx) {
  return { ...ctx, ...(await operationalRuntime()) };
}
export async function uploadAttachment(file, meta = {}, opt = {}) {
  const { uploadBinaryAttachment } = await import('../attachment-upload.js');
  try {
    const b = await uploadBinaryAttachment(file, meta, { ...opt, token });
    inflightReads.clear();
    invalidateRecordCache();
    callLoadedUiPage('operationalRuntime', 'invalidate');
    return b;
  } catch (e) {
    if (e?.status === 401) logout(false);
    throw e;
  }
}
