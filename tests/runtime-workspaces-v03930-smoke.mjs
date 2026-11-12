import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const app=read('public/app.js');
const pages={
 workers:['public/modules/worker-ui.js','/ui/workspace/workers'],
 suppliers:['public/modules/supplier-ui.js','/ui/workspace/suppliers'],
 capacity:['public/modules/capacity-ui.js','/ui/workspace/capacity'],
 finance:['public/modules/finance-ui.js','/ui/workspace/finance'],
 travel:['public/modules/travel-ui.js','/ui/workspace/travel'],
 documents:['public/modules/documents-ui.js','/ui/workspace/documents'],
 templates:['public/modules/templates-ui.js','/ui/workspace/templates'],
 communications:['public/modules/communications-ui.js','/ui/workspace/communications'],
 setup:['public/modules/setup-ui.js','/ui/workspace/setup']
};
for(const [name,[file,endpoint]] of Object.entries(pages)){
  const src=read(file);
  assert.ok(src.includes(endpoint),`${name}: consolidated workspace missing`);
  assert.ok(src.includes('scope?.signal'),`${name}: AbortSignal missing`);
  assert.ok(src.includes('scope.active()')||src.includes('pageActive()'),`${name}: stale-render guard missing`);
}
const worker=read('public/modules/worker-ui.js'),supplier=read('public/modules/supplier-ui.js');
assert.ok(worker.includes("/ui/workspace/workers/'+encodeURIComponent(id)"),'worker profile workspace missing');
assert.ok(supplier.includes("/ui/workspace/suppliers/'+encodeURIComponent(id)"),'supplier profile workspace missing');
const setup=read('public/modules/setup-ui.js'),settings=read('public/modules/settings-ui.js');
for(const [name,src] of [['setup',setup],['settings',settings]]){
  assert.ok(src.includes('scope.onCleanup?.'),`${name}: page scope cleanup missing`);
  assert.ok(src.includes('dispose(){activeScope=null'),`${name}: dispose lifecycle missing`);
}
for(const fn of ['renderWorkers','renderSuppliers','renderCapacity','renderFinance','renderTravel','renderDocuments','renderTemplates','renderCommunications']){
  assert.ok(app.includes(`async function ${fn}(scope=activePageScope)`),`${fn}: app wrapper does not pass page scope`);
}
const ws=read('app/workspaces.mjs');
assert.ok(ws.includes("SELECT type,count(*) n FROM records"),'setup must count records in SQL instead of loading full rows');
assert.ok(ws.includes('workerProfileWorkspace')&&ws.includes('supplierProfileWorkspace'),'profile workspaces missing');
const appBytes=fs.statSync(path.join(root,'public/app.js')).size;
const staticImports=[...app.matchAll(/^import .*? from ['\"](.+?)['\"];$/gm)].map(x=>x[1]);
const staticBytes=staticImports.reduce((n,ref)=>n+fs.statSync(path.resolve(path.join(root,'public'),ref)).size,0);
assert.ok(appBytes<43000,`app.js exceeded 43 KB budget: ${appBytes}`);
assert.ok(appBytes+staticBytes<51000,`initial JS graph exceeded 51 KB budget: ${appBytes+staticBytes}`);
console.log('PASS',JSON.stringify({workspacePages:Object.keys(pages).length,profiles:2,lifecyclePages:2,appBytes,staticImports:staticImports.length,initialJsBytes:appBytes+staticBytes}));
