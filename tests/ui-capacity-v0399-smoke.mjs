import fs from 'node:fs';
import {buildCapacityModel,filterCapacityRows,capacityOverviewHtml,capacityInsightsHtml,capacityTableRowsHtml,capacityMonthDetail,capacityMonthWorkers,monthOverlapDays} from '../public/modules/capacity-planning.js';
const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const capacityUi=fs.readFileSync(new URL('../public/modules/capacity-ui.js',import.meta.url),'utf8');
const integration=app+'\n'+capacityUi;
const index=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/styles/capacity-planning.css',import.meta.url),'utf8');
const workers=[
  {id:'w1',name:'Ana',role:'Montagem',workerType:'Interno'},
  {id:'w2',name:'Bruno',role:'Chefe',workerType:'Interno'},
  {id:'w3',name:'Carla',role:'Logística',workerType:'Externo'}
];
const fairs=[
  {id:'f1',name:'Expo A',buildStart:'2026-10-01',dismantleEnd:'2026-10-18'},
  {id:'f2',name:'Expo B',buildStart:'2026-10-10',dismantleEnd:'2026-10-25'},
  {id:'f3',name:'Expo C',buildStart:'2026-11-05',dismantleEnd:'2026-11-08'}
];
const team=[{workerId:'w1',fairId:'f1'},{workerId:'w1',fairId:'f2'},{workerId:'w2',fairId:'f1'}];
const availability=[{id:'a1',workerId:'w2',start:'2026-10-10',end:'2026-10-12',reason:'Férias'}];
if(monthOverlapDays('2026-09-28','2026-10-03',2026,9)!==3)throw new Error('month overlap regression');
const model=buildCapacityModel({fairs,workers,team,availability,year:2026,today:'2026-09-22'});
if(model.rows.length!==3||model.months.length!==12)throw new Error('capacity model shape regression');
const ana=model.rows.find(x=>x.w.id==='w1');
if(!ana||ana.months[9]!==34||ana.overloadMonths<1)throw new Error('worker annual load regression');
const f1=model.fairRisks.find(x=>x.fair.id==='f1'),f3=model.fairRisks.find(x=>x.fair.id==='f3');
if(!f1||f1.replacementNeed!==2||f1.candidateCount<1)throw new Error('fair reinforcement detection regression');
if(!f3||!f3.unstaffed)throw new Error('unstaffed fair regression');
// v0.50: a capacidade conta todos os dias do mês; Bruno (18 dias em outubro, 3 indisponível → 18/28) deixa de estar em sobrecarga.
if(filterCapacityRows(model.rows,{status:'overload'}).map(x=>x.w.id).sort().join(',')!=='w1')throw new Error('overload filter regression');
if(filterCapacityRows(model.rows,{q:'carla'}).length!==1)throw new Error('capacity search regression');
const overview=capacityOverviewHtml(model)+capacityInsightsHtml(model); // v0.50: cobertura/capacidade livre passaram para depois da tabelaif(!overview.includes('Cobertura próxima')||!overview.includes('data-capacity-month="9"')||!overview.includes('data-capacity-fair="f1"'))throw new Error('capacity overview UI regression');
const table=capacityTableRowsHtml(model.rows,2026);if(!table.includes('data-capacity-cell="w1|9"')||!table.includes('sobrecarga'))throw new Error('capacity table UI regression');
const detail=capacityMonthDetail(model,'w1',9);if(!detail||detail.fairs.length!==2||detail.load.state!=='overload')throw new Error('capacity month detail regression');
const monthRows=capacityMonthWorkers(model,9);if(monthRows[0].row.w.id!=='w1')throw new Error('capacity month ranking regression');
for(const token of ['buildCapacityModel','capacityOverviewHtml','capacityStatus','data-capacity-fair','Vagas por preencher','Capacidade Anual'])if(!integration.includes(token))throw new Error('v0.39.9 app integration missing '+token);
if(!index.includes('/styles/capacity-planning.css'))throw new Error('capacity stylesheet not loaded');
for(const token of ['.capacity-forecast-kpis','.capacity-month-forecast','.capacity-predictive-grid','.capacity-risk-list','.capacity-cell.overload'])if(!css.includes(token))throw new Error('capacity css missing '+token);
console.log('PASS',JSON.stringify({predictiveCapacity:true,overloadDetection:true,fairReinforcement:true,calendarCandidates:true,persistentFilters:true,moduleSplit:true}));
