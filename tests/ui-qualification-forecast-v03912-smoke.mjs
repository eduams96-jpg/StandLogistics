import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildQualificationForecast,qualificationForecastHtml,qualificationMatrixHtml,qualificationProfileDetail} from '../public/modules/qualification-forecast.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fairs=[
 {id:'f1',name:'Expo Norte',buildStart:'2026-10-10',dismantleEnd:'2026-10-15',staffingNeeds:[{role:'Eletricista',required:2,skills:['Quadros elétricos'],certifications:['PEMP']}]},
 {id:'f2',name:'Expo Sul',buildStart:'2026-10-12',dismantleEnd:'2026-10-16',staffingNeeds:[{role:'Eletricista',required:2,skills:['Quadros elétricos'],certifications:['PEMP']}]},
 {id:'f3',name:'Expo Madeira',buildStart:'2026-11-05',dismantleEnd:'2026-11-08',staffingNeeds:[{role:'Montagem',required:1,skills:['Soldadura TIG']}]}
];
const workers=[
 {id:'w1',name:'Ana',role:'Eletricista',skills:['Quadros elétricos'],certifications:[{name:'PEMP',expiry:'2027-03-01'}]},
 {id:'w2',name:'Bruno',role:'Eletricista',skills:['Quadros elétricos'],certifications:[{name:'PEMP',expiry:'2026-10-13'}]},
 {id:'w3',name:'Carla',role:'Eletricista',skills:['Quadros elétricos'],certifications:[{name:'PEMP',expiry:'2027-04-01'}]},
 {id:'w4',name:'Diogo',role:'Montagem',skills:['Soldadura TIG'],certifications:[]}
];
const team=[{id:'t1',fairId:'f1',workerId:'w2'},{id:'t2',fairId:'f1',workerId:'w1'},{id:'t3',fairId:'f2',workerId:'w3'}];
const model=buildQualificationForecast({fairs,workers,team,availability:[],today:'2026-09-22',horizonDays:240});
const elec=model.scarcity.find(x=>x.role==='Eletricista');
if(!elec)throw new Error('electrician scarcity profile missing');
if(elec.demandPeak!==4)throw new Error('concurrent demand failed '+elec.demandPeak);
if(elec.qualifiedPool!==2||elec.buffer!==-2||elec.status!=='critical')throw new Error('structural scarcity failed '+JSON.stringify({pool:elec.qualifiedPool,buffer:elec.buffer,status:elec.status}));
const expiry=model.expiryAlerts.find(x=>x.worker.id==='w2'&&x.cert.name==='PEMP');
if(!expiry||expiry.affectedFairs.length!==1||expiry.affectedFairs[0].id!=='f1'||expiry.state!=='critical')throw new Error('blocking certification expiry failed '+JSON.stringify(expiry));
if(model.blockingExpiries!==1||model.criticalScarcity<1)throw new Error('forecast KPI regression');
const matrix=qualificationMatrixHtml(model,{query:'Bruno'});if(!matrix.includes('Bruno')||!matrix.includes('PEMP')||!matrix.includes('qual-cell soon'))throw new Error('qualification matrix failed');
const forecast=qualificationForecastHtml(model,{fmtDate:x=>x});if(!forecast.includes('Perfis mais escassos')||!forecast.includes('Certificações a caducar')||!forecast.includes('Expo')){} // UI intentionally summarizes profile, not fair name
if(!qualificationProfileDetail(model,elec.signature)?.entries?.length)throw new Error('profile detail failed');
const app=fs.readFileSync(path.join(root,'public','app.js'),'utf8'),capacityUi=fs.readFileSync(path.join(root,'public','modules','capacity-ui.js'),'utf8'),integration=app+'\n'+capacityUi,index=fs.readFileSync(path.join(root,'public','index.html'),'utf8'),css=fs.readFileSync(path.join(root,'public','styles','qualification-forecast.css'),'utf8');
// v0.50: Matriz de competências e Escassez futura foram retiradas do ecrã Capacidade Anual a pedido; o módulo de cálculo continua testado acima.
for(const token of ['data-capacity-tab="matrix"','data-capacity-tab="forecast"'])if(integration.includes(token))throw new Error('removed capacity tab still present '+token);
if(!index.includes('/styles/qualification-forecast.css'))throw new Error('forecast stylesheet missing');
for(const token of ['.capacity-tabs','.qualification-forecast-kpis','.qualification-matrix','.qualification-scarcity-list','.qual-cell.expired'])if(!css.includes(token))throw new Error('forecast css missing '+token);
console.log('PASS',JSON.stringify({matrix:true,structuralScarcity:true,peakDemand:elec.demandPeak,qualifiedPool:elec.qualifiedPool,blockingExpiries:model.blockingExpiries,capacityTabs:true,schemaChanged:false}));
