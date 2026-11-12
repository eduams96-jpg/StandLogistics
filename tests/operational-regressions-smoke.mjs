import assert from 'node:assert/strict';
import {fairPreparation} from '../public/modules/fair-preparation.js';
import {buildFairStaffingPlan} from '../public/modules/staffing-planning.js';
import {fairActive,assignmentIds} from '../public/modules/operational-runtime.js';
import {commandMatches} from '../public/modules/search-ui.js';
const fair={id:'f',eventStart:'2027-05-01',eventEnd:'2027-05-03',staffingNeeds:{Montagem:1}},worker={id:'w',name:'Ana',role:'Montador'},fairs=[fair,{id:'early',eventStart:'2027-01-01',eventEnd:'2027-01-02'},{id:'overlap',eventStart:'2027-05-02',eventEnd:'2027-05-04'}],team=[{fairId:'f',workerId:'w'},{fairId:'early',workerId:'w'},{fairId:'overlap',workerId:'w'}];
let plan=buildFairStaffingPlan({fair,workers:[worker],team,fairs});assert.equal(plan.availableAgainstNeeds,0,'must check all other assignments, not just the first');
const score=fairPreparation({fair,workers:1,configured:true,team,workerRecords:[worker],fairs});assert.equal(score.score,5,'conflicting assignment must not add preparation points'); // v0.50.1: só as datas (3+2)
plan=buildFairStaffingPlan({fair,workers:[worker],team:[team[0]],fairs,availability:[{workerId:'w',startDate:'2027-05-01',endDate:'2027-05-03'}]});assert.equal(plan.availableAgainstNeeds,0,'legacy availability fields must remain effective');
assert.equal(fairPreparation({fair,workers:1,configured:true,team:[team[0]],workerRecords:[worker],fairs}).score,30); // v0.50.1: datas 5 + equipa 25
assert.equal(fairPreparation({fair:{eventStart:'2027-05-01',eventEnd:'2027-05-02'}}).score,0);
assert.equal(fairActive({archived:true}),false);assert.deepEqual(assignmentIds([{fairId:'f',workerId:'w',archived:true}],'f'),[]);
assert(commandMatches({label:'Definições'},'definicoes'));
console.log('PASS',JSON.stringify({allOverlaps:true,legacyAvailability:true,sharedPreparation:true,archival:true,accentInsensitiveCommands:true}));
