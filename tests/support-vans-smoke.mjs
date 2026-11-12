import assert from 'node:assert/strict';
import {
  VAN_TYPES,
  VAN_OWNERSHIP_TYPES,
  buildSupportVansModel,
  formatSupportVanWhatsAppTrip
} from '../public/modules/support-vans-ui.js';

assert.ok(VAN_TYPES.some(v => v.includes('9 Lugares')));
assert.ok(VAN_OWNERSHIP_TYPES.includes('Aluguer (Rent-a-Car)'));

const mockFair = {
  id: 'f_1',
  name: 'Batimat Paris 2026',
  city: 'Paris'
};

const mockWorkers = [
  { id: 'w_1', name: 'João Santos', phone: '911111111', role: 'Condutor / Montador' },
  { id: 'w_2', name: 'Pedro Neves', phone: '922222222', role: 'Montador' },
  { id: 'w_3', name: 'Tiago Ramos', phone: '933333333', role: 'Eletricista' }
];

const mockTeam = [
  { workerId: 'w_1' },
  { workerId: 'w_2' },
  { workerId: 'w_3' }
];

const mockDocs = [
  {
    id: 'van_1',
    docType: 'support_van',
    plate: '88-XP-90',
    vanType: 'Minibus 9 Lugares (Transporte de Equipa)',
    ownership: 'Aluguer (Rent-a-Car)',
    rentalCompany: 'Sixt Rent-a-Car',
    rentalRef: 'SIXT-77881',
    rentalCost: 520,
    driverId: 'w_1',
    passengerIds: ['w_2', 'w_3'],
    route: 'Porto → Bordéus → Paris Expo',
    pickupLocation: 'Aeroporto Francisco Sá Carneiro',
    pickupDate: '2026-10-01',
    returnLocation: 'Aeroporto Francisco Sá Carneiro',
    returnDate: '2026-10-10'
  }
];

const model = buildSupportVansModel({
  transportDocs: mockDocs,
  workers: mockWorkers,
  team: mockTeam,
  fair: mockFair
});

assert.equal(model.totalVans, 1);
assert.equal(model.totalSeats, 9);
assert.equal(model.totalTraveling, 3); // 1 condutor + 2 passageiros
assert.equal(model.totalRentalCosts, 520);
assert.equal(model.vans[0].isOverCapacity, false);
assert.equal(model.vans[0].passengers.length, 2);

const waTrip = formatSupportVanWhatsAppTrip({ fair: mockFair, van: model.vans[0] });
assert.ok(waTrip.includes('GUIA DE VIAGEM & ROTA'));
assert.ok(waTrip.includes('88-XP-90'));
assert.ok(waTrip.includes('Sixt Rent-a-Car'));
assert.ok(waTrip.includes('João Santos'));
assert.ok(waTrip.includes('Pedro Neves'));
assert.ok(waTrip.includes('Tiago Ramos'));

console.log('support-vans-smoke: OK');
