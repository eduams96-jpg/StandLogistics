import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalizeSkills,normalizeCertifications,workerMeetsRequirements,qualificationSummary,certificationValidThrough,qualificationsProfileHtml} from '../public/modules/workforce-qualifications.js';
import {buildFairStaffingPlan,normalizeStaffingNeeds,canonicalRole} from '../public/modules/staffing-planning.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const fair={id:'f1',name:'Expo Técnica',buildStart:'2026-10-10',eventEnd:'2026-10-13',dismantleEnd:'2026-10-14',staffingNeeds:[
  {role:'Eletricista',required:1,skills:['Quadros elétricos'],certifications:['PEMP']},
  {role:'Montagem',required:1,skills:['Soldadura TIG']}
]};
const workers=[
  {id:'w1',name:'Ana',role:'Eletricista',skills:['Quadros elétricos'],certifications:[{name:'PEMP',expiry:'2026-10-20'}]},
  {id:'w2',name:'Bruno',role:'Eletricista',skills:['Quadros elétricos'],certifications:[{name:'PEMP',expiry:'2026-10-13'}]},
  {id:'w3',name:'Carla',role:'Eletricista',skills:['Quadros elétricos'],certifications:[{name:'PEMP',expiry:'2027-01-01'}]},
  {id:'w4',name:'Diogo',role:'Montador',skills:['Soldadura TIG'],certifications:[]},
  {id:'w5',name:'Eva',role:'Montagem',skills:['Carpintaria'],certifications:[]}
];
const team=[{id:'t1',fairId:'f1',workerId:'w2'},{id:'t2',fairId:'f1',workerId:'w4'}];
if(normalizeSkills('PEMP, Soldadura; PEMP').length!==2)throw new Error('skill normalization failed');
if(normalizeCertifications([{name:'PEMP',expiry:'2026-10-14'}]).length!==1)throw new Error('cert normalization failed');
if(certificationValidThrough({name:'PEMP',expiry:'2026-10-13'},'2026-10-14'))throw new Error('certificate valid past expiry');
const q=workerMeetsRequirements(workers[0],fair.staffingNeeds[0],'2026-10-14');if(!q.ok)throw new Error('qualified worker rejected');
const bad=workerMeetsRequirements(workers[1],fair.staffingNeeds[0],'2026-10-14');if(bad.ok||bad.expiredCertifications[0]!=='PEMP')throw new Error('expiring certificate not rejected');
const needs=normalizeStaffingNeeds([{role:'Montador',required:1,skills:['TIG']},{role:'Montagem',required:2,skills:['TIG']},{role:'Montagem',required:1,skills:['Carpintaria']}]);
if(needs.length!==2||needs.find(x=>canonicalRole(x.role)==='montagem'&&x.skills.includes('TIG'))?.required!==3)throw new Error('qualified staffing need merge failed');
const plan=buildFairStaffingPlan({fair,workers,team,fairs:[fair],availability:[]});
const elec=plan.needs.find(x=>canonicalRole(x.role)==='eletricista'),mont=plan.needs.find(x=>canonicalRole(x.role)==='montagem');
if(!elec||elec.availableCount!==0||elec.gap!==1||elec.candidateCount!==2)throw new Error('certified electrician gap/candidates failed '+JSON.stringify({available:elec?.availableCount,gap:elec?.gap,candidates:elec?.candidateCount}));
if(!plan.qualificationImpacted.get('w2')?.includes('PEMP'))throw new Error('qualification impact missing');
if(!mont||mont.availableCount!==1||mont.gap!==0)throw new Error('skill coverage failed');
const summary=qualificationSummary(workers[1],new Date('2026-10-14T12:00:00'));if(summary.expired!==1)throw new Error('qualification summary expiry failed');
if(!qualificationsProfileHtml(workers[0]).includes('Quadros elétricos'))throw new Error('profile html missing skill');
const app=fs.readFileSync(path.join(root,'public','app.js'),'utf8'),workerUi=fs.readFileSync(path.join(root,'public','modules','worker-ui.js'),'utf8'),index=fs.readFileSync(path.join(root,'public','index.html'),'utf8'),staff=fs.readFileSync(path.join(root,'public','modules','staffing-planning.js'),'utf8'),list=fs.readFileSync(path.join(root,'public','modules','list-tables.js'),'utf8');
for(const token of ['workerQualificationsEditorHtml','readWorkerQualifications','qualificationsProfileHtml','qualificationSummary'])if(!workerUi.includes(token)&&!app.includes(token))throw new Error('worker qualification integration missing '+token);
for(const token of ['data-staff-skills','data-staff-certs','workerMeetsRequirements','qualificationImpacted'])if(!staff.includes(token))throw new Error('staffing qualification integration missing '+token);
if(!index.includes('/styles/workforce-qualifications.css'))throw new Error('qualification stylesheet missing');
if(!list.includes("id:'qualifications'"))throw new Error('worker qualification column missing');
console.log('PASS',JSON.stringify({gap:plan.gapTotal,qualifiedCandidates:elec.candidateCount,qualificationImpacted:plan.qualificationImpacted.size,workerCertExpired:summary.expired}));
