// Registos `fair_team` duplicados (mesmo trabalhador, mesma feira) contam uma só vez em todo o lado:
// plano de cobertura, pessoas da ficha, capacidade e previsão de qualificações.
import assert from 'node:assert/strict';
import { uniqueTeam } from '../public/modules/people/team.js';
import { buildFairStaffingPlan } from '../public/modules/staffing-planning.js';
import { fairPeople } from '../public/modules/people/fair-people.js';
import { buildCapacityModel } from '../public/modules/capacity-planning.js';
import { buildQualificationForecast } from '../public/modules/qualification-forecast.js';

const fair = {
  id: 'f1',
  name: 'Expo',
  buildStart: '2026-10-10',
  dismantleEnd: '2026-10-15',
  staffingNeeds: [{ role: 'Eletricista', required: 3, certifications: ['PEMP'] }],
};
const fairs = [fair];
const workers = [
  { id: 'w1', name: 'Ana', role: 'Eletricista', certifications: [{ name: 'PEMP', expiry: '2026-10-12' }] },
  { id: 'w2', name: 'Bruno', role: 'Eletricista' },
];
const clean = [
  { id: 't1', fairId: 'f1', workerId: 'w1' },
  { id: 't2', fairId: 'f1', workerId: 'w2' },
];
const dup = [
  ...clean,
  { id: 't1b', fairId: 'f1', workerId: 'w1' },
  { id: 't2b', fairId: 'f1', workerId: 'w2' },
];

// A função central: um registo por (feira, trabalhador), o primeiro; sem trabalhador não se mexe.
assert.deepEqual(
  uniqueTeam([...dup, { id: 'x', fairId: 'f2', workerId: 'w1' }, { id: 'n1' }, { id: 'n2' }]).map(
    (t) => t.id,
  ),
  ['t1', 't2', 'x', 'n1', 'n2'],
);
assert.deepEqual(
  uniqueTeam(dup, { perFair: false }).map((t) => t.id),
  ['t1', 't2'],
);

// Plano de cobertura
const plan = (team) => buildFairStaffingPlan({ fair, workers, team, fairs });
assert.equal(plan(dup).assignedTotal, 2);
assert.equal(plan(dup).gapTotal, plan(clean).gapTotal);
assert.equal(plan(dup).needs[0].assignedCount, 2);

// Ficha: as mesmas pessoas e as mesmas vagas
{
  const p = fairPeople(
    { fair, workers, fair_team: dup, allTeam: dup, allFairs: fairs },
    { today: '2026-09-01' },
  );
  assert.equal(p.pessoas.length, 2);
  assert.equal(p.plano.assignedTotal, p.pessoas.length);
  assert.equal(p.plano.gapTotal, plan(clean).gapTotal);
}

// Capacidade: os dias da pessoa e as vagas não duplicam
{
  const m = (team) => buildCapacityModel({ fairs, workers, team, year: 2026, today: '2026-09-22' });
  const [a, b] = [m(dup), m(clean)];
  assert.deepEqual(a.rows.find((x) => x.w.id === 'w1').months, b.rows.find((x) => x.w.id === 'w1').months);
  assert.equal(a.fairRisks[0].staffingPlan.assignedTotal, 2);
}

// Previsão de qualificações: um aviso por trabalhador e feira
{
  const f = (team) =>
    buildQualificationForecast({ fairs, workers, team, today: '2026-09-22', horizonDays: 240 });
  assert.equal(f(clean).expiryAlerts[0].affectedFairs.length, 1);
  assert.deepEqual(f(dup).expiryAlerts, f(clean).expiryAlerts);
}

console.log('team-duplicates-smoke OK');
