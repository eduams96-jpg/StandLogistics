// Fronteiras do carregamento à vez (teste de estrutura; lê código-fonte — está em SOURCE_READERS):
// 1. os módulos carregados no arranque (grafo estático de public/app.js) são exatamente STARTUP_MODULES;
// 2. cada página do registo de lazy-ui.js existe e exporta a fábrica que a app pede (getUiPage);
// 3. cada import() dinâmico em public/ resolve para um ficheiro existente e os nomes usados existem;
// 4. os módulos que só podem carregar à vez (LAZY_ONLY) não são alcançáveis estaticamente a partir do arranque.
// Substitui as verificações de texto dos antigos ui-domain-lazy-*, ui-core-slim-*, ui-lazy-runtime-*,
// ui-lifecycle-lazy-* e ui-operational-runtime-*.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {
  listSourceFiles,
  staticImports,
  dynamicImports,
  namesUsedFrom,
  exportedNames,
} from '../tools/lib/import-graph.mjs';

const root = path.resolve(import.meta.dirname, '..');
const ENTRY = 'public/app.js';

// Pode mudar nas Tarefas 5–9 só para acrescentar módulos partidos de um destes (anotar no commit).
// Tarefa 9: public/modules/app/* saiu de public/app.js.
const STARTUP_MODULES = [
  'public/app.js',
  'public/modules/runtime-polish.js',
  'public/modules/core-ui.js',
  'public/modules/lazy-ui.js',
  'public/modules/money-page/routes.js',
  'public/modules/modal-host.js',
  // Auditoria F2.1/F2.2: feira ativa e moeda da empresa (pequenos, sem dependências).
  'public/modules/fair-status/active.js',
  'public/modules/money/currency.js',
  'public/modules/app/caches.js',
  'public/modules/app/chrome.js',
  'public/modules/app/data-access.js',
  'public/modules/app/helpers.js',
  'public/modules/app/hooks.js',
  'public/modules/app/local-store.js',
  'public/modules/app/modal.js',
  'public/modules/app/pages-entities.js',
  'public/modules/app/pages-ops.js',
  'public/modules/app/state.js',
  'public/modules/app/ui-pages.js',
];

