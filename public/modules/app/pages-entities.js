// Páginas de feiras, trabalhadores, fornecedores, viagens, documentos, dinheiro, modelos e configuração inicial (chamam-se umas às outras, por isso ficam juntas).
import {
  addDays,
  d0,
  daysBetween,
  esc,
  euro,
  fmtDate,
  isoDay,
  selectOptions,
  statusExpiry,
  unique,
} from '../core-ui.js';
import { loadUiModule } from '../lazy-ui.js';
import { paintOnInput, titles, toast } from './chrome.js';
import { api, getAppConfig, records, uploadAttachment, withOps } from './data-access.js';
import {
  csvCell,
  downloadAuth,
  downloadText,
  goScoped,
  validateDateRange,
  validateFairSchedule,
} from './helpers.js';
import { go } from './hooks.js';
import {
  favoritePages,
  recentEntities,
  recentPages,
  rememberEntity,
  setUiFilter,
  uiFilter,
} from './local-store.js';
import { closeModal, modal } from './modal.js';
import { $, $$, __pl, activePageScope, current, token, user } from './state.js';
import { getUiPage } from './ui-pages.js';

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
      setUiFilter,
      getUser: () => user,
      getCurrent: () => current,
    }),
  );
}
export async function openQuickCreate() {
  return (await commandUi()).openQuickCreate();
}
async function quickCostGlobal(preferredFairId = '') {
  return (await commandUi()).quickCostGlobal(preferredFairId);
}
export async function openGlobalSearch() {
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
      getToken: () => token,
      getUser: () => user,
    }),
  );
}
export async function renderFairs(scope = activePageScope) {
  const page = await fairListPage();
  if (scope && !scope.active()) return;
  import('../shell-prefs.js').then((m) => m.recordNavEntry({ kind: 'page', page: 'fairs' }));
  return page.renderFairs(scope);
}
async function editFair(id = '') {
  return (await fairListPage()).editFair(id);
}
export async function fairData(fid) {
  return (await fairProjectPage()).fairData(fid);
}
export async function openFairDetail(fid, scope = activePageScope) {
  const page = await fairProjectPage();
  if (scope && !scope.active()) return;
  import('../shell-prefs.js').then((m) => m.recordNavEntry({ kind: 'fair', id: String(fid) }));
  return page.openFairDetail(fid, scope);
}
async function editProject(id = '', fairId = '') {
  return (await fairListPage()).editProject(id, fairId);
}
export async function exportOperationalData() {
  return (await fairProjectPage()).exportOperationalData();
}
export async function renderProjects(scope = activePageScope) {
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
export async function reopenFair(fid) {
  return (await fairProjectPage()).reopenFair(fid);
}
export async function editFairStaffingNeeds(fid) {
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
export async function renderWorkers(scope = activePageScope) {
  const page = await workerPage();
  if (scope && !scope.active()) return;
  return page.renderWorkers(scope);
}
export async function editWorker(id = '') {
  return (await workerPage()).editWorker(id);
}
export async function workerProfile(id) {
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
export async function renderDocuments(scope = activePageScope) {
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
export async function renderTravel(scope = activePageScope) {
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
export async function renderSuppliers(scope = activePageScope) {
  const page = await supplierPage();
  if (scope && !scope.active()) return;
  return page.renderSuppliers(scope);
}
async function editSupplier(id = '') {
  return (await supplierPage()).editSupplier(id);
}
export async function supplierProfile(id) {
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
export async function renderMoney(scope = activePageScope) {
  const page = await moneyPage();
  if (scope && !scope.active()) return;
  return page.renderMoney(scope);
}
const moneyRerender = () => current === 'money' && renderMoney();
export async function renderFleet() {
  return (await commandUi()).renderFleet();
}
export async function renderCargoClaims() {
  return (await commandUi()).renderCargoClaims();
}
export async function renderFieldLeadPage() {
  return (await commandUi()).renderFieldLeadPage();
}
export async function renderSubcontractorsPage() {
  return (await commandUi()).renderSubcontractorsPage();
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
export async function renderTemplates(scope = activePageScope) {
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
export async function renderSetup(scope = activePageScope) {
  const page = await setupPage();
  if (scope && !scope.active()) return;
  return page.renderSetup(scope);
}
async function uploadEntityFile(entityType, entityId, extra = {}) {
  const { uploadEntityFileImpl } = await import('../entity-upload-modal.js');
  return uploadEntityFileImpl(
    {
      $,
      modal,
      closeModal,
      toast,
      uploadAttachment,
      getCurrent: () => current,
      refreshers: {
        workers: renderWorkers,
        suppliers: renderSuppliers,
        documents: renderDocuments,
        travel: renderTravel,
        money: renderMoney,
      },
      openFairDetail,
    },
    entityType,
    entityId,
    extra,
  );
}
function bindFairDropzone(fid) {
  import('../entity-upload-modal.js').then((m) =>
    m.bindFairDropzoneImpl({ $, toast, uploadAttachment, openFairDetail, pl: __pl }, fid),
  );
}
