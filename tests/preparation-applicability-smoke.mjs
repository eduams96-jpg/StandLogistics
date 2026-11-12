import assert from 'node:assert/strict';import {fairPreparation,PREPARATION_CRITERIA} from '../public/modules/fair-preparation.js';
const fair={id:'f',eventStart:'2027-05-01',eventEnd:'2027-05-02',preparationApplicability:Object.fromEntries(PREPARATION_CRITERIA.map(c=>[c.key,false]))};
let p=fairPreparation({fair});assert.equal(p.score,100);assert(p.ready);assert.equal(p.applicableWeight,5); // v0.50.1: datas da Feira valem 3+2
p=fairPreparation({fair,travelPeople:1,travelDone:0});assert.equal(p.criteria.find(c=>c.key==='travel').applicable,true,'existing bookings may not be hidden by N/A');assert(p.score<100);
const worker={id:'w',role:'Montador'},team=[{fairId:'f',workerId:'w'}];p=fairPreparation({fair,workers:1,team,workerRecords:[worker],fairs:[fair],documents:[],documentRules:[{fairId:'f',types:['Seguro']}]});assert(p.blocked);assert(p.blockers.some(x=>x.code==='documents_missing'));
p=fairPreparation({fair,workers:1,team,workerRecords:[worker],fairs:[fair],documents:[{workerId:'w',type:'Seguro',expiry:'2027-06-01'}],documentRules:[{fairId:'f',types:['Seguro']}]});assert(!p.blocked);
console.log('PASS applicability rescales progress and mandatory documents remain critical');