// Página do registo de lazy-ui.js → [ficheiro, fábrica] (dos antigos ui-domain-lazy-v03922/23/24,
// ui-core-slim-v03926, ui-lifecycle-lazy-v03925, ui-lazy-runtime-v03921, ui-operational-runtime-v03927).
const LAZY_PAGES = {
  workers: ['worker-ui.js', 'createWorkerPage'],
  suppliers: ['supplier-ui.js', 'createSupplierPage'],
  documents: ['documents-ui.js', 'createDocumentsPage'],
  travel: ['travel-ui.js', 'createTravelPage'],
  finance: ['finance-ui.js', 'createFinancePage'],
  procurement: ['procurement-ui.js', 'createProcurementPage'],
  alerts: ['alerts-ui.js', 'createAlertsPage'],
  communications: ['communications-ui.js', 'createCommunicationsPage'],
  fairProjects: ['fair-project-ui.js', 'createFairProjectPage'],
  planningTeamPage: ['planning-team-ui.js', 'createPlanningTeamPage'],
  bulkOperations: ['bulk-operations-ui.js', 'createBulkOperationsPage'],
  today: ['today-ui.js', 'createTodayPage'],
  capacityPage: ['capacity-ui.js', 'createCapacityPage'],
  dataReports: ['data-reports-ui.js', 'createDataReportsPage'],
  setupPage: ['setup-ui.js', 'createSetupPage'],
  settingsPage: ['settings-ui.js', 'createSettingsPage'],
  archivePage: ['archive-ui.js', 'createArchivePage'],
  dataToolsPage: ['data-tools-ui.js', 'createDataToolsPage'],
  templatesPage: ['templates-ui.js', 'createTemplatesPage'],
  importsPage: ['imports-ui.js', 'createImportsPage'],
  activity: ['activity-ui.js', 'createActivityPage'],
  operationalRuntime: ['operational-runtime.js', 'createOperationalRuntime'],
  fairList: ['fair-list-ui.js', 'createFairListPage'], // runtime-batch-v03929
};
// Módulos de apoio que só carregam à vez (ui-lazy-runtime-v03921).
const LAZY_HELPERS = {
  bulkTable: 'bulk-table.js',
  listTables: 'list-tables.js',
  tableTools: 'table-tools.js',
  logisticsTables: 'logistics-tables.js',
  procurementTables: 'procurement-tables.js',
  procurementOps: 'procurement-ops.js',
  planningTeam: 'planning-team.js',
  capacityPlanning: 'capacity-planning.js',
  staffingPlanning: 'staffing-planning.js',
  workforceQualifications: 'workforce-qualifications.js',
  qualificationForecast: 'qualification-forecast.js',
  dailyUx: 'daily-ux.js',
  workflowPolish: 'workflow-polish.js',
  flowPolish: 'flow-polish.js',
  searchUi: 'search-ui.js',
};
// Nunca no arranque: as páginas e apoios acima + os módulos pesados dos antigos ui-domain-lazy-v03924
// (operational-ui, execution-polish, review-polish) e ui-lifecycle-lazy-v03925 (data-area).
const LAZY_ONLY = [
  ...Object.values(LAZY_PAGES).map(([f]) => `public/modules/${f}`),
  ...Object.values(LAZY_HELPERS).map((f) => `public/modules/${f}`),
  'public/modules/operational-ui.js',
  'public/modules/execution-polish.js',
  'public/modules/review-polish.js',
  'public/modules/data-area.js',
];
// Módulos à vez que não podem puxar estaticamente módulos pesados da ficha (runtime-batch-v03929).
const STATIC_EXCLUSIONS = {
  'public/modules/fair-list-ui.js': ['public/modules/operational-ui.js', 'public/modules/review-polish.js'],
};
// Chamadas à página já carregada que a app tem de fazer: gravar invalida o retrato operacional
// (ui-domain-lazy-v03923, ui-operational-runtime-v03927).
const REQUIRED_LOADED_CALLS = [['operationalRuntime', 'invalidate']];
// loadUiModule com nome que não está no registo — bug conhecido tolerado (hoje nenhum).
const KNOWN_UNKNOWN_MODULES = [];

const errors = [];
const reach = (entry) => {
  const seen = new Set();
  const go = (f) => {
    if (seen.has(f)) return;
    seen.add(f);
    staticImports(root, f).forEach(go);
  };
  go(entry);
  return seen;
};
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const publicFiles = listSourceFiles(root).filter((f) => f.startsWith('public/'));

// 1. Arranque.
const startup = reach(ENTRY);
assert.deepEqual([...startup].sort(), [...STARTUP_MODULES].sort(), 'módulos do arranque mudaram');

// 2. Registo de lazy-ui.js.
const lazyText = read('public/modules/lazy-ui.js');
const registry = new Map(
  [
    ...lazyText.matchAll(
      /([A-Za-z_$][\w$]*)\s*:\s*\(\s*\)\s*=>\s*import\s*\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g,
    ),
  ].map((m) => [m[1], path.posix.normalize(path.posix.join('public/modules', m[2]))]),
);
for (const [key, [file, factory]] of Object.entries(LAZY_PAGES)) {
  const target = registry.get(key);
  if (target !== `public/modules/${file}`)
    errors.push(`lazy-ui.js: ${key} deve carregar ./${file} (tem ${target})`);
  else if (!exportedNames(root, target).has(factory)) errors.push(`${target} não exporta ${factory}`);
  else if (typeof (await import(new URL(`../${target}`, import.meta.url)))[factory] !== 'function')
    errors.push(`${target}: ${factory} não é uma função ao importar`);
}
for (const [key, file] of Object.entries(LAZY_HELPERS))
  if (registry.get(key) !== `public/modules/${file}`)
    errors.push(`lazy-ui.js: ${key} deve carregar ./${file}`);
