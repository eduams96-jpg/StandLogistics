import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const css=read('public/styles.css'),bundle=read('public/styles.bundle.css'),runtime=read('public/modules/runtime-polish.js'),app=read('public/app.js');
for(const marker of [
  'v0.39.35 Desktop — general UX system polish',
  '.empty{',
  '.form label:has(input[required],select[required],textarea[required])::after',
  '.modal-box>.modal-head',
  '.toolbar,.bulk-toolbar,.capacity-toolbar,.qualification-matrix-toolbar',
  '@media(prefers-contrast:more)',
  '@media(forced-colors:active)',
  '[aria-selected="true"]'
])assert.ok(css.includes(marker),`missing UX marker ${marker}`);
assert.ok(bundle.includes('v0.39.35 Desktop — general UX system polish'),'runtime CSS bundle missing v0.39.35 UX layer');
assert.ok(runtime.includes("root.classList.add('ux-enhanced')"),'view enhancement marker missing');
assert.ok(app.includes('document.body.dataset.page=page'),'page context missing on body');
const appBytes=fs.statSync(path.join(root,'public/app.js')).size;
assert.ok(appBytes<42000,`app.js exceeded 42 KB: ${appBytes}`);
console.log('PASS',JSON.stringify({appBytes,uxCssBytes:Buffer.byteLength(css),bundleBytes:Buffer.byteLength(bundle),requiredSemantics:true,responsive:true}));
