import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {selectTodayFairCards,fairSetupMissingModel,fairSetupMissingHtml,planningFilterContext,planningFilterContextHtml} from '../public/modules/review-polish.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),esc=s=>String(s??'');
const fairs=[
  {fairId:'r1',name:'Pronta amanhã',readiness:'ready',days:1},
  {fairId:'c1',name:'Crítica depois',readiness:'critical',days:10},
  {fairId:'a1',name:'Atenção hoje',readiness:'attention',days:0},
  {fairId:'r2',name:'Pronta hoje',readiness:'ready',days:0},{fairId:'r3',name:'Pronta sem data',readiness:'ready',days:null}
];
const selected=selectTodayFairCards(fairs,3);assert.deepEqual(selected.selected.map(x=>x.fairId),['c1','a1','r2']);assert.equal(selected.hiddenReady,2);
const missing=fairSetupMissingModel({projects:0,team:2,points:0,documents:3,stay:0,travel:1});assert.deepEqual(missing.map(x=>x.key),['project','point','stay']);assert.match(fairSetupMissingHtml(missing,{esc,canEdit:true}),/data-fair-setup-action="project"/);assert.doesNotMatch(fairSetupMissingHtml(missing,{esc,canEdit:false}),/data-fair-setup-action/);
const fm=new Map([['f1',{name:'Lisboa Expo'}]]),ctx=planningFilterContext({filters:{q:'voo',fair:'f1',type:'travel',window:'7'},visible:4,total:22,fairMap:fm});assert.equal(ctx.chips.length,4);const html=planningFilterContextHtml(ctx,{esc});assert.match(html,/Feira: Lisboa Expo/);assert.match(html,/data-clear-plan-filter="window"/);
const app=fs.readFileSync(path.join(root,'public','app.js'),'utf8'),planningUi=fs.readFileSync(path.join(root,'public','modules','planning-team-ui.js'),'utf8'),fairUi=fs.readFileSync(path.join(root,'public','modules','fair-project-ui.js'),'utf8'),todayUi=fs.readFileSync(path.join(root,'public','modules','today-ui.js'),'utf8'),integration=app+'\n'+fairUi+'\n'+planningUi+'\n'+todayUi,index=fs.readFileSync(path.join(root,'public','index.html'),'utf8'),css=fs.readFileSync(path.join(root,'public','styles','review-polish.css'),'utf8');
for(const token of ['selectTodayFairCards','fairSetupMissingHtml','data-fair-setup-action','planningFilterContextHtml','data-clear-plan-filter','todayFairCards'])assert.ok(integration.includes(token),`app missing ${token}`);
assert.ok(index.includes('/styles/review-polish.css'));for(const token of ['.fair-empty-section','.fair-setup-queue','.planning-filter-context','.today-fair-summary'])assert.ok(css.includes(token));
console.log('PASS',JSON.stringify({todayRiskFirst:true,fairEmptyCardsCondensed:true,planningFilterChips:true,schemaChanged:false}));
