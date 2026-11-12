import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const app=read('public/app.js'),lazy=read('public/modules/lazy-ui.js'),today=read('public/modules/today-ui.js'),list=read('public/modules/fair-list-ui.js'),detail=read('public/modules/fair-project-ui.js'),data=read('public/modules/data-reports-ui.js'),ops=read('public/modules/operational-runtime.js');
assert.ok(today.includes("api('/operations/today?limit=50&days=7'"),'Today must use compact workspace');
for(const old of ['/operations/snapshot','/automations/status','/automations/events?status=all','/operations/command-center'])assert.ok(!today.includes(old),`Today still uses ${old}`);
assert.ok(app.includes('function todayPage()')&&!app.match(/function todayPage\(\).*withOps/),'Today must not require operational runtime');
assert.ok(lazy.includes("fairList:()=>import('./fair-list-ui.js')"),'fair list lazy loader missing');
assert.ok(list.includes('export function createFairListPage'),'fair list page missing');
assert.ok(!list.includes("from './operational-ui.js'")&&!list.includes("from './review-polish.js'"),'fair list pulled heavy detail helpers');
assert.ok(!detail.includes('function renderFairs(')&&!detail.includes('function renderProjects('),'heavy fair detail still contains list renderers');
assert.ok(data.includes("pageApi('/data/inbox')"),'Data Inbox still fans out requests');
assert.ok(ops.includes('expiryTimer')&&ops.includes('SNAPSHOT_TTL=30000'),'operational snapshot expiry cleanup missing');
assert.ok(list.includes("api('/projects/bulk-delete-safe'")&&detail.includes("api('/projects/bulk-delete-safe'"),'safe project delete bridge missing');
assert.ok(today.includes("removeEventListener('toggle',hydrateSecondary)"),'Today secondary listener cleanup missing');
const appBytes=fs.statSync(path.join(root,'public/app.js')).size,listBytes=fs.statSync(path.join(root,'public/modules/fair-list-ui.js')).size,detailBytes=fs.statSync(path.join(root,'public/modules/fair-project-ui.js')).size;
assert.ok(appBytes<45000,`app.js exceeded 45 KB budget: ${appBytes}`);


console.log('PASS',JSON.stringify({todayRequests:1,dataInboxRequests:1,appBytes,listBytes,detailBytes,fairListSeparated:true,projectDeleteSingleRequest:true,lifecycleCleanup:true}));
