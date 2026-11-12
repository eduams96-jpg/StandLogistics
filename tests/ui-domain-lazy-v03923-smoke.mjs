import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createFairProjectPage} from '../public/modules/fair-project-ui.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const appPath=path.join(root,'public','app.js');
const lazyPath=path.join(root,'public','modules','lazy-ui.js');
const app=fs.readFileSync(appPath,'utf8');
const lazy=fs.readFileSync(lazyPath,'utf8');
const operational=fs.readFileSync(path.join(root,'public','modules','operational-runtime.js'),'utf8');
const domains={
  fairProjects:['fair-project-ui.js','createFairProjectPage'],
  planningTeamPage:['planning-team-ui.js','createPlanningTeamPage'],
  bulkOperations:['bulk-operations-ui.js','createBulkOperationsPage']
};
for(const [key,[file,factory]] of Object.entries(domains)){
  assert.ok(lazy.includes(`${key}:()=>import('./${file}')`),`lazy loader missing ${key}`);
  assert.ok(app.includes(`loadUiModule('${key}')`)||app.includes(`getUiPage('${key}'`),`app does not lazy-load ${key}`);
  const modulePath=path.join(root,'public','modules',file);
  const source=fs.readFileSync(modulePath,'utf8');
  assert.ok(source.includes(`export function ${factory}`),`${file} missing ${factory}`);
  const imported=await import(pathToFileURL(modulePath).href);
  assert.equal(typeof imported[factory],'function',`${factory} is not importable`);
}
assert.ok(lazy.includes("operationalRuntime:()=>import('./operational-runtime.js')"),'operational runtime is not lazy');
assert.ok(operational.includes('SNAPSHOT_TTL=30000')&&operational.includes('const peekOpsData=(maxAge=SNAPSHOT_TTL)'), 'operational cache TTL missing');
assert.ok(operational.includes('let at=0,data=null,promise=null'), 'operational data cache missing');
assert.ok(app.includes("callLoadedUiPage('operationalRuntime','invalidate')"),'operational cache invalidation missing');

const cached={
  fairs:[{id:'f1',name:'Expo'}],projects:[{id:'p1',fairId:'f1'}],workers:[{id:'w1'}],team:[{id:'t1',fairId:'f1',workerId:'w1'}],
  travels:[{id:'tr1',fairId:'f1'}],stays:[{id:'a1',fairId:'f1'}],trucks:[{id:'tk1',fairId:'f1'}],tasks:[{id:'ta1',fairId:'f1'}],
  requirements:[{id:'r1',fairId:'f1'}],budgets:[{id:'b1',fairId:'f1'}],costs:[{id:'c1',fairId:'f1'}],documents:[{id:'d1',workerId:'w1'}],availability:[],alertState:[]
};
const recordCalls=[],apiCalls=[];
const page=createFairProjectPage({
  peekOpsData:()=>cached,
  records:async(type,filters)=>{recordCalls.push([type,filters]);return[]},
  entityFiles:async()=>[],
  api:async path=>{apiCalls.push(path);return {mode:'ops',fair:cached.fairs[0],suppliers:[],contact:[],occurrence:[],rfq:[],invoice:[],fair_doc_rule:[],files:[]}}
});
const fairData=await page.fairData('f1');
assert.equal(fairData.fair.name,'Expo');
assert.equal(fairData.project.length,1);assert.equal(fairData.fair_team.length,1);assert.equal(fairData.travel.length,1);assert.equal(fairData.cost.length,1);
assert.deepEqual(recordCalls,[]);assert.deepEqual(apiCalls,['/fairs/f1/workspace?base=ops']);

const appBytes=fs.statSync(appPath).size;
assert.ok(appBytes<180000,`app.js grew beyond v0.39.23 budget: ${appBytes}`);
const staticImports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]);
assert.ok(staticImports.length<=7,`initial static import budget regressed: ${staticImports.length}`);
console.log('PASS',JSON.stringify({domains:Object.keys(domains).length,appBytes,staticImports:staticImports.length,warmFairRecordRequests:recordCalls.length,warmFairWorkspaceRequests:apiCalls.length}));
