import fs from 'node:fs';
import {filterPlanningEvents,planningSummary,planningSummaryHtml,planningMonthHtml,planningWeekHtml,planningListHtml,teamCoverageHtml,teamPeopleHtml,occupancyHtml} from '../public/modules/planning-team.js';
const app=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const planningUi=fs.readFileSync(new URL('../public/modules/planning-team-ui.js',import.meta.url),'utf8');
const integration=app+'\n'+planningUi;
const index=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/styles/planning-team.css',import.meta.url),'utf8');
const events=[
  {id:'task:t1',entityId:'t1',type:'task',date:'2026-09-20',title:'Atrasada',fairId:'f1'},
  {id:'req:r1',entityId:'r1',type:'requirement',date:'2026-09-22',title:'Hoje',fairId:'f1'},
  {id:'fair:f1',entityId:'f1',type:'fair',date:'2026-09-21',end:'2026-09-24',title:'Expo',fairId:'f1'}
];
const summary=planningSummary(events,[{severity:'critical'}],'2026-09-22');
if(summary.overdue!==1||summary.today!==2||summary.conflicts!==1||summary.critical!==1)throw new Error('planning summary regression');
if(filterPlanningEvents(events,{window:'overdue'},'2026-09-22').map(x=>x.id).join(',')!=='task:t1')throw new Error('overdue planning filter regression');
if(filterPlanningEvents(events,{fair:'f1',type:'requirement'},'2026-09-22').length!==1)throw new Error('combined planning filter regression');
for(const html of [planningSummaryHtml(summary),planningMonthHtml(events,new Date('2026-09-22T12:00:00')),planningWeekHtml(events,new Date('2026-09-22T12:00:00')),planningListHtml(events,new Date('2026-09-22T12:00:00'),{canEdit:true})])if(!html.includes('data-plan-'))throw new Error('planning UI action missing');
if(!planningListHtml(events,new Date('2026-09-22T12:00:00'),{canEdit:true}).includes('data-plan-complete="task:t1"'))throw new Error('quick complete missing');
if(planningListHtml(events,new Date('2026-09-22T12:00:00'),{canEdit:false}).includes('data-plan-complete'))throw new Error('viewer received planning mutation action');
const coverage=teamCoverageHtml([{id:'f1',name:'Expo',start:'2026-10-01',end:'2026-10-05',assigned:4,unavailable:1,docRisk:1,conflicts:2,travelPending:1,status:'critical'}]);
if(!coverage.includes('data-team-fair-open="f1"')||!coverage.includes('4'))throw new Error('team coverage UI regression');
const people=teamPeopleHtml([{id:'w1',name:'Ana',role:'Montagem',company:'QI',_status:'ok',_next:{id:'f1',name:'Expo'},_nextStart:'2026-10-01',_unavailable:[],_conflicts:[]}],{canEdit:false});
if(!people.includes('data-team-next-fair="f1"')||people.includes('data-team-absence'))throw new Error('team viewer permissions regression');
const occupancy=occupancyHtml([{id:'w1',name:'Ana',role:'Montagem'}],[{id:'f1',name:'Expo',eventStart:'2026-10-01',eventEnd:'2026-10-02'}],[{workerId:'w1',fairId:'f1'}],[]);
if(!occupancy.includes('data-team-worker="w1"')||!occupancy.includes('data-team-fair-open="f1"')||!occupancy.includes('class="busy"'))throw new Error('occupancy quick navigation regression');
for(const token of ['planWindow','data-plan-conflict-fair','teamTab=uiFilter','data-team-tab="coverage"','teamFair','Modo Consulta: não podes alterar indisponibilidades','teamCoverageHtml','planningListHtml'])if(!integration.includes(token))throw new Error('v0.39.8 app integration missing '+token);
if(!index.includes('/styles/planning-team.css'))throw new Error('planning/team stylesheet not loaded');
for(const token of ['.planning-summary','.team-coverage-grid','.team-toolbar','.plan-list-row'])if(!css.includes(token))throw new Error('planning/team css missing '+token);
console.log('PASS',JSON.stringify({planningPriorities:true,quickActions:true,teamCoverage:true,persistentFilters:true,viewerSafe:true,moduleSplit:true}));
