import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {fairOpsBarHtml,buildPlanningFocus,planningFocusHtml,paletteMoveIndex} from '../public/modules/daily-ux.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const events=[
 {id:'task:1',entityId:'1',type:'task',date:'2026-09-20',title:'Confirmar credenciais',fairId:'f1',meta:'Expo Norte'},
 {id:'req:2',entityId:'2',type:'requirement',date:'2026-09-22',title:'Enviar planta',fairId:'f1',meta:'Expo Norte'},
 {id:'travel:3',entityId:'3',type:'travel',date:'2026-09-24',title:'Voo Ida',fairId:'f2',meta:'TAP'},
 {id:'fair:4',entityId:'4',type:'fair',date:'2026-10-20',title:'Feira distante',fairId:'f4',meta:'Lisboa'}
];
const conflicts=[{id:'c1',severity:'critical',workerId:'w1',fairId:'f2',title:'João em duas Feiras',meta:'Expo A ↔ Expo B'}];
const focus=buildPlanningFocus(events,conflicts,'2026-09-22',7);
if(focus.length!==4)throw new Error('planning focus size regression '+focus.length);
if(focus[0]._focusKind!=='conflict'||focus[1].id!=='task:1')throw new Error('focus priority regression '+JSON.stringify(focus.map(x=>x.id)));
const focusHtml=planningFocusHtml(focus,{fmtDate:x=>x,canEdit:true});
for(const token of ['Foco agora','data-plan-focus-complete="task:1"','data-plan-focus-worker="w1"','data-plan-focus-fair="f2"'])if(!focusHtml.includes(token))throw new Error('planning focus html missing '+token);
const viewerHtml=planningFocusHtml(focus,{fmtDate:x=>x,canEdit:false});
if(viewerHtml.includes('data-plan-focus-complete'))throw new Error('viewer received write action');
const fairHtml=fairOpsBarHtml({readiness:{teamIds:['w1','w2'],docMissing:['d1'],openTasks:3,pendingTravel:2,missingStay:['w2'],roomUnassigned:[]},staffingPlan:{hasPlan:true,requiredTotal:3,gapTotal:1},canEdit:true});
for(const token of ['fair-ops-bar','Cobertura','2/3','1 em falta','id="fairQuickPoint"','id="fairQuickCost"'])if(!fairHtml.includes(token))throw new Error('fair ops bar missing '+token);
if(fairOpsBarHtml({readiness:{},staffingPlan:{},canEdit:false}).includes('fairQuickPoint'))throw new Error('viewer fair quick actions visible');
if(paletteMoveIndex(-1,1,4)!==0||paletteMoveIndex(0,-1,4)!==3||paletteMoveIndex(3,1,4)!==0)throw new Error('palette keyboard wrap failed');
const app=fs.readFileSync(path.join(root,'public','app.js'),'utf8'),planningUi=fs.readFileSync(path.join(root,'public','modules','planning-team-ui.js'),'utf8'),fairUi=fs.readFileSync(path.join(root,'public','modules','fair-project-ui.js'),'utf8'),commandUi=fs.readFileSync(path.join(root,'public','modules','command-ui.js'),'utf8'),integration=app+'\n'+fairUi+'\n'+planningUi+'\n'+commandUi,index=fs.readFileSync(path.join(root,'public','index.html'),'utf8'),css=fs.readFileSync(path.join(root,'public','styles','daily-ux.css'),'utf8');
for(const token of ['fairOpsBarHtml','buildPlanningFocus','planningFocusHtml','bindPaletteKeyboard','quickCostGlobal(fid)','data-plan-focus-open'])if(!integration.includes(token))throw new Error('app daily ux integration missing '+token);
if(!index.includes('/styles/daily-ux.css'))throw new Error('daily ux stylesheet missing');
for(const token of ['.fair-ops-bar','.planning-focus','.global-result.keyboard-active','.fair-detail-tools .fair-jump-nav'])if(!css.includes(token))throw new Error('daily ux css missing '+token);
console.log('PASS',JSON.stringify({focus:true,fairOps:true,paletteKeyboard:true,viewerSafe:true,schemaChanged:false}));
