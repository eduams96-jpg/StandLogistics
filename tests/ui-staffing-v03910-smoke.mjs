import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalizeStaffingNeeds,canonicalRole,roleMatches,buildFairStaffingPlan,staffingCoverageHtml} from '../public/modules/staffing-planning.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fair={id:'f1',name:'Expo',buildStart:'2026-10-10',eventStart:'2026-10-11',eventEnd:'2026-10-13',dismantleEnd:'2026-10-14',staffingNeeds:[{role:'Montagem',required:2},{role:'Eletricista',required:1}]};
const other={id:'f2',name:'Outra',buildStart:'2026-10-12',eventEnd:'2026-10-15'};
const workers=[
  {id:'w1',name:'Ana',role:'Montador'},
  {id:'w2',name:'Bruno',role:'Eletricista'},
  {id:'w3',name:'Carla',role:'Eletricista'},
  {id:'w4',name:'Diogo',role:'Servente'},
  {id:'w5',name:'Eva',role:'Montagem'}
];
const team=[
  {id:'t1',fairId:'f1',workerId:'w1'},
  {id:'t2',fairId:'f1',workerId:'w2'},
  {id:'t3',fairId:'f1',workerId:'w4',role:'Montagem'},
  {id:'t4',fairId:'f2',workerId:'w5'}
];
const availability=[{id:'a1',workerId:'w2',start:'2026-10-11',end:'2026-10-12',reason:'Férias'}];
const needs=normalizeStaffingNeeds([{role:'Montador',required:1},{role:'Montagem',required:2},{role:'',required:4},{role:'Chefe',required:0}]);
if(needs.length!==1||needs[0].required!==3||canonicalRole(needs[0].role)!=='montagem')throw new Error('staffing needs normalization failed');
if(!roleMatches('Montagem','Montador')||roleMatches('Eletricista','Montador'))throw new Error('role matching failed');
const plan=buildFairStaffingPlan({fair,workers,team,fairs:[fair,other],availability});
if(!plan.hasPlan||plan.requiredTotal!==3)throw new Error('planned total failed');
const mont=plan.needs.find(x=>canonicalRole(x.role)==='montagem'),elec=plan.needs.find(x=>canonicalRole(x.role)==='eletricista');
if(!mont||mont.availableCount!==2||mont.gap!==0)throw new Error('assignment role override failed');
if(!elec||elec.availableCount!==0||elec.gap!==1||elec.candidateCount!==1||elec.candidates[0]?.id!=='w3')throw new Error('role candidate planning failed');
if(plan.gapTotal!==1||plan.impacted.get('w2')?.includes('Indisponível')!==true)throw new Error('availability gap failed');
const html=staffingCoverageHtml(plan);if(!html.includes('Eletricista')||!html.includes('−1'))throw new Error('coverage html failed');
const app=fs.readFileSync(path.join(root,'public','app.js'),'utf8'),fairUi=fs.readFileSync(path.join(root,'public','modules','fair-project-ui.js'),'utf8'),templatesUi=fs.readFileSync(path.join(root,'public','modules','templates-ui.js'),'utf8'),integration=app+'\n'+fairUi+'\n'+templatesUi,index=fs.readFileSync(path.join(root,'public','index.html'),'utf8'),css=fs.readFileSync(path.join(root,'public','styles','staffing-planning.css'),'utf8'),cap=fs.readFileSync(path.join(root,'public','modules','capacity-planning.js'),'utf8');
for(const token of ['staffingNeedsEditorHtml','editFairStaffingNeeds','buildFairStaffingPlan','fairSecStaffing','data-fair-role','tplStaffing'])if(!integration.includes(token))throw new Error('app integration missing '+token);
if(!index.includes('/styles/staffing-planning.css'))throw new Error('staffing stylesheet missing');
for(const token of ['.staffing-editor','.staffing-summary','.staffing-role','.capacity-role-gaps'])if(!css.includes(token))throw new Error('staffing css missing '+token);
if(!cap.includes("from './staffing-planning.js'")||!cap.includes('staffingPlan:plan'))throw new Error('capacity staffing integration missing');
console.log('PASS',JSON.stringify({planned:plan.requiredTotal,gap:plan.gapTotal,impacted:plan.impactedIds.length,elecCandidates:elec.candidateCount,overrideRole:true}));
