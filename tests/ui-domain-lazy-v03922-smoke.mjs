import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const appPath=path.join(root,'public','app.js');
const lazyPath=path.join(root,'public','modules','lazy-ui.js');
const app=fs.readFileSync(appPath,'utf8');
const lazy=fs.readFileSync(lazyPath,'utf8');
const domains={
  workers:['worker-ui.js','createWorkerPage'],
  suppliers:['supplier-ui.js','createSupplierPage'],
  documents:['documents-ui.js','createDocumentsPage'],
  travel:['travel-ui.js','createTravelPage'],
  finance:['finance-ui.js','createFinancePage'],
  procurement:['procurement-ui.js','createProcurementPage'],
  alerts:['alerts-ui.js','createAlertsPage'],
  communications:['communications-ui.js','createCommunicationsPage']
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

const appBytes=fs.statSync(appPath).size;
assert.ok(appBytes<300000,`app.js grew beyond modularization budget: ${appBytes}`);
const staticImports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]);
assert.ok(staticImports.length<=7,`initial static import budget regressed: ${staticImports.length}`);
console.log('PASS',JSON.stringify({domains:Object.keys(domains).length,appBytes,staticImports:staticImports.length}));
