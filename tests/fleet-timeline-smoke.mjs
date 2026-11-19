import assert from 'node:assert/strict';
import { buildFleetTimelineModel } from '../public/modules/fleet-timeline-ui.js';

const mockFairs = [
  {
    id: 'f_1',
    name: 'Batimat Paris 2026',
    city: 'Paris',
    anticipationStart: '2026-11-01',
    buildStart: '2026-11-02',
    dismantleStart: '2026-11-06',
    dismantleEnd: '2026-11-08',
  },
  {
    id: 'f_2',
    name: 'Construmat Barcelona 2026',
    city: 'Barcelona',
    anticipationStart: '2026-11-04', // Sobrepõe-se com Batimat!
    buildStart: '2026-11-05',
    dismantleStart: '2026-11-09',
    dismantleEnd: '2026-11-10',
  },
];

const mockTrucks = [
  { id: 't_1', fairId: 'f_1', plate: 'AA-10-BB', company: 'TIR Ibérica', date: '2026-11-01' },
  { id: 't_2', fairId: 'f_2', plate: 'AA-10-BB', company: 'TIR Ibérica', date: '2026-11-04' }, // Mesma matrícula em simultâneo!
];

const mockVans = [
  {
    id: 'v_1',
    fairId: 'f_1',
    docType: 'support_van',
    plate: '99-ZZ-11',
    pickupDate: '2026-11-01',
    returnDate: '2026-11-08',
  },
];

const model = buildFleetTimelineModel({
  fairs: mockFairs,
  trucks: mockTrucks,
  supportVans: mockVans,
  baseDate: '2026-11-01',
});

assert.equal(model.totalVehicles, 3);
assert.equal(model.hasConflicts, true, 'Deve detetar a sobreposição da matrícula AA-10-BB');
assert.equal(model.conflicts[0].plate, 'AA-10-BB');
assert.ok(model.conflicts[0].description.includes('Batimat Paris 2026'));
assert.ok(model.conflicts[0].description.includes('Construmat Barcelona 2026'));

console.log('fleet-timeline-smoke: OK');
