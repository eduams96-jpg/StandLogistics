import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const app=read('public/app.js'),server=read('app/server.mjs'),settings=read('public/modules/settings-ui.js'),fair=read('public/modules/fair-project-ui.js'),files=read('public/modules/data-tools-ui.js'),perf=read('public/modules/ui-performance.js');
assert.ok(app.includes('const jsonLocalCache=new Map()')&&app.includes('jsonLocalCache.has(key)'),'localStorage JSON read-through cache missing');
assert.ok(app.includes("import('./modules/ui-performance.js').then(m=>m.recordUi(`page:${page}`"),'page render timing must stay lazy');
assert.ok(perf.includes('export function recordUi'),'UI performance recorder missing');
assert.ok(settings.includes("/ui/workspace/settings")&&!settings.includes("readApi('/network')"),'settings must use one consolidated workspace');
assert.ok(server.includes("p==='/api/ui/workspace/settings'"),'settings workspace endpoint missing');
assert.ok(server.includes("/download-ticket")&&server.includes("p==='/api/attachments/download'"),'single attachment download tickets missing');
assert.ok(!app.includes('await r.blob()'),'authenticated attachment download must not buffer a Blob in renderer');
assert.ok(fair.includes('validDocs=new Set()'),'fair document readiness index missing');
assert.ok(fair.includes("root.addEventListener('click',clickSafe)")&&fair.includes("root.addEventListener('change',changeSafe)"),'fair detail event delegation missing');
assert.ok(fair.includes("json:{state,completedAt:"),'inline point status must PATCH only changed fields');
assert.ok(files.includes("createRenderWindow({size:100")&&files.includes("perfLabel:'files:table'"),'file center progressive rendering missing');
assert.ok(files.includes('indexedItems=items.map(a=>withSearch')&&files.includes('searchMatch(a,q)'),'file search index missing');
assert.ok(files.includes("fileRows.addEventListener('click'")&&files.includes("fileRows.addEventListener('change'"),'file center event delegation missing');
const appBytes=fs.statSync(path.join(root,'public/app.js')).size,staticImports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]),initialJsBytes=appBytes+staticImports.reduce((n,ref)=>n+fs.statSync(path.resolve(path.join(root,'public'),ref)).size,0);

console.log('PASS',JSON.stringify({settingsRequests:1,streamDownload:true,fairDelegation:true,fileWindow:100,localJsonCache:true,appBytes,initialJsBytes}));
