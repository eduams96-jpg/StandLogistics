import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createPageLifecycle} from '../public/modules/runtime-polish.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const appPath=path.join(root,'public','app.js');
const app=fs.readFileSync(appPath,'utf8');
const lazy=fs.readFileSync(path.join(root,'public','modules','lazy-ui.js'),'utf8');
const domains={
  dataReports:['data-reports-ui.js','createDataReportsPage'],
  setupPage:['setup-ui.js','createSetupPage'],
  settingsPage:['settings-ui.js','createSettingsPage']
};
for(const [key,[file,factory]] of Object.entries(domains)){
  assert.ok(lazy.includes(`${key}:()=>import('./${file}')`),`lazy loader missing ${key}`);
  assert.ok(app.includes(`loadUiModule('${key}')`)||app.includes(`getUiPage('${key}'`),`app does not lazy-load ${key}`);
  const modulePath=path.join(root,'public','modules',file),source=fs.readFileSync(modulePath,'utf8');
  assert.ok(source.includes(`export function ${factory}`),`${file} missing ${factory}`);
  const imported=await import(pathToFileURL(modulePath).href);assert.equal(typeof imported[factory],'function');
}
assert.ok(!app.includes("from './modules/data-area.js'"),'data-area returned to startup graph');
assert.ok(app.includes('pageLifecycle.begin(page)'),'navigation lifecycle missing');
assert.ok(app.includes("e?.name==='AbortError'||!scope.active()"),'stale navigation guard missing');
assert.ok(app.includes('closeModal(false);current=page'),'navigation should close stale modal state');
assert.ok(app.includes("method==='GET'&&opt.json===undefined&&!opt.body&&!opt.signal"),'abortable GETs should bypass shared inflight pool');
const data=fs.readFileSync(path.join(root,'public','modules','data-reports-ui.js'),'utf8');
const settings=fs.readFileSync(path.join(root,'public','modules','settings-ui.js'),'utf8');
assert.ok(data.includes('activeScope?.signal')&&data.includes('pageActive()'),'data/reports lifecycle guard missing');
assert.ok(settings.includes('activeScope?.signal')&&settings.includes('pageActive()'),'settings lifecycle guard missing');
assert.ok(settings.includes('id="openSetupConfig"'),'settings lost base configuration entrypoint');
const lifecycle=createPageLifecycle();let cleaned=0;
const a=lifecycle.begin('one');a.onCleanup(()=>cleaned++);assert.equal(a.active(),true);assert.equal(a.signal.aborted,false);
const b=lifecycle.begin('two');assert.equal(cleaned,1);assert.equal(a.active(),false);assert.equal(a.signal.aborted,true);assert.equal(b.active(),true);
lifecycle.dispose();assert.equal(b.active(),false);assert.equal(b.signal.aborted,true);
const appBytes=fs.statSync(appPath).size;assert.ok(appBytes<115000,`app.js grew beyond v0.39.25 budget: ${appBytes}`);
const staticImports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]);assert.ok(staticImports.length<=3,`static import budget regressed: ${staticImports.length}`);
const staticBytes=staticImports.reduce((n,ref)=>n+fs.statSync(path.resolve(path.dirname(appPath),ref)).size,0);
console.log('PASS',JSON.stringify({domains:Object.keys(domains).length,appBytes,staticImports:staticImports.length,staticBytes,lifecycleCleanup:true,abortableReads:true}));