for (const [key, target] of registry)
  if (!fs.existsSync(path.join(root, target))) errors.push(`lazy-ui.js: ${key} → ${target} não existe`);

// Usos do registo em public/: getUiPage('k','fábrica'), callLoadedUiPage('k', …), loadUiModule('k').
const used = new Set();
const loadedCalls = new Set();
let uiCalls = 0;
for (const rel of publicFiles) {
  const text = read(rel);
  for (const m of text.matchAll(/\bgetUiPage\s*\(\s*'([^']+)'\s*,\s*'([^']+)'/g)) {
    uiCalls++;
    used.add(m[1]);
    const target = registry.get(m[1]);
    if (!target) errors.push(`${rel}: getUiPage('${m[1]}') não está no registo`);
    else if (!exportedNames(root, target).has(m[2])) errors.push(`${rel}: ${target} não exporta ${m[2]}`);
  }
  for (const m of text.matchAll(/\bcallLoadedUiPage\s*\(\s*'([^']+)'\s*,\s*'([^']+)'/g)) {
    uiCalls++;
    loadedCalls.add(`${m[1]}.${m[2]}`);
    if (!registry.has(m[1])) errors.push(`${rel}: callLoadedUiPage('${m[1]}') não está no registo`);
  }
  for (const m of text.matchAll(/\bloadUiModule\s*\(\s*'([^']+)'\s*\)/g)) {
    uiCalls++;
    used.add(m[1]);
    const target = registry.get(m[1]);
    if (!target) {
      if (!KNOWN_UNKNOWN_MODULES.includes(m[1]))
        errors.push(`${rel}: loadUiModule('${m[1]}') não está no registo`);
      continue;
    }
    const exported = exportedNames(root, target);
    for (const name of namesUsedFrom(text, m.index, m.index + m[0].length))
      if (!exported.has(name))
        errors.push(`${rel}: loadUiModule('${m[1]}') usa ${name}, que ${target} não exporta`);
  }
}
for (const key of Object.keys(LAZY_PAGES))
  if (!used.has(key)) errors.push(`a app já não carrega a página ${key} (getUiPage/loadUiModule)`);
for (const [key, method] of REQUIRED_LOADED_CALLS)
  if (!loadedCalls.has(`${key}.${method}`))
    errors.push(`a app já não chama callLoadedUiPage('${key}', '${method}')`);
for (const key of KNOWN_UNKNOWN_MODULES)
  if (registry.has(key)) errors.push(`${key} já está no registo — retira-o de KNOWN_UNKNOWN_MODULES`);

// 3. Imports dinâmicos.
let dynamicCount = 0;
for (const rel of publicFiles) {
  for (const d of dynamicImports(root, rel)) {
    dynamicCount++;
    if (!fs.existsSync(path.join(root, d.target))) {
      errors.push(`${rel}: import('${d.spec}') → ${d.target} não existe`);
      continue;
    }
    const exported = exportedNames(root, d.target);
    for (const name of d.names)
      if (!exported.has(name))
        errors.push(`${rel}: import('${d.spec}') usa ${name}, que ${d.target} não exporta`);
  }
}

// 4. Só à vez.
for (const rel of LAZY_ONLY) if (startup.has(rel)) errors.push(`${rel} voltou ao arranque (import estático)`);
for (const [from, banned] of Object.entries(STATIC_EXCLUSIONS)) {
  const graph = reach(from);
  for (const rel of banned) if (graph.has(rel)) errors.push(`${from} passou a importar estaticamente ${rel}`);
}

if (errors.length) {
  console.error(`lazy-boundaries-smoke: ${errors.length} problema(s)\n${errors.join('\n')}`);
  process.exit(1);
}
console.log(
  'PASS',
  JSON.stringify({
    startup: startup.size,
    registry: registry.size,
    uiCalls,
    dynamicImports: dynamicCount,
    lazyOnly: LAZY_ONLY.length,
  }),
);
