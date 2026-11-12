import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const app=fs.readFileSync(path.join(root,'public','app.js'),'utf8');
const lazy=fs.readFileSync(path.join(root,'public','modules','lazy-ui.js'),'utf8');
const activity=fs.readFileSync(path.join(root,'public','modules','activity-ui.js'),'utf8');
const index=fs.readFileSync(path.join(root,'public','index.html'),'utf8');
const bundle=fs.readFileSync(path.join(root,'public','styles.bundle.css'),'utf8');
const baseline=JSON.parse(fs.readFileSync(path.join(root,'tests','PERF-BASELINE-v0.39.21.json'),'utf8'));

const heavy=[
  'bulk-table.js','list-tables.js','table-tools.js','logistics-tables.js','procurement-tables.js','procurement-ops.js',
  'planning-team.js','capacity-planning.js','staffing-planning.js','workforce-qualifications.js','qualification-forecast.js',
  'daily-ux.js','workflow-polish.js','flow-polish.js','search-ui.js'
];
for(const name of heavy)assert.ok(!app.includes(`from './modules/${name}'`),`heavy module still statically imported: ${name}`);
for(const key of ['bulkTable','listTables','tableTools','logisticsTables','procurementTables','procurementOps','planningTeam','capacityPlanning','staffingPlanning','workforceQualifications','qualificationForecast','dailyUx','workflowPolish','flowPolish','searchUi','activity'])assert.ok(lazy.includes(`${key}:()=>import(`),`lazy loader missing ${key}`);
assert.ok(app.includes("loadUiModule('activity')")||app.includes("getUiPage('activity'"),'activity route not lazy');
assert.ok(activity.includes('export function createActivityPage'),'activity page not extracted');
assert.ok(app.includes('automationBadgeCache')&&app.includes('<15000'),'automation badge cache missing');
assert.ok(app.includes('appConfigCache')&&app.includes('<30000'),'app config cache missing');

const stylesheetLinks=[...index.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map(x=>x[1]);
assert.deepEqual(stylesheetLinks,['/styles.bundle.css'],'runtime should request one stylesheet bundle');
for(const marker of ['source: /styles/capacity-planning.css','source: /styles/search-ui.css','.view-error','.capacity-'])assert.ok(bundle.includes(marker),`bundle missing ${marker}`);

const staticImports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]);
const staticBytes=staticImports.reduce((n,rel)=>{if(!rel.startsWith('./'))return n;const p=path.join(root,'public',rel.slice(2));return n+(fs.existsSync(p)?fs.statSync(p).size:0)},0);
assert.ok(staticImports.length<baseline.static_imports,`static imports not reduced: ${staticImports.length}`);
assert.ok(staticBytes<baseline.static_module_bytes,`static module bytes not reduced: ${staticBytes}`);
console.log('PASS',JSON.stringify({staticImports:staticImports.length,staticBytes,baselineImports:baseline.static_imports,baselineBytes:baseline.static_module_bytes,stylesheetLinks:stylesheetLinks.length,activityExtracted:true}));
