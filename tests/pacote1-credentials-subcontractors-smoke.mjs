import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCredentialsModel,
  buildTravelAgencyRequestText,
  buildWorkerItineraryText
} from '../public/modules/fair-credentials-travel.js';
import {
  isSubcontractorWorker,
  buildSubcontractorTimesheetModel,
  formatSubcontractorTimesheetText
} from '../public/modules/subcontractor-timesheet.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// 1. Test buildCredentialsModel
const fair = { id: 'f1', name: 'Cersaie 2026', city: 'Bologna', country: 'IT', venue: 'BolognaFiere', buildStart: '2026-09-18', dismantleEnd: '2026-09-26' };
const workers = [
  { id: 'w1', name: 'Carlos Rocha', role: 'Chefe de Equipa', company: 'Interno', ccNumber: '12345678', ccExpiry: '2029-05-10', phone: '910000001' },
  { id: 'w2', name: 'Marco Silva', role: 'Carpinteiro', company: 'SubCarp Lda', workerType: 'Subcontratado', passportNumber: 'P87654321', passportExpiry: '2028-01-01', phone: '910000002' }
];
const team = [
  { id: 'ft1', fairId: 'f1', workerId: 'w1', role: 'Chefe de Equipa', badgeStatus: 'Emitido / Entregue', badgeType: 'Passe Montagem', badgeRef: 'BADGE-01' },
  { id: 'ft2', fairId: 'f1', workerId: 'w2', role: 'Carpinteiro', badgeStatus: 'Por pedir' }
];
const trucks = [
  { id: 'tr1', fairId: 'f1', company: 'TransLog', plate: 'AA-00-BB', driver: 'João Motorista', passStatus: 'Submetido no Portal', passSlot: '2026-09-18 08:00 - Porta Norte', passRef: 'SLOT-99' }
];

const credModel = buildCredentialsModel({ fair, team, workers, trucks, transportDocs: [] });
assert.equal(credModel.teamRows.length, 2, 'Should list 2 team members');
assert.equal(credModel.teamIssued, 1, 'Should count 1 emitted badge');
assert.equal(credModel.teamPending, 1, 'Should count 1 pending badge');
assert.equal(credModel.truckRows.length, 1, 'Should list 1 truck pass');
assert.equal(credModel.truckRows[0].passRef, 'SLOT-99');

// 2. Test buildTravelAgencyRequestText & buildWorkerItineraryText
const travels = [
  { id: 'tv1', fairId: 'f1', type: 'Voo', company: 'Ryanair', date: '2026-09-17', time: '07:30', ref: 'FR1234', workerIds: ['w1', 'w2'] }
];
const stays = [
  {
    id: 'ac1',
    fairId: 'f1',
    hotel: 'Hotel Bologna Fiera',
    checkin: '2026-09-17',
    checkout: '2026-09-26',
    address: 'Via Stalingrado 10',
    workerIds: ['w1', 'w2'],
    rooms: [{ label: 'Quarto 101', type: 'TWIN', workerIds: ['w1', 'w2'] }]
  }
];

const agencyText = buildTravelAgencyRequestText({ fair, team, workers, travels });
assert.ok(agencyText.includes('PEDIDO DE COTAÇÃO / EMISSÃO DE VIAGENS'), 'Agency request header present');
assert.ok(agencyText.includes('Carlos Rocha'), 'Includes worker 1');
assert.ok(agencyText.includes('12345678'), 'Includes document number');
assert.ok(agencyText.includes('FR1234'), 'Includes registered flight');

const itineraryText = buildWorkerItineraryText({
  fair,
  worker: workers[0],
  role: 'Chefe de Equipa',
  badgeStatus: 'Emitido / Entregue',
  badgeRef: 'BADGE-01',
  travels,
  stays,
  workers
});
assert.ok(itineraryText.includes('*ITINERÁRIO INDIVIDUAL DE MISSÃO — Cersaie 2026*'), 'Itinerary header present');
assert.ok(itineraryText.includes('BADGE-01'), 'Includes badge ref');
assert.ok(itineraryText.includes('FR1234'), 'Includes flight reference');
assert.ok(itineraryText.includes('Hotel Bologna Fiera'), 'Includes hotel name');
assert.ok(itineraryText.includes('Quarto 101'), 'Includes assigned room');
assert.ok(itineraryText.includes('Marco Silva'), 'Includes roommate name');

// 3. Test Subcontractor Timesheet
assert.equal(isSubcontractorWorker(workers[0], 'Interno'), false, 'Internal worker is not subcontractor');
assert.equal(isSubcontractorWorker(workers[1], 'Interno'), true, 'External worker is subcontractor');

const attendances = [
  { id: 'at1', fairId: 'f1', workerId: 'w1', date: '2026-09-18', status: 'Presente', hours: 8, extraHours: 2 },
  { id: 'at2', fairId: 'f1', workerId: 'w2', date: '2026-09-18', status: 'Presente', hours: 9, extraHours: 3, notes: 'Montagem estrutura' },
  { id: 'at3', fairId: 'f1', workerId: 'w2', date: '2026-09-19', status: 'Viagem', hours: 8, extraHours: 0, notes: 'Regresso' }
];

const subModel = buildSubcontractorTimesheetModel({
  fair,
  attendances,
  workers,
  team,
  defaultInternalCompany: 'Interno',
  onlySubcontractors: true
});

assert.equal(subModel.totalWorkers, 1, 'Only 1 subcontractor worker');
assert.equal(subModel.totalPresentDays, 1, '1 Presente day');
assert.equal(subModel.totalTravelDays, 1, '1 Viagem day');
assert.equal(subModel.totalNormalHours, 17, '9 + 8 normal hours');
assert.equal(subModel.totalExtraHours, 3, '3 extra hours');
assert.equal(subModel.companies[0].company, 'SubCarp Lda', 'Grouped under SubCarp Lda');

const subText = formatSubcontractorTimesheetText(subModel);
assert.ok(subText.includes('MAPA DE CONFERÊNCIA DE SUBCONTRATADOS'), 'Subcontractor header present');
assert.ok(subText.includes('SubCarp Lda'), 'Company present');
assert.ok(subText.includes('Marco Silva'), 'Worker present');

// 4. Verify UI wiring in fair-project-ui.js
const fairProjectUiSrc = fs.readFileSync(path.join(rootDir, 'public/modules/fair-project-ui.js'), 'utf8');
assert.ok(fairProjectUiSrc.includes('fairCredMatrixBtn'), 'fairCredMatrixBtn wired in fair-project-ui.js');
assert.ok(fairProjectUiSrc.includes('fairTravelAgencyBtn'), 'fairTravelAgencyBtn wired in fair-project-ui.js');
assert.ok(fairProjectUiSrc.includes('fairSubTimesheetBtn'), 'fairSubTimesheetBtn wired in fair-project-ui.js');

console.log('pacote1-credentials-subcontractors-smoke: OK');
