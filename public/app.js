import {
  createInflightPool,
  frameCoalesce,
  pageErrorHtml,
  enhanceView,
  createPageLifecycle,
} from './modules/runtime-polish.js';
import {
  euro,
  bytes,
  esc,
  unique,
  d0,
  fmtDate,
  isoDay,
  addDays,
  daysBetween,
  overlaps,
  statusExpiry,
  selectOptions,
} from './modules/core-ui.js';
import { loadUiModule, clearUiModuleCache, moneyRoute, normalizePage } from './modules/lazy-ui.js';
import { createModalHost } from './modules/modal-host.js';
const __pl = (n, s, p) => `${n} ${Number(n) === 1 ? s : p}`;
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
let token = localStorage.getItem('slLiteToken') || '',
  user = null,
  current = 'today',
  desktopLocalMode = false,
  toastTimer = null,
  activePageScope = null;
const jsonLocalCache = new Map();
function readJsonLocal(key, fallback) {
  if (jsonLocalCache.has(key)) return jsonLocalCache.get(key);
  let value = fallback;
  try {
    value = JSON.parse(localStorage.getItem(key) || '') ?? fallback;
  } catch {}
  jsonLocalCache.set(key, value);
  return value;
}
function writeJsonLocal(key, value) {
  jsonLocalCache.set(key, value);
  localStorage.setItem(key, JSON.stringify(value));
}
window.addEventListener?.('storage', (e) => (e?.key ? jsonLocalCache.delete(e.key) : jsonLocalCache.clear()));
let pendingDataTab = uiFilter('dataTab', 'inbox');
const DATA_ROUTE_TO_TAB = {
  datahealth: 'quality',
  imports: 'import',
  files: 'files',
  migration: 'migration',
};
const dataTabFromRoute = (page) => DATA_ROUTE_TO_TAB[page] || null;
const inflightReads = createInflightPool(),
  pageLifecycle = createPageLifecycle();
const recordCache = new Map(),
  RECORD_CACHE_TTL = 10000,
  RECORD_CACHE_MAX = 24;
function entityCacheKey(path) {
  return /^\/records\/[^/?]+\/[^/?]+$/.test(String(path || '')) ? `entity|${token}|${path}` : '';
}
const uiPageInstances = new Map();
function trimUiPages() {
  while (uiPageInstances.size > 6) {
    const e = [...uiPageInstances].find((x) => x[0] !== 'operationalRuntime');
    if (!e) break;
    uiPageInstances.delete(e[0]);
    clearUiModuleCache(e[0]);
    Promise.resolve(e[1])
      .then((x) => x?.dispose?.())
      .catch(() => {});
  }
}
async function getUiPage(moduleName, factoryName, makeCtx) {
  let pending = uiPageInstances.get(moduleName);
  if (pending) {
    uiPageInstances.delete(moduleName);
    uiPageInstances.set(moduleName, pending);
  } else {
    pending = loadUiModule(moduleName)
      .then(async (mod) => {
        const factory = mod[factoryName];
        if (typeof factory !== 'function') throw new Error(`missing_ui_factory:${factoryName}`);
        return factory(await makeCtx());
      })
      .catch((error) => {
        uiPageInstances.delete(moduleName);
        throw error;
      });
    uiPageInstances.set(moduleName, pending);
    trimUiPages();
  }
  return pending;
}
function callLoadedUiPage(moduleName, method, ...args) {
  const pending = uiPageInstances.get(moduleName);
  if (pending)
    Promise.resolve(pending)
      .then((page) => page?.[method]?.(...args))
      .catch(() => {});
}
function disposeUiPages() {
  const pending = [...uiPageInstances.values()];
  uiPageInstances.clear();
  clearUiModuleCache();
  for (const p of pending)
    Promise.resolve(p)
      .then((page) => page?.dispose?.())
      .catch(() => {});
}
function paintOnInput(el, fn) {
  if (!el) return null;
  const wrapped = frameCoalesce(fn);
  el.oninput = wrapped;
  return wrapped;
}
const titles = {
  today: 'Hoje',
  fairs: 'Feiras',
  fleet: 'Transportes',
  'cargo-claims': 'Danos de Carga',
  field: 'Painel de Terreno',
  subcontractors: 'Subcontratados',
  projects: 'Projetos',
  planning: 'Planeamento',
  team: 'Equipa & Disponibilidade',
  capacity: 'Capacidade Anual',
  templates: 'Modelos',
  workers: 'Trabalhadores',
  documents: 'Documentação',
  travel: 'Viagens',
  suppliers: 'Fornecedores',
  money: 'Dinheiro',
  alerts: 'Automações & Alertas',
  communications: 'Comunicação',
  activity: 'Atividade',
  data: 'Dados',
  datahealth: 'Dados',
  reports: 'Análises',
  archive: 'Arquivo',
  imports: 'Dados',
  migration: 'Dados',
  files: 'Dados',
  setup: 'Configuração inicial',
  settings: 'Definições',
};
const fairActive = (f) => Boolean(f && !f.archived && !f.isClosed);
function toast(s) {
  const e = $('#toast');
  if (!e) return;
  clearTimeout(toastTimer);
  e.textContent = s;
  e.classList.add('show');
  toastTimer = setTimeout(() => e.classList.remove('show'), 2600);
}

