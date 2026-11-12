import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import {
  fairOperationalWindow,
  computeOverlapWindow,
  analyzeResourceOverlaps
} from '../public/modules/conflict-radar.js';

const root = path.resolve(import.meta.dirname, '..');
const automationsCode = fs.readFileSync(path.join(root, 'app', 'automations.mjs'), 'utf8');

const fairs = [
  { id: 'f1', name: 'Batimat Paris', city: 'Paris', buildStart: '2026-11-02', dismantleEnd: '2026-11-10', eventStart: '2026-11-04', eventEnd: '2026-11-08', state: 'Em preparação' },
  { id: 'f2', name: 'EICMA Milão', city: 'Milão', buildStart: '2026-11-05', dismantleEnd: '2026-11-12', eventStart: '2026-11-06', eventEnd: '2026-11-10', state: 'Em preparação' },
  { id: 'f3', name: 'Feira Isolada', city: 'Madrid', buildStart: '2026-12-01', dismantleEnd: '2026-12-05', eventStart: '2026-12-02', eventEnd: '2026-12-04', state: 'Em preparação' }
];
const workers = [
  { id: 'w1', name: 'Carlos Montador', role: 'Montador Chefe', active: true },
  { id: 'w2', name: 'Pedro Eletricista', role: 'Eletricista', active: true }
];
const team = [
  { id: 'ft1', fairId: 'f1', workerId: 'w1', role: 'Montador Chefe' },
  { id: 'ft2', fairId: 'f2', workerId: 'w1', role: 'Montador Chefe' },
  { id: 'ft3', fairId: 'f1', workerId: 'w2', role: 'Eletricista' }
];
const trucks = [
  { id: 't1', fairId: 'f1', company: 'TransEur', plate: 'AA-11-BB' },
  { id: 't2', fairId: 'f2', company: 'TransEur', plate: 'AA 11 BB' }
];
const availability = [
  { id: 'av1', workerId: 'w2', startDate: '2026-11-04', endDate: '2026-11-06', reason: 'Férias' }
];

// 1. Operational window & overlap math
const wA = fairOperationalWindow(fairs[0]);
const wB = fairOperationalWindow(fairs[1]);
const ov = computeOverlapWindow(wA.start, wA.end, wB.start, wB.end);
assert.ok(ov, 'must detect overlap between f1 and f2');
assert.strictEqual(ov.overlapStart, '2026-11-05');
assert.strictEqual(ov.overlapEnd, '2026-11-10');
assert.strictEqual(ov.days, 6);

// 2. Radar analysis
const report = analyzeResourceOverlaps({ fairs, team, workers, trucks, availability });
assert.strictEqual(report.concurrentFairPairs.length, 1, 'only f1 and f2 overlap');
const fairWorkerOverlap = report.workerConflicts.find(c => c.kind === 'fair_overlap');
assert.ok(fairWorkerOverlap && fairWorkerOverlap.workerId === 'w1', 'Carlos is double-booked in f1 and f2');
assert.strictEqual(fairWorkerOverlap.days, 6);

const unavailOverlap = report.workerConflicts.find(c => c.kind === 'unavailability');
assert.ok(unavailOverlap && unavailOverlap.workerId === 'w2', 'Pedro has vacation overlapping f1');

assert.strictEqual(report.truckConflicts.length, 1, 'Truck AA-11-BB is double-booked in f1 and f2');
assert.strictEqual(report.truckConflicts[0].plate, 'AA-11-BB');

// 3. Backend smart alerts integration in automations.mjs
assert.ok(automationsCode.includes("'worker-overlap'"), 'automations must emit worker-overlap alert');
assert.ok(automationsCode.includes("'truck-overlap'"), 'automations must emit truck-overlap alert');

console.log('conflict-radar smoke: ok');
