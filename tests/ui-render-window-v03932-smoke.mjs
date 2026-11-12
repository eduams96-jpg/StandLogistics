import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {createRenderWindow} from '../public/modules/render-window.js';
import {measureUi,uiPerfSnapshot} from '../public/modules/ui-performance.js';
const root=path.resolve(import.meta.dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const rw=createRenderWindow({size:80,step:80}),rows=Array.from({length:1000},(_,i)=>({id:i}));
assert.equal(rw.slice(rows,'a').length,80);const rootEl={};rw.bind(rootEl,1000,()=>{});rootEl.onclick({target:{closest:sel=>sel==='[data-window-more]'?{}:null}});assert.equal(rw.slice(rows,'a').length,160);assert.equal(rw.slice(rows,'b').length,80);assert.ok(rw.controlsHtml(1000,{label:'linhas'}).includes('80</b> de 1000'));
const v=measureUi('test:render',()=>42,{rows:80,total:1000});assert.equal(v,42);assert.ok(uiPerfSnapshot().some(x=>x.label==='test:render'&&x.total===1000));
const files=['public/modules/worker-ui.js','public/modules/supplier-ui.js','public/modules/fair-list-ui.js','public/modules/travel-ui.js','public/modules/documents-ui.js','public/modules/finance-ui.js'];
for(const f of files){const s=read(f);assert.ok(s.includes('createRenderWindow'),`${f}: progressive render missing`);assert.ok(s.includes('measureUi('),`${f}: render instrumentation missing`);assert.ok(s.includes('exportHtml:'),`${f}: full export path missing`)}
const tableTools=read('public/modules/table-tools.js');assert.ok(tableTools.includes('exportHtml=null'));assert.ok(tableTools.includes("document.createElement('div')"));
const app=read('public/app.js');assert.ok(app.includes('while(uiPageInstances.size>6)'),'lazy page LRU should cap at 6');
const workers=read('public/modules/worker-ui.js'),docs=read('public/modules/documents-ui.js'),proc=read('public/modules/procurement-ui.js'),finance=read('public/modules/finance-ui.js');
assert.ok(workers.includes('_next:w.nextFair||null'));assert.ok(!workers.includes('teamByWorker=new Map()'));assert.ok(!workers.includes('team.filter(t=>String(t.workerId)===String(w.id))'));
assert.ok(docs.includes('workerMap=new Map('));assert.ok(!docs.includes("ws.find(x=>String(x.id)===String(d.workerId))"));
assert.ok(proc.includes("root.onclick=e=>"));assert.ok(proc.includes("table.onchange=async e=>"));assert.ok(!proc.includes("$$('[data-quick-rfq-status]').forEach"));assert.ok(!proc.includes("$$('[data-quick-invoice-status]').forEach"));
assert.ok(finance.includes("costTableEl.onchange=async e=>"));assert.ok(!finance.includes("$$('[data-quick-cost-status]').forEach"));
const appBytes=fs.statSync(path.join(root,'public/app.js')).size,staticImports=[...app.matchAll(/^import .*? from ['\"](.+?)['\"];$/gm)].map(x=>x[1]),initialJsBytes=appBytes+staticImports.reduce((n,ref)=>n+fs.statSync(path.resolve(path.join(root,'public'),ref)).size,0);
assert.ok(appBytes<43000,`app.js exceeded 43 KB: ${appBytes}`);assert.ok(initialJsBytes<51000,`initial JS exceeded 51 KB: ${initialJsBytes}`);
console.log('PASS',JSON.stringify({initialRows:80,lruPages:6,windowedPages:6,appBytes,initialJsBytes}));
