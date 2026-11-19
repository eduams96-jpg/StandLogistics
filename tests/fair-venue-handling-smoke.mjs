import assert from 'node:assert/strict';
import {
  FORKLIFT_TONNAGES,
  HANDLING_STAGES,
  buildVenueHandlingModel,
  formatDockGuideWhatsAppText,
} from '../public/modules/fair-venue-handling.js';

// 1. Validar Constantes
assert.ok(FORKLIFT_TONNAGES.length >= 4, 'Deve conter opções de tonelagem de empilhador');
assert.ok(HANDLING_STAGES.includes('Descarga / Entrada'));
assert.ok(HANDLING_STAGES.includes('Desmontagem (Saída)'));

// 2. Modelo de Logística de Pavilhão
const mockFair = {
  id: 'f_1',
  name: 'Batimat Paris 2026',
  venue: 'Paris Expo Porte de Versailles',
  city: 'Paris',
  country: 'França',
  address: '1 Place de la Porte de Versailles, 75015 Paris',
};

const mockTrucks = [{ id: 'trk_1', company: 'TIR Ibérica', plate: '88-ZZ-99', driver: 'António Rocha' }];

const mockTransportDocs = [
  {
    id: 'doc_1',
    docType: 'slot_cais',
    truckId: 'trk_1',
    gate: 'Porte D',
    dock: 'Cais 3 / Pavilhão 4',
    date: '2026-11-02',
    timeSlot: '08:30 - 10:30',
    bookingRef: 'V-PASS-8849',
    portalName: 'Logipass Viparis',
    notes: 'Seguir sinalização para Camiões Pesados',
  },
  {
    id: 'doc_2',
    docType: 'handling_empilhador',
    stage: 'Descarga / Entrada',
    serviceType: 'Empilhador Todo-o-Terreno',
    tonnage: '3.5t (Padrão)',
    supplierName: 'Clamageran Foirex',
    date: '2026-11-02',
    startTime: '08:30',
    endTime: '11:00',
    ref: 'PO-2026-901',
  },
  {
    id: 'doc_3',
    docType: 'empties_vazios',
    labelCount: 6,
    packageType: 'Caixas de Madeira & Racks de Perfis',
    volumeM3: 14.5,
    storageCompany: 'Schenker Fairs Empties Depot',
    pickupLocation: 'Stand Hall 4 / C12',
    emptiesTagCode: 'EMPTY-PARIS-042',
    isReturned: false,
  },
];

const model = buildVenueHandlingModel({
  fair: mockFair,
  transportDocs: mockTransportDocs,
  trucks: mockTrucks,
});

assert.equal(model.fairName, 'Batimat Paris 2026');
assert.equal(model.timeSlots.length, 1);
assert.equal(model.timeSlots[0].gate, 'Porte D');
assert.equal(model.timeSlots[0].plate, '88-ZZ-99');
assert.equal(model.timeSlots[0].bookingRef, 'V-PASS-8849');

assert.equal(model.handlingServices.length, 1);
assert.equal(model.handlingServices[0].tonnage, '3.5t (Padrão)');
assert.equal(model.handlingServices[0].supplierName, 'Clamageran Foirex');

assert.equal(model.emptiesStorage.length, 1);
assert.equal(model.totalEmptiesLabels, 6);
assert.equal(model.totalEmptiesVolumeM3, 14.5);

// 3. Formatação WhatsApp do Guia de Acesso ao Cais
const slot = model.timeSlots[0];
const truck = mockTrucks[0];
const whatsappText = formatDockGuideWhatsAppText({ fair: mockFair, slot, truck });

assert.ok(whatsappText.includes('GUIA DE ACESSO AO CAIS'));
assert.ok(whatsappText.includes('Paris Expo Porte de Versailles'));
assert.ok(whatsappText.includes('88-ZZ-99'));
assert.ok(whatsappText.includes('António Rocha'));
assert.ok(whatsappText.includes('Porte D'));
assert.ok(whatsappText.includes('Cais 3 / Pavilhão 4'));
assert.ok(whatsappText.includes('V-PASS-8849'));
assert.ok(whatsappText.includes('Logipass Viparis'));

console.log('fair-venue-handling-smoke: OK');
