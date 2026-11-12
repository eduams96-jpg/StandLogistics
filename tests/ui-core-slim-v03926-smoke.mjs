import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createFairProjectPage} from '../public/modules/fair-project-ui.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const appPath=path.join(root,'public','app.js');
const app=fs.readFileSync(appPath,'utf8');
const lazy=fs.readFileSync(path.join(root,'public','modules','lazy-ui.js'),'utf8');
const domains={
  archivePage:['archive-ui.js','createArchivePage'],
  dataToolsPage:['data-tools-ui.js','createDataToolsPage'],
  templatesPage:['templates-ui.js','createTemplatesPage'],
  importsPage:['imports-ui.js','createImportsPage']
};
for(const [key,[file,factory]] of Object.entries(domains)){
  assert.ok(lazy.includes(`${key}:()=>import('./${file}')`),`lazy loader missing ${key}`);
  assert.ok(app.includes(`getUiPage('${key}'`),`central lazy registry missing ${key}`);
  const modulePath=path.join(root,'public','modules',file),source=fs.readFileSync(modulePath,'utf8');
  assert.ok(source.includes(`export function ${factory}`),`${file} missing ${factory}`);
  const imported=await import(pathToFileURL(modulePath).href);assert.equal(typeof imported[factory],'function');
}
assert.ok(app.includes('const uiPageInstances=new Map()'),'central UI page registry missing');
assert.ok(app.includes('disposeUiPages();closeModal(false)'),'logout does not dispose lazy page instances');
assert.ok(app.includes('clearUiModuleCache()'),'lazy module cache is not cleared on session disposal');
assert.ok(!app.includes('migrationPkg=null'),'migration payload leaked back into app global state');
assert.ok(!app.includes('bulkImportState=null'),'bulk import payload leaked back into app global state');
const dataTools=fs.readFileSync(path.join(root,'public','modules','data-tools-ui.js'),'utf8');
const imports=fs.readFileSync(path.join(root,'public','modules','imports-ui.js'),'utf8');
assert.ok(dataTools.includes('scope?.onCleanup?.(()=>{migrationPkg=null})'),'migration payload is not released on page exit');
assert.ok(imports.includes('scope?.onCleanup?.(()=>{bulkImportState=null})'),'import payload is not released on page exit');
const fairPage=createFairProjectPage({});
assert.equal(typeof fairPage.reopenFair,'function','Archive reopen action is not exposed after Fair extraction');
assert.equal(typeof fairPage.editFairStaffingNeeds,'function','Capacity staffing editor is not exposed after Fair extraction');
assert.ok(app.includes('async function reopenFair(fid)'),'Archive reopen bridge missing');
assert.ok(app.includes('async function editFairStaffingNeeds(fid)'),'Capacity staffing bridge missing');
const appBytes=fs.statSync(appPath).size;assert.ok(appBytes<68000,`app.js grew beyond v0.39.26 budget: ${appBytes}`);
const staticImports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]);assert.ok(staticImports.length<=3,`static import budget regressed: ${staticImports.length}`);
const staticBytes=staticImports.reduce((n,ref)=>n+fs.statSync(path.resolve(path.dirname(appPath),ref)).size,0);
console.log('PASS',JSON.stringify({domains:Object.keys(domains).length,appBytes,staticImports:staticImports.length,staticBytes,centralRegistry:true,transientPayloadCleanup:true,crossModuleBridges:true}));
