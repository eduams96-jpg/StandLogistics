import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createOperationalRuntime,fairBounds,travelStatusNormalized,accommodationRoomStats} from '../public/modules/operational-runtime.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const appPath=path.join(root,'public','app.js');
const app=fs.readFileSync(appPath,'utf8');
const lazy=fs.readFileSync(path.join(root,'public','modules','lazy-ui.js'),'utf8');
const runtimeSource=fs.readFileSync(path.join(root,'public','modules','operational-runtime.js'),'utf8');

assert.ok(lazy.includes("operationalRuntime:()=>import('./operational-runtime.js')"),'operational runtime loader missing');
assert.ok(app.includes("getUiPage('operationalRuntime','createOperationalRuntime'"),'operational runtime bridge missing');
assert.ok(!app.includes('function fairBounds('),'operational helpers leaked back into app.js');
assert.ok(!app.includes('function planningConflicts('),'planning engine leaked back into app.js');
assert.ok(!app.includes('function collectAlerts('),'dead legacy alert collector still present');
assert.ok(app.includes('RECORD_CACHE_TTL=10000'),'bounded record cache TTL missing');
assert.ok(app.includes('RECORD_CACHE_MAX=24'),'bounded record cache size missing');
assert.ok(app.includes("callLoadedUiPage('operationalRuntime','invalidate')"),'write invalidation bridge missing');
assert.ok(runtimeSource.includes('dispose:invalidate'),'operational cache is not disposable');

const types=[];
const runtime=createOperationalRuntime({records:async(type)=>{types.push(type);return [{id:type}]}});
const first=await runtime.loadOpsData();
const second=await runtime.loadOpsData();
assert.equal(types.length,14,'warm operational snapshot should not refetch records');
assert.equal(first,second,'warm operational snapshot should be reused');
assert.equal(runtime.peekOpsData(),first,'peek should reuse warm snapshot');
runtime.invalidate();
await runtime.loadOpsData();
assert.equal(types.length,28,'invalidated operational snapshot should refetch');
runtime.dispose();
assert.equal(runtime.peekOpsData(),null,'dispose should release operational snapshot');

assert.deepEqual(fairBounds({buildStart:'2026-01-01',eventEnd:'2026-01-04'}),{start:'2026-01-01',end:'2026-01-04'});
assert.equal(travelStatusNormalized('Confirmada / Emitida'),'Emitida');
assert.deepEqual(accommodationRoomStats({rooms:[{type:'TWIN',workerIds:['w1']},{type:'SINGLE',workerIds:['w2']}]}),{rooms:[{id:'room_1',type:'TWIN',label:'Quarto 1',workerIds:['w1']},{id:'room_2',type:'SINGLE',label:'Quarto 2',workerIds:['w2']}],assigned:['w1','w2'],capacity:3,people:['w1','w2'],unassigned:[],free:1});

const appBytes=fs.statSync(appPath).size;
const staticImports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]);
const staticBytes=staticImports.reduce((n,ref)=>n+fs.statSync(path.resolve(path.dirname(appPath),ref)).size,0);
assert.ok(appBytes<43000,`app.js grew beyond v0.39.27 budget: ${appBytes}`);
assert.ok(appBytes+staticBytes<51000,`initial JS graph grew beyond v0.39.27 budget: ${appBytes+staticBytes}`);
console.log('PASS',JSON.stringify({appBytes,staticImports:staticImports.length,initialJsBytes:appBytes+staticBytes,operationalLazy:true,recordCache:true,opsWarmCalls:14}));
