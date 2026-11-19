// Ligação do CSS (teste de estrutura; lê public/ — está em SOURCE_READERS do no-source-text-tests-smoke):
// 1. o index.html pede uma só folha de estilo, /styles.bundle.css;
// 2. o bundle está em dia: cada bloco "source: /x.css" é igual ao ficheiro x.css (tools/build-css-bundle.mjs);
// 3. as folhas de cada área estão no bundle e têm os seletores de que os ecrãs dependem.
// Substitui as verificações de CSS dos antigos ui-*-v039xx, ui-experience-v03935, ui-foundation-v040,
// fair-corrections-v0401, review-fixes-v048 e review-round2-v049. O CSS não é código formatado nem partido
// na v0.60; o que estes seletores fazem no ecrã é coberto pelo screens-sweep (e2e).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, 'public', rel), 'utf8');
const index = read('index.html');
const bundle = read('styles.bundle.css');
const errors = [];

const links = [...index.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map((m) => m[1]);
if (JSON.stringify(links) !== JSON.stringify(['/styles.bundle.css']))
  errors.push(`index.html deve pedir só /styles.bundle.css (pede ${JSON.stringify(links)})`);

const chunks = new Map();
const parts = bundle.split(/\n\/\* source: (\/[^ ]+) \*\/\n/);
for (let i = 1; i < parts.length; i += 2) chunks.set(parts[i], parts[i + 1].replace(/\n+$/, ''));
for (const [src, text] of chunks) {
  const file = path.join(root, 'public', src);
  if (!fs.existsSync(file)) errors.push(`bundle: ${src} não existe`);
  else if (fs.readFileSync(file, 'utf8').trimEnd() !== text)
    errors.push(`bundle desatualizado: ${src} (corre node tools/build-css-bundle.mjs)`);
}

// Folha → seletores/regras de que os ecrãs dependem (texto exato da folha).
const REQUIRED = {
  '/styles.css': [
    '.empty{',
    '.form label:has(input[required],select[required],textarea[required])::after', // ui-experience-v03935
    '.modal-box>.modal-head',
    '.toolbar,.bulk-toolbar,.capacity-toolbar,.qualification-matrix-toolbar',
    '@media(prefers-contrast:more)',
    '@media(forced-colors:active)',
    '[aria-selected="true"]',
    '.skip-link{', // ui-foundation-v040
    '--sl-readable-xs:9.5px',
    'body.density-compact .row',
    '[data-page="today"] .today-operational-headline',
    '.fair-ops-metric span',
    '.settings-note{',
    '@media(prefers-reduced-motion:reduce)',
    '.fair-phase-row', // fair-corrections-v0401
    '--surface:#ffffff', // ui-search-v03920
    '--border:#e2e8f0',
    '--good-soft:#ecfdf5',
    '--danger:#b91c1c',
  ],
  '/styles/bulk-table.css': [
    'fair-list-row.has-select',
    'project-row.has-select',
    'worker-row.has-select',
    '.bulk-action-bar',
  ],
  '/styles/table-tools.css': [
    '.table-tools', // ui-table-tools-v0395
    '.table-columns',
    '.finance-table-card',
    '@media(max-width:1250px)',
    '.supplier-row.configurable', // ui-table-tools-v0396
    '.procurement-row.configurable',
    '.invoice-row.configurable',
    '.table-export-tools', // ui-procurement-v0397
    '.toolbar.procurement-filters',
    '.filter-count',
  ],
  '/styles/planning-team.css': [
    '.planning-summary',
    '.team-coverage-grid',
    '.team-toolbar',
    '.plan-list-row',
  ],
  '/styles/capacity-planning.css': [
    '.capacity-forecast-kpis',
    '.capacity-month-forecast',
    '.capacity-predictive-grid',
    '.capacity-risk-list',
    '.capacity-cell.overload',
  ],
  '/styles/staffing-planning.css': [
    '.staffing-editor',
    '.staffing-summary',
    '.staffing-role',
    '.capacity-role-gaps',
  ],
  '/styles/workforce-qualifications.css': [],
  '/styles/qualification-forecast.css': [
    '.capacity-tabs',
    '.qualification-forecast-kpis',
    '.qualification-matrix',
    '.qualification-scarcity-list',
    '.qual-cell.expired',
  ],
  '/styles/daily-ux.css': ['.fair-ops-bar', '.planning-focus', '.global-result.keyboard-active'],
  '/styles/workflow-polish.css': [
    '.quick-status',
    '.kpi-action',
    '.fair-command-clear',
    '.fair-context-strip',
  ],
  '/styles/execution-polish.css': [
    '.execution-focus',
    '.finance-attention',
    '.today-secondary-shell',
    '.fair-linked-actions',
  ],
  '/styles/flow-polish.css': [
    '.today-kpi-action',
    '.fair-review-nav',
    '.filtered-summary',
    '.filter-context',
  ],
  '/styles/review-polish.css': ['.fair-setup-queue', '.planning-filter-context', '.today-fair-summary'],
  '/styles/search-ui.css': ['.fair-more-menu{position:absolute'], // review-round2-v049
};
// Regras do bundle (review-fixes-v048: cabeçalho e ficha cabem em portáteis).
const BUNDLE_RULES = [
  '.header-title{flex:0 1 auto;min-width:0}',
  '.header-actions .btn-label{display:none}',
  '.fair-detail-head{flex-wrap:wrap}',
  '.card-head>h4{flex:0 0 auto;white-space:nowrap}',
  '.row-actions>.btn{flex-shrink:0;white-space:nowrap}',
  '.view-error', // ui-lazy-runtime-v03921
  '.capacity-',
];

let selectors = 0;
for (const [key, list] of Object.entries(REQUIRED)) {
  const src = key;
  if (!chunks.has(src)) {
    errors.push(`${src} não está no bundle`);
    continue;
  }
  for (const sel of list) {
    selectors++;
    if (!chunks.get(src).includes(sel)) errors.push(`${src}: falta ${sel}`);
  }
}
for (const rule of BUNDLE_RULES) {
  selectors++;
  if (!bundle.includes(rule)) errors.push(`bundle: falta ${rule}`);
}

if (errors.length) {
  console.error(`css-bundle-smoke: ${errors.length} problema(s)\n${errors.join('\n')}`);
  process.exit(1);
}
console.log('PASS', JSON.stringify({ sources: chunks.size, selectors }));
