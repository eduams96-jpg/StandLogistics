export { moneyRoute, normalizePage } from './money-page/routes.js';
const cache = new Map();
const loaders = {
  dailyUx: () => import('./daily-ux.js'),
  operationalRuntime: () => import('./operational-runtime.js'),
  workflowPolish: () => import('./workflow-polish.js'),
  flowPolish: () => import('./flow-polish.js'),
  searchUi: () => import('./search-ui.js'),
  bulkTable: () => import('./bulk-table.js'),
  listTables: () => import('./list-tables.js'),
  tableTools: () => import('./table-tools.js'),
  planningTeam: () => import('./planning-team.js'),
  capacityPlanning: () => import('./capacity-planning.js'),
  staffingPlanning: () => import('./staffing-planning.js'),
  workforceQualifications: () => import('./workforce-qualifications.js'),
  qualificationForecast: () => import('./qualification-forecast.js'),
  logisticsTables: () => import('./logistics-tables.js'),
  procurementTables: () => import('./procurement-tables.js'),
  procurementOps: () => import('./procurement-ops.js'),
  activity: () => import('./activity-ui.js'),
  workers: () => import('./worker-ui.js'),
  suppliers: () => import('./supplier-ui.js'),
  documents: () => import('./documents-ui.js'),
  travel: () => import('./travel-ui.js'),
  finance: () => import('./finance-ui.js'),
  procurement: () => import('./procurement-ui.js'),
  moneyPage: () => import('./money-page/shell.js'),
  alerts: () => import('./alerts-ui.js'),
  communications: () => import('./communications-ui.js'),
  fairList: () => import('./fair-list-ui.js'),
  fairProjects: () => import('./fair-project-ui.js'),
  planningTeamPage: () => import('./planning-team-ui.js'),
  bulkOperations: () => import('./bulk-operations-ui.js'),
  today: () => import('./today-ui.js'),
  capacityPage: () => import('./capacity-ui.js'),
  dataReports: () => import('./data-reports-ui.js'),
  setupPage: () => import('./setup-ui.js'),
  settingsPage: () => import('./settings-ui.js'),
  archivePage: () => import('./archive-ui.js'),
  dataToolsPage: () => import('./data-tools-ui.js'),
  templatesPage: () => import('./templates-ui.js'),
  importsPage: () => import('./imports-ui.js'),
  controlWorkbook: () => import('./control-workbook-ui.js'),
  commandUi: () => import('./command-ui.js'),
};

export function loadUiModule(name) {
  if (cache.has(name)) return cache.get(name);
  const loader = loaders[name];
  if (!loader) return Promise.reject(new Error(`unknown_ui_module:${name}`));
  const promise = loader().catch((error) => {
    cache.delete(name);
    throw error;
  });
  cache.set(name, promise);
  return promise;
}

export function clearUiModuleCache(name) {
  if (name) cache.delete(name);
  else cache.clear();
}

export function loadedUiModules() {
  return [...cache.keys()];
}
