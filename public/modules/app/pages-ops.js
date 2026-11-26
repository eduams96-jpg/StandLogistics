// Páginas de operação: Hoje, planeamento, equipa, alertas, comunicação, atividade, dados, arquivo, capacidade e definições.
import {
  addDays,
  bytes,
  d0,
  esc,
  euro,
  fmtDate,
  isoDay,
  overlaps,
  selectOptions,
  statusExpiry,
  unique,
} from '../core-ui.js';
import { loadUiModule } from '../lazy-ui.js';
import { setAutomationBadgeData } from './caches.js';
import { paintOnInput, toast } from './chrome.js';
import { api, getAppConfig, logout, records, uploadAttachment, withOps } from './data-access.js';
import { csvCell, downloadAuth, downloadText, file64, validateDateRange } from './helpers.js';
import { go } from './hooks.js';
import { pendingDataTab, readJsonLocal, setPendingDataTab, setUiFilter, uiFilter } from './local-store.js';
import { closeModal, modal, modalHost } from './modal.js';
import {
  editFairStaffingNeeds,
  editWorker,
  exportOperationalData,
  fairData,
  openFairDetail,
  openQuickCreate,
  reopenFair,
  supplierProfile,
  workerProfile,
} from './pages-entities.js';
import { $, $$, activePageScope, current, desktopLocalMode, token, user } from './state.js';
import { getUiPage } from './ui-pages.js';

async function openAutomationTarget(x) {
  if (x?.fairId) {
    await go('fairs');
    return openFairDetail(x.fairId);
  }
  if (x?.type === 'document') {
    setUiFilter('teamTab', 'people');
    await go('team');
    if (x.workerId) return workerProfile(x.workerId);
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
export async function renderToday(scope = activePageScope) {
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
export async function renderPlanning() {
  return (await planningTeamPage()).renderPlanning();
}
export async function renderTeam() {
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
export async function renderAlerts() {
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
export async function renderCommunications(scope = activePageScope) {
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
export async function renderActivity() {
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
    toast,
    go,
    openFairDetail,
    workerProfile,
    supplierProfile,
    downloadText,
    csvCell,
    euro,
  }));
}
export async function renderData(scope = activePageScope) {
  const page = await dataReportsPage();
  if (scope && !scope.active()) return;
  return page.renderData(pendingDataTab, scope);
}
export async function renderReports(scope = activePageScope) {
  const page = await dataReportsPage();
  if (scope && !scope.active()) return;
  return page.renderReports(scope);
}
function refreshDataSection(tab, legacyRenderer) {
  if (current === 'data') {
    setPendingDataTab(tab);
    return renderData(activePageScope);
  }
  return legacyRenderer();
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
      getToken: () => token,
      getUser: () => user,
    }),
  );
}
export async function renderArchive() {
  return (await archivePage()).renderArchive();
}
function controlWorkbookPage() {
  return getUiPage('controlWorkbook', 'createControlWorkbookPage', () => ({
    $,
    $$,
    api,
    esc,
    euro,
    fmtDate,
    toast,
    file64,
    downloadText,
    csvCell,
    modal,
    closeModal,
    records,
    getUser: () => user,
  }));
}
export async function renderControl(scope = activePageScope) {
  const page = await controlWorkbookPage();
  if (scope && !scope.active()) return;
  return page.renderControl(scope);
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
export async function renderCapacity(scope = activePageScope) {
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
export async function renderSettings(scope = activePageScope) {
  const page = await settingsPage();
  if (scope && !scope.active()) return;
  const r = await page.renderSettings(scope);
  (await import('../side-panel.js')).mountPanelModeSetting($('#view'), modalHost, toast);
  return r;
}
export async function chooseUpdatePackage() {
  return (await settingsPage()).chooseUpdatePackage();
}
export async function stageSelectedUpdate(file) {
  return (await settingsPage()).stageSelectedUpdate(file);
}
