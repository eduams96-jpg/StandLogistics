import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import {
  buildRoomingListModel,
  formatRoomingListEmailText,
  buildTruckManifestModel
} from '../public/modules/fair-printables.js';

const root = path.resolve(import.meta.dirname, '..');
const fairUiCode = fs.readFileSync(path.join(root, 'public', 'modules', 'fair-project-ui.js'), 'utf8');

// 1. Verify UI triggers in fair-project-ui.js
assert.ok(fairUiCode.includes('fairRoomingList'), 'fair-project-ui.js must include fairRoomingList button');

// 2. Test Rooming List model & text generation
const fair = { id: 'f1', name: 'Batimat Paris 2026', city: 'Paris', country: 'França', venue: 'Paris Expo' };
const workers = [
  { id: 'w1', name: 'Carlos Silva', role: 'Chefe de Equipa', company: 'StandLogistics', phone: '+351911111111', ccNumber: '12345678' },
  { id: 'w2', name: 'Miguel Costa', role: 'Montador', company: 'StandLogistics', passportNumber: 'PP998877' },
  { id: 'w3', name: 'André Sousa', role: 'Eletricista', company: 'SubLight', ccNumber: '87654321' }
];
const team = [
  { fairId: 'f1', workerId: 'w1', role: 'Chefe de Equipa' },
  { fairId: 'f1', workerId: 'w2', role: 'Montador' },
  { fairId: 'f1', workerId: 'w3', role: 'Eletricista' }
];
const stays = [
  {
    id: 'st1',
    fairId: 'f1',
    hotel: 'Hotel Ibis Porte de Versailles',
    checkin: '2026-11-02',
    checkout: '2026-11-08',
    bookingRef: 'IBIS-7788',
    workerIds: ['w1', 'w2', 'w3'],
    rooms: [
      { id: 'r1', label: 'Quarto 1', type: 'TWIN', workerIds: ['w1', 'w2'] }
    ]
  }
];

const rlModel = buildRoomingListModel({ fair, stays, workers, team });
assert.strictEqual(rlModel.hotels.length, 1);
assert.strictEqual(rlModel.hotels[0].nights, 6);
assert.strictEqual(rlModel.hotels[0].rooms.length, 1);
assert.strictEqual(rlModel.hotels[0].twinCount, 1);
assert.strictEqual(rlModel.hotels[0].unassigned.length, 1);
assert.strictEqual(rlModel.hotels[0].unassigned[0].name, 'André Sousa');

const emailText = formatRoomingListEmailText(rlModel);
assert.ok(emailText.includes('Hotel Ibis Porte de Versailles'));
assert.ok(emailText.includes('IBIS-7788'));
assert.ok(emailText.includes('Carlos Silva [CC: 12345678]'));
assert.ok(emailText.includes('Miguel Costa [Passaporte: PP998877]'));

// 3. Test Truck Cargo Manifest & Packing List model
const trucks = [
  { id: 'tr1', fairId: 'f1', company: 'TransEuropa', plate: 'AA-22-BB', driver: 'João Motorista', date: '2026-11-01', time: '08:00' }
];
const transportDocs = [
  { id: 'td1', fairId: 'f1', truckId: 'tr1', docType: 'Guia CMR Internacional', ref: 'CMR-2026-991', plate: 'AA-22-BB', validFrom: '2026-11-01', validUntil: '2026-11-10' }
];
const checklist = [
  { id: 'ck1', fairId: 'f1', stage: 'Carga Armazém', category: 'Ferramentas', title: 'Mala de berbequins', quantity: '2 un', checked: true },
  { id: 'ck2', fairId: 'f1', stage: 'Carga Armazém', category: 'Iluminação', title: 'Projetores LED', quantity: '12 un', checked: false }
];
const projects = [
  { id: 'p1', fairId: 'f1', projectName: 'Stand Alpha', client: 'Alpha Corp', hall: 'Hall 4', stand: 'B12' }
];

const manifest = buildTruckManifestModel({ fair, trucks, transportDocs, checklist, projects });
assert.strictEqual(manifest.trucks.length, 1);
assert.strictEqual(manifest.trucks[0].plate, 'AA-22-BB');
assert.strictEqual(manifest.trucks[0].docs.length, 1);
assert.strictEqual(manifest.trucks[0].docs[0].ref, 'CMR-2026-991');
assert.strictEqual(manifest.projects.length, 1);
assert.strictEqual(manifest.checklistTotal, 2);
assert.strictEqual(manifest.checklistChecked, 1);

console.log('fair-printables smoke: ok');
