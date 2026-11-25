import { esc, fmtDate } from './modules/core-ui.js';
import { moneyRoute } from './modules/lazy-ui.js';
import { enhanceView, pageErrorHtml, watchIconButtons } from './modules/runtime-polish.js';
import {
  applyDensity,
  applyNavState,
  applyTheme,
  refreshHeaderPrefs,
  rememberPage,
  showShortcuts,
  titles,
  toast,
  toggleDensity,
  toggleFavoritePage,
  toggleNav,
  typingTarget,
} from './modules/app/chrome.js';
import {
  api,
  getAppConfig,
  logout,
  records,
  refreshAutomationBadge,
  showApp,
  showFirstRun,
  showLogin,
} from './modules/app/data-access.js';
import { bindHooks } from './modules/app/hooks.js';
import {
  dataTabFromRoute,
  jsonLocalCache,
  pendingDataTab,
  recentEntities,
  setPendingDataTab,
  setUiFilter,
  uiFilter,
} from './modules/app/local-store.js';
import { closeModal, initModalHost, modal, modalHost } from './modules/app/modal.js';
import {
  fairData,
  openFairDetail,
  openGlobalSearch,
  openQuickCreate,
  renderCargoClaims,
  renderDocuments,
  renderFairs,
  renderFieldLeadPage,
  renderFleet,
  renderMoney,
  renderProjects,
  renderSetup,
  renderSubcontractorsPage,
  renderSuppliers,
  renderTemplates,
  renderTravel,
  renderWorkers,
  workerProfile,
} from './modules/app/pages-entities.js';
import {
  chooseUpdatePackage,
  renderActivity,
  renderAlerts,
  renderArchive,
  renderCapacity,
  renderCommunications,
  renderControl,
  renderData,
  renderPlanning,
  renderReports,
  renderSettings,
  renderTeam,
  renderToday,
  stageSelectedUpdate,
} from './modules/app/pages-ops.js';
import {
  $,
  $$,
  current,
  pageLifecycle,
  setActivePageScope,
  setCurrent,
  setDesktopLocalMode,
  setToken,
  setUser,
  token,
  user,
} from './modules/app/state.js';

window.addEventListener?.('storage', (e) => (e?.key ? jsonLocalCache.delete(e.key) : jsonLocalCache.clear()));
bindHooks({ go });
async function ensureOnboarding() {
  const params = new URLSearchParams(location.search);
  if (params.get('fieldReturn') === '1') {
    const fairId = params.get('fairId') || '';
    location.replace(fairId ? `/field.html?fairId=${encodeURIComponent(fairId)}` : '/field.html');
    return;
  }
  const cfg = await getAppConfig().catch(() => null);
  if (cfg?.onboardingCompleted) return go('today');
  return go('setup');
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
    setToken(b.token);
    setUser(b.user);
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
      ? 10 - p.length === 1
        ? 'Falta 1 carácter.'
        : 'Faltam ' + (10 - p.length) + ' caracteres.'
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
    setToken(b.token);
    setUser(b.user);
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
watchIconButtons();
if ($('#headerNotesBtn'))
  $('#headerNotesBtn').onclick = async () => {
    const m = await import('./modules/notes-pad.js');
    m.openNotesPadModal({ $, $$, esc, fmtDate, api, records, modal, closeModal, toast });
  };
if ($('#themeBtn'))
  $('#themeBtn').onclick = () =>
    import('./modules/shell-prefs.js').then((p) => p.toggleTheme(applyTheme, toast));
if ($('#headerBackBtn'))
  $('#headerBackBtn').onclick = () =>
    import('./modules/shell-prefs.js').then((p) =>
      p.goBackNav(async (entry) => {
        if (entry.kind === 'fair') {
          await go('fairs');
          await openFairDetail(entry.id);
        } else {
          await go(entry.page);
        }
      }),
    );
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
  if (e.key === 'Tab' && activeModal) modalHost.trapTab(e);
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
  applyTheme();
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
      setDesktopLocalMode(true);
      setToken(b.token);
      setUser(b.user);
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
  setDesktopLocalMode(false);
  try {
    const b = await api('/bootstrap/status');
    if (b.requiresSetup) {
      setToken('');
      setUser(null);
      localStorage.removeItem('slLiteToken');
      return showFirstRun();
    }
  } catch {}
  if (!token) return showLogin();
  try {
    const b = await api('/auth/me');
    setUser(b.user);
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
    setPendingDataTab(dataTab);
    setUiFilter('dataTab', dataTab);
    page = 'data';
  } else if (page === 'data') setPendingDataTab(uiFilter('dataTab', pendingDataTab));
  const focusContent = !!document.activeElement?.closest?.('#nav'),
    scope = pageLifecycle.begin(page);
  setActivePageScope(scope);
  setCurrent(page);
  rememberPage(page);
  import('./modules/shell-prefs.js').then((m) => m.recordNavEntry({ kind: 'page', page }));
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
        control: renderControl,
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
initModalHost();
boot();