function uiFilter(key, fallback = '') {
  return readJsonLocal('slLiteFilters', {})[key] ?? fallback;
}
function setUiFilter(key, value) {
  const all = readJsonLocal('slLiteFilters', {});
  all[key] = value;
  writeJsonLocal('slLiteFilters', all);
}
async function goScoped(page, fairId) {
  const id = String(fairId || ''),
    filters =
      page === 'finance'
        ? { finFair: id, moneyTab: 'cost' }
        : page === 'planning'
          ? { planFair: id }
          : page === 'procurement'
            ? { procTab: 'rfq', rfqFair: id, invoiceFair: id, moneyTab: 'rfq' }
            : {};
  for (const [key, value] of Object.entries(filters)) setUiFilter(key, value);
  return go(normalizePage(page));
}
const pageList = (k) => [...new Set(readJsonLocal(k, []).map(normalizePage))];
function recentPages() {
  return pageList('slLiteRecentPages');
}
function favoritePages() {
  return pageList('slLiteFavoritePages');
}
function recentEntities() {
  return readJsonLocal('slLiteRecentEntities', []);
}
function rememberEntity(type, id, label = '', meta = '') {
  if (!type || !id) return;
  const next = [
    { type, id: String(id), label: label || String(id), meta, at: new Date().toISOString() },
    ...recentEntities().filter((x) => !(x.type === type && String(x.id) === String(id))),
  ].slice(0, 10);
  writeJsonLocal('slLiteRecentEntities', next);
}
function applyNavState() {
  const collapsed = localStorage.getItem('slLiteNavCollapsed') === '1';
  document.body.classList.toggle('nav-collapsed', collapsed);
  const b = $('#navCollapse');
  if (b) {
    b.textContent = collapsed ? '›' : '‹';
    b.setAttribute('aria-expanded', String(!collapsed));
    b.title = collapsed ? 'Expandir menu' : 'Recolher menu';
  }
}
function toggleNav() {
  localStorage.setItem('slLiteNavCollapsed', localStorage.getItem('slLiteNavCollapsed') === '1' ? '0' : '1');
  applyNavState();
}
function typingTarget(e) {
  const t = e?.target;
  return !!(t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
}
function showShortcuts() {
  modal(
    `<div class="modal-head"><div><h3>Atalhos de teclado</h3><small>Os atalhos não são ativados enquanto estás a escrever num campo.</small></div><button class="btn" data-close>Fechar</button></div><div class="shortcut-grid">${[
      ['Ctrl K', 'Pesquisa global'],
      ['Alt N', 'Novo registo'],
      ['Alt H', 'Hoje'],
      ['Alt F', 'Feiras'],
      ['Alt P', 'Planeamento'],
      ['Alt W', 'Trabalhadores'],
      ['Alt A', 'Alertas'],
      ['Alt R', 'Análises'],
      ['Alt D', 'Dados'],
      ['?', 'Mostrar atalhos'],
      ['Esc', 'Fechar janela'],
    ]
      .map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`)
      .join('')}</div>`,
  );
}
function rememberPage(page) {
  if (!titles[page] || page === 'setup') return;
  const next = [page, ...recentPages().filter((x) => x !== page)].slice(0, 8);
  writeJsonLocal('slLiteRecentPages', next);
}
function applyDensity() {
  const d = localStorage.getItem('slLiteDensity') || 'normal';
  document.body.classList.toggle('density-compact', d === 'compact');
  if ($('#densityBtn')) $('#densityBtn').textContent = d === 'compact' ? '↔' : '↕';
}
function toggleDensity() {
  const d = (localStorage.getItem('slLiteDensity') || 'normal') === 'normal' ? 'compact' : 'normal';
  localStorage.setItem('slLiteDensity', d);
  applyDensity();
  toast(d === 'compact' ? 'Modo compacto' : 'Modo confortável');
}
function toggleFavoritePage() {
  if (!titles[current] || current === 'setup') return;
  const f = favoritePages(),
    next = f.includes(current) ? f.filter((x) => x !== current) : [...f, current];
  writeJsonLocal('slLiteFavoritePages', next);
  refreshHeaderPrefs();
}
function refreshHeaderPrefs() {
  if ($('#favoritePage')) {
    const active = favoritePages().includes(current);
    $('#favoritePage').textContent = active ? '★' : '☆';
    $('#favoritePage').setAttribute('aria-pressed', String(active));
    $('#favoritePage').title = active ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
  }
}

const automationBadgeCache = { at: 0, data: null, promise: null };
function paintAutomationBadge(r) {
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
function setAutomationBadgeData(r) {
  automationBadgeCache.data = r;
  automationBadgeCache.at = Date.now();
  paintAutomationBadge(r);
}
async function refreshAutomationBadge(force = false) {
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
const appConfigCache = { loaded: false, at: 0, value: null, promise: null };
function invalidateAppConfigCache() {
  appConfigCache.loaded = false;
  appConfigCache.at = 0;
  appConfigCache.value = null;
  appConfigCache.promise = null;
}
async function getAppConfig({ force = false } = {}) {
  if (!force && appConfigCache.loaded && Date.now() - appConfigCache.at < 30000) return appConfigCache.value;
  if (appConfigCache.promise) return appConfigCache.promise;
  appConfigCache.promise = records('app_config', { archived: 'all' })
    .then((all) => {
      appConfigCache.value = all.find((x) => String(x.id) === 'main') || null;
      appConfigCache.loaded = true;
      appConfigCache.at = Date.now();
      return appConfigCache.value;
    })
    .finally(() => {
      appConfigCache.promise = null;
    });
  return appConfigCache.promise;
}
async function ensureOnboarding() {
  const cfg = await getAppConfig().catch(() => null);
  if (cfg?.onboardingCompleted) return go('today');
  return go('setup');
}

async function api(path, opt = {}) {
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
      throw new Error(b?.error || b?.message || `HTTP ${r.status}`);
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
function showLogin() {
  $('#firstRun')?.classList.add('hidden');
  $('#login').classList.remove('hidden');
  $('#app').classList.add('hidden');
  setTimeout(() => $('#loginEmail')?.focus(), 40);
}
function showFirstRun() {
  $('#login').classList.add('hidden');
  $('#app').classList.add('hidden');
  $('#firstRun').classList.remove('hidden');
  setTimeout(() => $('#frCompany')?.focus(), 40);
}
function showApp() {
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
function logout(call = true) {
  pageLifecycle.dispose();
  activePageScope = null;
  invalidateRecordCache();
  disposeUiPages();
  closeModal(false);
  if (desktopLocalMode) {
    location.reload();
    return;
  }
  if (call && token) api('/auth/logout', { method: 'POST' }).catch(() => {});
  token = '';
  user = null;
  localStorage.removeItem('slLiteToken');
  showLogin();
}
async function chooseUpdatePackage() {
  return (await settingsPage()).chooseUpdatePackage();
}
async function stageSelectedUpdate(file) {
  return (await settingsPage()).stageSelectedUpdate(file);
}
$('#logoutBtn').onclick = () => logout();
$('#loginForm').onsubmit = async (e) => {
  e.preventDefault();
  $('#loginError').textContent = '';
  try {
    const b = await api('/auth/login', {
      method: 'POST',
      json: { email: $('#loginEmail').value, password: $('#loginPassword').value },
    });
    token = b.token;
    user = b.user;
    localStorage.setItem('slLiteToken', token);
    showApp();
    applyDensity();
    applyNavState();
    await ensureOnboarding();
  } catch (err) {
    $('#loginError').textContent = 'Email ou password incorretos.';
  }
};
$('#frPassword')?.addEventListener('input', () => {
  const p = $('#frPassword').value,
    h = $('#frPasswordHint');
  if (!h) return;
  const score = [
    p.length >= 10,
    /[A-Z]/.test(p),
    /[a-z]/.test(p),
    /\d/.test(p),
    /[^A-Za-z0-9]/.test(p),
  ].filter(Boolean).length;
  h.dataset.strength = score >= 4 ? 'strong' : score >= 3 ? 'medium' : 'weak';
  h.textContent =
    p.length < 10
      ? 'Faltam ' + (10 - p.length) + ' caracter(es).'
      : score >= 4
        ? 'Password forte.'
        : score >= 3
          ? 'Password aceitável. Podes reforçá-la com maiúsculas, números e símbolos.'
          : 'Password válida, mas recomendamos misturar letras, números e símbolos.';
});
$('#firstRunForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#firstRunError');
  err.textContent = '';
  const password = $('#frPassword').value;
  if (password !== $('#frPassword2').value) {
    err.textContent = 'As passwords não coincidem.';
    return;
  }
  if (password.length < 10) {
    err.textContent = 'A password tem de ter pelo menos 10 caracteres.';
    return;
  }
  const btn = e.submitter;
  btn.disabled = true;
  btn.textContent = 'A preparar o Stand Logistics…';
  try {
    const b = await api('/bootstrap/complete', {
      method: 'POST',
      json: {
        companyName: $('#frCompany').value.trim(),
        defaultInternalCompany: $('#frCompany').value.trim(),
        country: $('#frCountry').value,
        currency: $('#frCurrency').value,
        startYear: new Date().getFullYear(),
        displayName: $('#frName').value.trim(),
        email: $('#frEmail').value.trim(),
        password,
      },
    });
    token = b.token;
    user = b.user;
    localStorage.setItem('slLiteToken', token);
    showApp();
    applyDensity();
    applyNavState();
    toast('Conta criada. Vamos preparar a operação.');
    await go('setup');
  } catch (ex) {
    err.textContent =
      ex.message === 'bootstrap_already_completed'
        ? 'A configuração inicial já foi concluída. Fecha e volta a abrir a aplicação.'
        : 'Não foi possível concluir a configuração: ' + ex.message;
    btn.disabled = false;
    btn.textContent = 'Criar conta e continuar';
  }
});
$('#nav').onclick = (e) => {
  const b = e.target.closest('button[data-page]');
  if (b) go(b.dataset.page);
};
if ($('#globalSearch')) $('#globalSearch').onclick = () => openGlobalSearch();
if ($('#favoritePage')) $('#favoritePage').onclick = () => toggleFavoritePage();
if ($('#headerFieldBtn'))
  $('#headerFieldBtn').onclick = async () => {
    try {
      const m = await import('./modules/field-lead-dashboard.js');
      await m.openFieldLeadFromHeader({
        $,
        $$,
        esc,
        fmtDate,
        api,
        records,
        recentEntities,
        getCurrent: () => current,
        current,
        fairData,
        modal,
        closeModal,
        toast,
        openFairDetail,
      });
    } catch (e) {
      toast('Erro ao abrir Terreno: ' + (e?.message || e));
    }
  };
if ($('#headerConflictsBtn'))
  $('#headerConflictsBtn').onclick = async () => {
    try {
      const m = await import('./modules/conflict-radar.js');
      await m.openConflictRadarModal({
        $,
        esc,
        modal,
        closeModal,
        records,
        fmtDate,
        openFairDetail: async (id) => {
          await go('fairs');
          openFairDetail(id);
        },
        workerProfile: async (id) => {
          await go('workers');
          workerProfile(id);
        },
      });
    } catch (e) {
      toast('Erro ao abrir Conflitos: ' + (e?.message || e));
    }
  };
if ($('#headerNotesBtn'))
  $('#headerNotesBtn').onclick = async () => {
    const m = await import('./modules/notes-pad.js');
    m.openNotesPadModal({ $, $$, esc, fmtDate, api, records, modal, closeModal, toast });
  };
if ($('#densityBtn')) $('#densityBtn').onclick = () => toggleDensity();
if ($('#navCollapse')) $('#navCollapse').onclick = () => toggleNav();
if ($('#shortcutsBtn')) $('#shortcutsBtn').onclick = () => showShortcuts();
$('#automationBell').onclick = () => go('alerts');
$('#quickCreate').onclick = () => openQuickCreate();
$('#updateAppBtn').onclick = () => chooseUpdatePackage();
$('#updatePackageFile').onchange = (e) => stageSelectedUpdate(e.target.files?.[0]);
document.addEventListener('keydown', (e) => {
  const activeModal = $('#modal');
  if (e.key === 'Escape' && activeModal) {
    e.preventDefault();
    modalHost.requestClose();
    return;
  }
  if (e.key === 'Tab' && activeModal && modalHost.mode() === 'janela') {
    const focusable = [
      ...activeModal.querySelectorAll(
        'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])',
      ),
    ].filter((x) => x.offsetParent !== null);
    if (focusable.length) {
      const first = focusable[0],
        last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }
  if (typingTarget(e)) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'k') {
    e.preventDefault();
    if (token) openGlobalSearch();
    return;
  }
  if (e.altKey && k === 'n') {
    e.preventDefault();
    if (token && user?.role !== 'viewer') openQuickCreate();
    return;
  }
  if (e.altKey) {
    const page = {
      h: 'today',
      f: 'fairs',
      p: 'planning',
      w: 'workers',
      a: 'alerts',
      r: 'reports',
      d: 'data',
    }[k];
    if (page && token) {
      e.preventDefault();
      go(page);
      return;
    }
  }
  if (e.key === '?' && token) {
    e.preventDefault();
    showShortcuts();
  }
});
function enhanceStaticUi() {
  $$('#nav button[data-page]').forEach((b) => {
    const label = titles[b.dataset.page] || b.textContent.replace(/\s+/g, ' ').trim();
    b.title = label;
    b.setAttribute('aria-label', label);
  });
  const labels = {
    quickCreate: 'Criar novo registo',
    globalSearch: 'Abrir pesquisa global',
    navCollapse: 'Recolher ou expandir menu',
    updateAppBtn: 'Atualizar aplicação',
  };
  $('#navCollapse')?.setAttribute('aria-controls', 'nav');
  for (const [id, label] of Object.entries(labels)) {
    const el = $('#' + id);
    if (el && !el.getAttribute('aria-label')) el.setAttribute('aria-label', label);
  }
}
enhanceStaticUi();

async function boot() {
  let health = null;
  try {
    const r = await fetch('/api/health?boot=' + Date.now(), { cache: 'no-store' });
    if (r.ok) health = await r.json();
  } catch {}
  if (health?.desktop && health?.authMode === 'desktop-local') {
    try {
      const r = await fetch('/api/auth/desktop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        cache: 'no-store',
      });
      const b = await r.json();
      if (!r.ok) throw new Error(b?.error || 'desktop_auth_failed');
      desktopLocalMode = true;
      token = b.token;
      user = b.user;
      localStorage.setItem('slLiteToken', token);
      showApp();
      applyDensity();
      applyNavState();
      return ensureOnboarding();
    } catch (e) {
      $('#loginError').textContent = 'Não foi possível iniciar o modo local: ' + e.message;
      return showLogin();
    }
  }
  desktopLocalMode = false;
  try {
    const b = await api('/bootstrap/status');
    if (b.requiresSetup) {
      token = '';
      user = null;
      localStorage.removeItem('slLiteToken');
      return showFirstRun();
    }
  } catch {}
  if (!token) return showLogin();
  try {
    const b = await api('/auth/me');
    user = b.user;
    showApp();
    applyDensity();
    applyNavState();
    await ensureOnboarding();
  } catch {
    showLogin();
  }
}
async function go(page) {
  if (!modalHost.leave()) return;
  if (page === 'dashboard') page = 'today';
  const r = moneyRoute(page, uiFilter);
  if (r) {
    setUiFilter('moneyTab', r.tab);
    page = 'money';
  }
  const dataTab = dataTabFromRoute(page);
  if (dataTab) {
    pendingDataTab = dataTab;
    setUiFilter('dataTab', dataTab);
    page = 'data';
  } else if (page === 'data') pendingDataTab = uiFilter('dataTab', pendingDataTab);
  const focusContent = !!document.activeElement?.closest?.('#nav'),
    scope = pageLifecycle.begin(page);
  activePageScope = scope;
  current = page;
  rememberPage(page);
  $$('#nav button').forEach((x) => {
    const active = x.dataset.page === page;
    x.classList.toggle('active', active);
    if (active) {
      x.setAttribute('aria-current', 'page');
      x.scrollIntoView?.({ block: 'nearest' });
    } else x.removeAttribute('aria-current');
  });
  const label = titles[page] || page;
  document.body.dataset.page = page;
  $('#pageTitle').textContent = label;
  $('#crumb').textContent = `Stand Logistics › ${label}`;
  document.title = `${label} · Stand Logistics`;
  refreshHeaderPrefs();
  const view = $('#view');
  view.classList.remove('data-area-view');
  view.setAttribute('aria-busy', 'true');
  document.body.classList.add('page-loading');
  const loadingTimer = setTimeout(() => {
    if (scope.active() && view.getAttribute('aria-busy') === 'true')
      view.innerHTML = '<div class="loading-state" aria-label="A carregar"></div>';
  }, 220);
  scope.onCleanup(() => clearTimeout(loadingTimer));
  window.scrollTo({ top: 0, behavior: 'auto' });
  const renderStarted = globalThis.performance?.now?.() ?? Date.now();
  try {
    const renderer =
      {
        today: renderToday,
        fairs: renderFairs,
        fleet: renderFleet,
        'cargo-claims': renderCargoClaims,
        field: renderFieldLeadPage,
        subcontractors: renderSubcontractorsPage,
        projects: renderProjects,
        planning: renderPlanning,
        team: renderTeam,
        capacity: renderCapacity,
        templates: renderTemplates,
        workers: renderWorkers,
        documents: renderDocuments,
        travel: renderTravel,
        suppliers: renderSuppliers,
        money: renderMoney,
        alerts: renderAlerts,
        communications: renderCommunications,
        activity: renderActivity,
        data: renderData,
        reports: renderReports,
        archive: renderArchive,
        setup: renderSetup,
        settings: renderSettings,
      }[page] || renderToday;
    await renderer(scope);
    if (!scope.active()) return;
    enhanceView(view, { page, label });
    if (focusContent) view.focus({ preventScroll: true });
    refreshAutomationBadge();
  } catch (e) {
    if (e?.name === 'AbortError' || !scope.active()) return;
    view.innerHTML = pageErrorHtml(label, e.message);
    view.querySelector('[data-view-retry]')?.addEventListener('click', () => go(page));
    view.querySelector('[data-view-home]')?.addEventListener('click', () => go('today'));
  } finally {
    clearTimeout(loadingTimer);
    if (scope.active()) {
      import('./modules/ui-performance.js')
        .then((m) =>
          m.recordUi(`page:${page}`, (globalThis.performance?.now?.() ?? Date.now()) - renderStarted, {
            page,
          }),
        )
        .catch(() => {});
      view.setAttribute('aria-busy', 'false');
      document.body.classList.remove('page-loading');
    }
  }
}

function invalidateRecordCache() {
  recordCache.clear();
}
async function records(type, filters = {}, opt = {}) {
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
function operationalRuntime() {
  return getUiPage('operationalRuntime', 'createOperationalRuntime', () => ({ records, api }));
}
async function withOps(ctx) {
  return { ...ctx, ...(await operationalRuntime()) };
}
async function uploadAttachment(file, meta = {}, opt = {}) {
  const { uploadBinaryAttachment } = await import('./modules/attachment-upload.js');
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
async function uploadEntityFile(entityType, entityId, extra = {}) {
  modal(
    `<div class="modal-head"><div><h3>Adicionar ficheiro</h3><small>Guardado localmente.</small></div><button class="btn" data-close>Fechar</button></div><form id="entityUpload" class="form"><label class="full">Ficheiro<input id="efFile" type="file" required><small>Máximo 25 MB · upload por streaming, sem Base64.</small></label><label class="full">Categoria<select id="efCat"><option value="Documento">Documento</option><option value="Planta">Planta</option><option value="Proposta / Orçamento">Proposta / Orçamento</option><option value="Credencial / Acesso">Credencial / Acesso</option><option value="Reserva / Viagem">Reserva / Viagem</option><option value="Alojamento">Alojamento</option><option value="Contrato">Contrato</option><option value="Fatura / Comprovativo">Fatura / Comprovativo</option><option value="Outro">Outro</option></select></label><div class="entity-upload-note full"><b>Como funciona</b><span>Seleciona o ficheiro e categoria.</span></div><div class="modal-actions full"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar ficheiro</button></div></form>`,
  );
  $('#entityUpload').onsubmit = async (e) => {
    e.preventDefault();
    const f = $('#efFile').files[0];
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) return toast('Máximo 25 MB');
    await uploadAttachment(f, { entityType, entityId, category: $('#efCat').value, ...extra });
    closeModal();
    toast('Ficheiro guardado');
    if (current === 'workers') renderWorkers();
    else if (current === 'suppliers') renderSuppliers();
    else if (current === 'documents') renderDocuments();
    else if (current === 'travel') renderTravel();
    else if (current === 'money') renderMoney();
    else if (current === 'fairs' && entityType === 'fair') openFairDetail(entityId);
  };
}

function validateDateRange(start, end, label = 'Datas') {
  if (start && end && (/T/.test(end) ? String(end) : end + 'T99') < String(start)) {
    toast(`${label}: a data final não pode ser anterior à inicial.`);
    return false;
  }
  return true;
}
function validateFairSchedule(f) {
  const pairs = [
    ['Antecipação', f.anticipationStart, f.anticipationEnd],
    ['Montagem', f.buildStart, f.buildEnd],
    ['Feira', f.eventStart, f.eventEnd],
    ['Desmontagem', f.dismantleStart, f.dismantleEnd],
  ];
  for (const [label, a, z] of pairs) if (!validateDateRange(a, z, label)) return false;
  const ordered = [f.anticipationStart, f.buildStart, f.eventStart, f.dismantleStart].filter(Boolean);
  for (let i = 1; i < ordered.length; i++)
    if (ordered[i] < ordered[i - 1]) {
      toast('Revê a sequência das fases da Feira: existem datas fora de ordem.');
      return false;
    }
  return true;
}
async function uploadDroppedFiles(files, entityType, entityId, extra = {}) {
  const arr = [...files].filter(Boolean);
  let done = 0;
  for (const f of arr) {
    if (f.size > 25 * 1024 * 1024) {
      toast(`${f.name}: máximo 25 MB`);
      continue;
    }
    await uploadAttachment(f, { entityType, entityId, category: 'Documento da Feira', ...extra });
    done++;
  }
  if (done) toast(`${__pl(done, 'ficheiro guardado', 'ficheiros guardados')}`);
  return done;
}
function bindFairDropzone(fid) {
  const dz = $('#fairDropzone');
  if (!dz) return;
  for (const ev of ['dragenter', 'dragover'])
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.add('drag');
    });
  for (const ev of ['dragleave', 'drop'])
    dz.addEventListener(ev, (e) => {
      e.preventDefault();
      dz.classList.remove('drag');
    });
  dz.addEventListener('drop', async (e) => {
    const n = await uploadDroppedFiles(e.dataTransfer.files, 'fair', fid, { fairId: fid });
    if (n) openFairDetail(fid);
  });
  dz.onclick = () => $('#fairAddFile')?.click();
}

function commandUi() {
  return getUiPage('commandUi', 'createCommandUi', () =>
    withOps({
      $,
      $$,
      modal,
      closeModal,
      editFair,
      editWorker,
      editSupplier,
      records,
      selectOptions,
      toast,
      api,
      esc,
      openFairDetail,
      fairData,
      goScoped,
      go,
      loadUiModule,
      favoritePages,
      recentPages,
      recentEntities,
      titles,
      fmtDate,
      euro,
      rememberEntity,
      workerProfile,
      supplierProfile,
      getUser: () => user,
      getCurrent: () => current,
    }),
  );
}
async function openQuickCreate() {
  return (await commandUi()).openQuickCreate();
}
async function quickCostGlobal(preferredFairId = '') {
  return (await commandUi()).quickCostGlobal(preferredFairId);
}
async function openGlobalSearch() {
  return (await commandUi()).openGlobalSearch();
}
function fairListPage() {
  return getUiPage('fairList', 'createFairListPage', () => ({
    $,
    $$,
    loadUiModule,
    records,
    uiFilter,
    setUiFilter,
    unique,
    esc,
    paintOnInput,
    toast,
    api,
    chooseTemplateForFair,
    go,
    fmtDate,
    getAppConfig,
    modal,
    closeModal,
    validateFairSchedule,
    renderSetup,
    selectOptions,
    openFairDetail,
    duplicateFair,
    uploadAttachment,
    uploadEntityFile,
    downloadAuth,
    fairData,
    getUser: () => user,
    getCurrent: () => current,
  }));
}
function fairProjectPage() {
  return getUiPage('fairProjects', 'createFairProjectPage', () =>
    withOps({
      $,
      $$,
      loadUiModule,
      records,
      unique,
      esc,
      toast,
      api,
      go,
      fmtDate,
      modal,
      closeModal,
      d0,
      euro,
      rememberEntity,
      statusExpiry,
      goScoped,
      bindFairDropzone,
      downloadAuth,
      workerProfile,
      editTravel,
      selectOptions,
      quickCostGlobal,
      supplierProfile,
      uploadEntityFile,
      saveFairAsTemplate,
      validateDateRange,
      addDays,
      daysBetween,
      isoDay,
      downloadText,
      csvCell,
      paintOnInput,
      renderFairs,
      editFair,
      editProject,
      getUser: () => user,
    }),
  );
}
async function renderFairs(scope = activePageScope) {
  const page = await fairListPage();
  if (scope && !scope.active()) return;
  return page.renderFairs(scope);
}
async function editFair(id = '') {
  return (await fairListPage()).editFair(id);
}
async function fairData(fid) {
  return (await fairProjectPage()).fairData(fid);
}
async function openFairDetail(fid, scope = activePageScope) {
  const page = await fairProjectPage();
  if (scope && !scope.active()) return;
  return page.openFairDetail(fid, scope);
}
async function editProject(id = '', fairId = '') {
  return (await fairListPage()).editProject(id, fairId);
}
async function exportOperationalData() {
  return (await fairProjectPage()).exportOperationalData();
}
async function renderProjects(scope = activePageScope) {
  const page = await fairListPage();
  if (scope && !scope.active()) return;
  return page.renderProjects(scope);
}
async function newProject(fairs) {
  return (await fairListPage()).newProject(fairs);
}
async function duplicateFair(fid) {
  return (await fairProjectPage()).duplicateFair(fid);
}
async function reopenFair(fid) {
  return (await fairProjectPage()).reopenFair(fid);
}
async function editFairStaffingNeeds(fid) {
  return (await fairProjectPage()).editFairStaffingNeeds(fid);
}
function workerPage() {
  return getUiPage('workers', 'createWorkerPage', () => ({
    $,
    $$,
    loadUiModule,
    records,
    unique,
    statusExpiry,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    api,
    esc,
    fmtDate,
    getAppConfig,
    modal,
    closeModal,
    renderSetup,
    rememberEntity,
    uploadEntityFile,
    downloadAuth,
    go,
    getUser: () => user,
    getCurrent: () => current,
  }));
}
async function renderWorkers(scope = activePageScope) {
  const page = await workerPage();
  if (scope && !scope.active()) return;
  return page.renderWorkers(scope);
}
async function editWorker(id = '') {
  return (await workerPage()).editWorker(id);
}
async function workerProfile(id) {
  return (await workerPage()).workerProfile(id);
}
function documentsPage() {
  return getUiPage('documents', 'createDocumentsPage', () => ({
    $,
    $$,
    loadUiModule,
    records,
    statusExpiry,
    unique,
    esc,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    api,
    fmtDate,
    editWorker,
    uploadEntityFile,
    uploadAttachment,
    selectOptions,
    modal,
    closeModal,
    getUser: () => user,
  }));
}
async function renderDocuments(scope = activePageScope) {
  const page = await documentsPage();
  if (scope && !scope.active()) return;
  return page.renderDocuments(scope);
}
async function editDocument(id = '', workers = []) {
  return (await documentsPage()).editDocument(id, workers);
}
function travelPage() {
  return getUiPage('travel', 'createTravelPage', () =>
    withOps({
      $,
      $$,
      loadUiModule,
      records,
      esc,
      uiFilter,
      setUiFilter,
      paintOnInput,
      toast,
      api,
      fmtDate,
      selectOptions,
      modal,
      validateDateRange,
      openFairDetail,
      go,
      closeModal,
      getUser: () => user,
      getCurrent: () => current,
    }),
  );
}
async function renderTravel(scope = activePageScope) {
  const page = await travelPage();
  if (scope && !scope.active()) return;
  return page.renderTravel(scope);
}
async function editTravel(id = '', fairs = [], workers = [], projects = []) {
  return (await travelPage()).editTravel(id, fairs, workers, projects);
}

function supplierPage() {
  return getUiPage('suppliers', 'createSupplierPage', () => ({
    $,
    $$,
    loadUiModule,
    records,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    api,
    esc,
    euro,
    modal,
    closeModal,
    renderSetup,
    rememberEntity,
    fmtDate,
    uploadEntityFile,
    downloadAuth,
    getUser: () => user,
    getCurrent: () => current,
  }));
}
async function renderSuppliers(scope = activePageScope) {
  const page = await supplierPage();
  if (scope && !scope.active()) return;
  return page.renderSuppliers(scope);
}
async function editSupplier(id = '') {
  return (await supplierPage()).editSupplier(id);
}
async function supplierProfile(id) {
  return (await supplierPage()).supplierProfile(id);
}

function financePage() {
  return getUiPage('finance', 'createFinancePage', () => ({
    $,
    $$,
    loadUiModule,
    records,
    euro,
    esc,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    api,
    fmtDate,
    selectOptions,
    modal,
    closeModal,
    getUser: () => user,
    rerender: moneyRerender,
  }));
}

function procurementPage() {
  return getUiPage('procurement', 'createProcurementPage', () => ({
    $,
    $$,
    loadUiModule,
    records,
    api,
    euro,
    esc,
    fmtDate,
    uiFilter,
    setUiFilter,
    toast,
    uploadEntityFile,
    supplierProfile,
    paintOnInput,
    selectOptions,
    modal,
    closeModal,
    getUser: () => user,
    rerender: moneyRerender,
  }));
}
function moneyPage() {
  return getUiPage('moneyPage', 'createMoneyPage', () => ({
    $,
    $$,
    api,
    records,
    euro,
    esc,
    uiFilter,
    setUiFilter,
    toast,
    modal,
    supplierProfile,
    financePage,
    procurementPage,
    getUser: () => user,
  }));
}
async function renderMoney(scope = activePageScope) {
  const page = await moneyPage();
  if (scope && !scope.active()) return;
  return page.renderMoney(scope);
}
const moneyRerender = () => current === 'money' && renderMoney();

async function renderFleet() {
  return (await commandUi()).renderFleet();
}
async function renderCargoClaims() {
  return (await commandUi()).renderCargoClaims();
}
async function renderFieldLeadPage() {
  return (await commandUi()).renderFieldLeadPage();
}
async function renderSubcontractorsPage() {
  return (await commandUi()).renderSubcontractorsPage();
}

async function openAutomationTarget(x) {
  if (x?.fairId) {
    await go('fairs');
    return openFairDetail(x.fairId);
  }
  if (x?.type === 'document') {
    await go('documents');
    return;
  }
  if (x?.type === 'travel' || x?.type === 'accommodation') {
    await go('travel');
    return;
  }
  if (/^(invoice|rfq|budget)$/.test(x?.type)) {
    await go(x.type);
    return;
  }
  if (x?.workerId) {
    await go('workers');
    return workerProfile(x.workerId);
  }
  await go('alerts');
}
function todayPage() {
  return getUiPage('today', 'createTodayPage', () => ({
    $,
    $$,
    api,
    setUiFilter,
    go,
    openQuickCreate,
    exportOperationalData,
    globalBulkModal,
    toast,
    openFairDetail,
    workerProfile,
    getUser: () => user,
    getCurrent: () => current,
    setAutomationBadgeData,
  }));
}
async function renderToday(scope = activePageScope) {
  const page = await todayPage();
  if (scope && !scope.active()) return;
  return page.renderToday(scope);
}

function bulkOperationsPage() {
  return getUiPage('bulkOperations', 'createBulkOperationsPage', () =>
    withOps({
      $,
      $$,
      records,
      modal,
      esc,
      fmtDate,
      toast,
      api,
      closeModal,
      renderToday,
      go,
      getCurrent: () => current,
    }),
  );
}
async function globalBulkModal() {
  return (await bulkOperationsPage()).globalBulkModal();
}

function planningTeamPage() {
  return getUiPage('planningTeamPage', 'createPlanningTeamPage', () =>
    withOps({
      $,
      $$,
      loadUiModule,
      esc,
      fmtDate,
      setUiFilter,
      uiFilter,
      workerProfile,
      editWorker,
      fairData,
      go,
      openFairDetail,
      addDays,
      api,
      records,
      validateDateRange,
      modal,
      closeModal,
      toast,
      selectOptions,
      d0,
      overlaps,
      isoDay,
      statusExpiry,
      unique,
      paintOnInput,
      getUser: () => user,
    }),
  );
}
async function renderPlanning() {
  return (await planningTeamPage()).renderPlanning();
}
async function renderTeam() {
  return (await planningTeamPage()).renderTeam();
}
async function editAvailability(id = '') {
  return (await planningTeamPage()).editAvailability(id);
}

function alertsPage() {
  return getUiPage('alerts', 'createAlertsPage', () =>
    withOps({
      $,
      $$,
      api,
      unique,
      fmtDate,
      esc,
      uiFilter,
      setUiFilter,
      paintOnInput,
      toast,
      openAutomationTarget,
      modal,
      closeModal,
      getUser: () => user,
    }),
  );
}
async function renderAlerts() {
  return (await alertsPage()).renderAlerts();
}
function editAutomationRules(rules, smtp) {
  return alertsPage().then((page) => page.editAutomationRules(rules, smtp));
}

function communicationsPage() {
  return getUiPage('communications', 'createCommunicationsPage', () => ({
    $,
    $$,
    api,
    records,
    unique,
    fmtDate,
    esc,
    uiFilter,
    setUiFilter,
    paintOnInput,
    toast,
    modal,
    closeModal,
    selectOptions,
    csvCell,
    downloadText,
    getUser: () => user,
  }));
}
async function renderCommunications(scope = activePageScope) {
  const page = await communicationsPage();
  if (scope && !scope.active()) return;
  return page.renderCommunications(scope);
}
async function manageMessageTemplates(custom) {
  return (await communicationsPage()).manageMessageTemplates(custom);
}
async function editMessageTemplate(id = '') {
  return (await communicationsPage()).editMessageTemplate(id);
}

function activityPage() {
  return getUiPage('activity', 'createActivityPage', () => ({
    $,
    $$,
    api,
    unique,
    fmtDate,
    uiFilter,
    setUiFilter,
    paintOnInput,
    modal,
    esc,
    closeModal,
    go,
    openFairDetail,
    workerProfile,
    supplierProfile,
    csvCell,
    downloadText,
  }));
}
async function renderActivity() {
  return (await activityPage()).renderActivity();
}

function dataReportsPage() {
  return getUiPage('dataReports', 'createDataReportsPage', () => ({
    $,
    $$,
    api,
    readJsonLocal,
    bytes,
    esc,
    fmtDate,
    paintOnInput,
    setUiFilter,
    uiFilter,
    renderImports,
    renderFiles,
    renderMigration,
    go,
    openFairDetail,
    workerProfile,
    supplierProfile,
    downloadText,
    csvCell,
    euro,
  }));
}
async function renderData(scope = activePageScope) {
  const page = await dataReportsPage();
  if (scope && !scope.active()) return;
  return page.renderData(pendingDataTab, scope);
}
async function renderReports(scope = activePageScope) {
  const page = await dataReportsPage();
  if (scope && !scope.active()) return;
  return page.renderReports(scope);
}
function refreshDataSection(tab, legacyRenderer) {
  if (current === 'data') {
    pendingDataTab = tab;
    return renderData(activePageScope);
  }
  return legacyRenderer();
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function downloadText(name, text, type = 'text/plain;charset=utf-8') {
  const b = new Blob([text], { type }),
    u = URL.createObjectURL(b),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1200);
}

function archivePage() {
  return getUiPage('archivePage', 'createArchivePage', () =>
    withOps({
      $,
      $$,
      records,
      euro,
      fmtDate,
      esc,
      paintOnInput,
      reopenFair,
      api,
      toast,
      modal,
      downloadText,
      csvCell,
      closeModal,
      openFairDetail,
    }),
  );
}
async function renderArchive() {
  return (await archivePage()).renderArchive();
}

function dataToolsPage() {
  return getUiPage('dataToolsPage', 'createDataToolsPage', () =>
    withOps({
      $,
      $$,
      api,
      records,
      euro,
      fmtDate,
      esc,
      paintOnInput,
      toast,
      bytes,
      unique,
      getAppConfig,
      statusExpiry,
      downloadAuth,
      file64,
      uploadAttachment,
      refreshDataSection,
      modal,
      closeModal,
      selectOptions,
    }),
  );
}
async function renderMigration(scope = activePageScope) {
  return (await dataToolsPage()).renderMigration(scope);
}
async function renderFiles() {
  return (await dataToolsPage()).renderFiles();
}
function file64(f) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = rej;
    r.readAsDataURL(f);
  });
}
async function downloadAuth(path) {
  const m = String(path || '').match(/^\/attachments\/([^/]+)\/download$/);
  if (!m) return toast('Download inválido');
  try {
    const r = await api(`/attachments/${encodeURIComponent(decodeURIComponent(m[1]))}/download-ticket`, {
        method: 'POST',
      }),
      a = document.createElement('a');
    a.href = `/api/attachments/download?ticket=${encodeURIComponent(r.ticket)}`;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    return toast('Erro no download');
  }
}

function templatesPage() {
  return getUiPage('templatesPage', 'createTemplatesPage', () =>
    withOps({
      $,
      $$,
      d0,
      daysBetween,
      isoDay,
      addDays,
      loadUiModule,
      fairData,
      api,
      toast,
      records,
      unique,
      esc,
      paintOnInput,
      modal,
      closeModal,
      go,
      openFairDetail,
    }),
  );
}
async function saveFairAsTemplate(fid) {
  return (await templatesPage()).saveFairAsTemplate(fid);
}
async function renderTemplates(scope = activePageScope) {
  const page = await templatesPage();
  if (scope && !scope.active()) return;
  return page.renderTemplates(scope);
}
async function chooseTemplateForFair() {
  return (await templatesPage()).chooseTemplateForFair();
}
async function applyFairTemplate(id) {
  return (await templatesPage()).applyFairTemplate(id);
}

function capacityPage() {
  return getUiPage('capacityPage', 'createCapacityPage', () => ({
    $,
    $$,
    loadUiModule,
    api,
    records,
    uiFilter,
    setUiFilter,
    modal,
    closeModal,
    go,
    openFairDetail,
    editFairStaffingNeeds,
    workerProfile,
    paintOnInput,
  }));
}
async function renderCapacity(scope = activePageScope) {
  const page = await capacityPage();
  if (scope && !scope.active()) return;
  return page.renderCapacity(scope);
}

function importsPage() {
  return getUiPage('importsPage', 'createImportsPage', () => ({
    $,
    $$,
    getAppConfig,
    esc,
    toast,
    api,
    file64,
  }));
}
async function renderImports(scope = activePageScope) {
  return (await importsPage()).renderImports(scope);
}

function setupPage() {
  return getUiPage('setupPage', 'createSetupPage', () => ({
    $,
    api,
    records,
    getAppConfig,
    toast,
    go,
    esc,
    editWorker,
    editSupplier,
    chooseTemplateForFair,
    editFair,
  }));
}
async function renderSetup(scope = activePageScope) {
  const page = await setupPage();
  if (scope && !scope.active()) return;
  return page.renderSetup(scope);
}
function settingsPage() {
  return getUiPage('settingsPage', 'createSettingsPage', () => ({
    $,
    $$,
    api,
    bytes,
    esc,
    fmtDate,
    modal,
    closeModal,
    toast,
    go,
    file64,
    logout,
    getUser: () => user,
    getDesktopLocalMode: () => desktopLocalMode,
  }));
}
async function renderSettings(scope = activePageScope) {
  const page = await settingsPage();
  if (scope && !scope.active()) return;
  const r = await page.renderSettings(scope);
  (await import('./modules/side-panel.js')).mountPanelModeSetting($('#view'), modalHost, toast);
  return r;
}

const modalHost = createModalHost({
  $,
  enhanceView,
  markForm: (b) => import('./modules/form-ux.js').then((x) => x.mark(b)),
});
function modal(h, o) {
  return modalHost.modal(h, o);
}
function closeModal(r) {
  return modalHost.closeModal(r);
}
boot();
