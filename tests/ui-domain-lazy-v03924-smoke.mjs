import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const appPath=path.join(root,'public','app.js');
const lazyPath=path.join(root,'public','modules','lazy-ui.js');
const app=fs.readFileSync(appPath,'utf8');
const lazy=fs.readFileSync(lazyPath,'utf8');
const domains={today:['today-ui.js','createTodayPage'],capacityPage:['capacity-ui.js','createCapacityPage']};
for(const [key,[file,factory]] of Object.entries(domains)){
  assert.ok(lazy.includes(`${key}:()=>import('./${file}')`),`lazy loader missing ${key}`);
  assert.ok(app.includes(`loadUiModule('${key}')`)||app.includes(`getUiPage('${key}'`),`app does not lazy-load ${key}`);
  const modulePath=path.join(root,'public','modules',file),source=fs.readFileSync(modulePath,'utf8');
  assert.ok(source.includes(`export function ${factory}`),`${file} missing ${factory}`);
  const imported=await import(pathToFileURL(modulePath).href);assert.equal(typeof imported[factory],'function');
}
for(const heavy of ['./modules/operational-ui.js','./modules/execution-polish.js','./modules/review-polish.js'])assert.ok(!app.includes(`from '${heavy}'`),`heavy startup import returned: ${heavy}`);
const today=fs.readFileSync(path.join(root,'public','modules','today-ui.js'),'utf8');
assert.ok(today.includes("secondary?.addEventListener('toggle',hydrateSecondary"),'secondary Today hydration is not deferred');
assert.ok(today.indexOf("const hydrateSecondary=async()=>")<today.indexOf("api('/audit?limit=30',opt)"),'audit is requested before deferred hydration');
assert.ok(today.includes('setAutomationBadgeData({summary})'),'Today does not seed automation badge cache');
const refreshHeader=app.slice(app.indexOf('function refreshHeaderPrefs()'),app.indexOf('const automationBadgeCache'));
assert.ok(!refreshHeader.includes('applyDensity()'),'density is still re-applied on every navigation');
const appBytes=fs.statSync(appPath).size;assert.ok(appBytes<155000,`app.js grew beyond v0.39.24 budget: ${appBytes}`);
const staticImports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]);assert.ok(staticImports.length<=4,`static import budget regressed: ${staticImports.length}`);
const staticBytes=staticImports.reduce((n,ref)=>n+fs.statSync(path.resolve(path.dirname(appPath),ref)).size,0);
console.log('PASS',JSON.stringify({domains:Object.keys(domains).length,appBytes,staticImports:staticImports.length,staticBytes,deferredTodayContext:true,badgeRequestReuse:true}));
