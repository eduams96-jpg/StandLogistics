import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('public/index.html'),css=read('public/styles.css'),bundle=read('public/styles.bundle.css'),app=read('public/app.js'),runtime=read('public/modules/runtime-polish.js');
for(const marker of ['v0.40.0 Desktop — foundation freeze','.skip-link{','--sl-readable-xs:9.5px','body.density-compact .row','[data-page="today"] .today-operational-headline','.fair-ops-metric span','.settings-note{','@media(prefers-reduced-motion:reduce)'])assert.ok(css.includes(marker),`missing final foundation marker: ${marker}`);
assert.ok(bundle.includes('v0.40.0 Desktop — foundation freeze'),'runtime CSS bundle missing v0.40 foundation layer');
assert.ok(html.includes('class="skip-link" href="#view"'),'skip link missing');assert.ok(html.includes('id="view" tabindex="-1" aria-live="polite"'),'main view focus/live semantics missing');assert.ok(html.includes('<span class="nav-label">Sistema</span>'),'system navigation group missing');
assert.ok(app.includes("const focusContent=!!document.activeElement?.closest?.('#nav')"),'keyboard navigation focus handoff missing');assert.ok(app.includes("if(focusContent)view.focus({preventScroll:true})"),'content focus after nav missing');assert.ok(app.includes("setTimeout(()=>$('#loginEmail')?.focus(),40)"),'login focus missing');
assert.ok(runtime.includes('data-view-home'),'error recovery home action missing');assert.ok(app.includes("view.querySelector('[data-view-home]')"),'error recovery action not wired');
const appBytes=fs.statSync(path.join(root,'public/app.js')).size,imports=[...app.matchAll(/^import .*? from ['"](.+?)['"];$/gm)].map(x=>x[1]),initialJsBytes=appBytes+imports.reduce((n,ref)=>n+fs.statSync(path.resolve(path.join(root,'public'),ref)).size,0);

console.log('PASS',JSON.stringify({skipLink:true,focusRecovery:true,readabilityFloor:true,appBytes,initialJsBytes,bundleBytes:fs.statSync(path.join(root,'public/styles.bundle.css')).size}));
