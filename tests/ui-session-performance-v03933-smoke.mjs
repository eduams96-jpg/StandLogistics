import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {normalizeSearch,withSearch} from '../public/modules/search-index.js';
import {createRenderWindow} from '../public/modules/render-window.js';
import {measureUi,resetUiPerf,uiPerfSnapshot,uiPerfBudget} from '../public/modules/ui-performance.js';
const root=path.resolve(import.meta.dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
assert.equal(normalizeSearch('  ÉVORA  MontÁgem '),'evora montagem');const row=withSearch({id:1},'São João','Eletricista',['Alturas']);assert.ok(row._search.includes('sao joao')&&row._search.includes('alturas'));
resetUiPerf();for(let i=0;i<100;i++)measureUi('budget:table',()=>i,{rows:80});assert.equal(uiPerfSnapshot().length,80);assert.equal(uiPerfBudget('budget:table',{warn:1000}).state,'ok');
resetUiPerf();for(let i=0;i<4;i++)globalThis.__STAND_UI_PERF__.push({label:'adaptive:test',ms:40,at:Date.now()});const slow=createRenderWindow({size:80,step:80,perfLabel:'adaptive:test'});slow.slice(Array(500),'a');assert.ok(slow.size<80&&slow.size>=40,`slow render did not reduce window: ${slow.size}`);
resetUiPerf();for(let i=0;i<4;i++)globalThis.__STAND_UI_PERF__.push({label:'adaptive:test',ms:4,at:Date.now()});const fast=createRenderWindow({size:80,step:80,perfLabel:'adaptive:test'});fast.slice(Array(500),'a');assert.ok(fast.size>80&&fast.size<=160,`fast render did not grow window: ${fast.size}`);
const app=read('public/app.js'),server=read('app/server.mjs'),ws=read('app/workspaces.mjs'),finance=read('public/modules/finance-ui.js');
assert.ok(app.includes('entityCacheKey(path)')&&app.includes("recordCache.set(eKey"),'entity cache missing');assert.ok(app.includes('RECORD_CACHE_MAX=24'),'cache budget missing');
assert.ok(server.includes("p==='/api/attachments/raw'")&&server.includes('receiveRawAttachment'),'stream upload endpoint missing');assert.ok(app.includes("import('./modules/attachment-upload.js')"),'attachment uploader must stay lazy');
assert.ok(ws.includes('w.nextFair=')&&ws.includes('return {workers};'),'worker workspace should precompute next fair without returning team/fairs');
for(const f of ['worker-ui.js','supplier-ui.js','fair-list-ui.js','travel-ui.js','documents-ui.js','finance-ui.js','procurement-ui.js'])assert.ok(read('public/modules/'+f).includes("./search-index.js"),`${f}: search index missing`);
assert.ok(finance.includes('refreshOverallKpis')&&finance.includes("costState.sortKey==='stage'"),'finance incremental status patch missing');
const appBytes=fs.statSync(path.join(root,'public/app.js')).size,staticImports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]),initialJsBytes=appBytes+staticImports.reduce((n,ref)=>n+fs.statSync(path.resolve(path.join(root,'public'),ref)).size,0);

console.log('PASS',JSON.stringify({searchIndex:true,perfStore:80,adaptive:{slow:slow.size,fast:fast.size},recordCacheMax:24,streamUpload:true,workerWorkspaceSlim:true,appBytes,initialJsBytes}));
