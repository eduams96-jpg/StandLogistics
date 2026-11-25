import assert from 'node:assert/strict';
import {
  buildVenueHandlingModel,
  formatDockGuideWhatsAppText,
} from '../public/modules/fair-venue-handling.js';

// 1. Modelo de Empilhadores (Time-Slots & Vazios / Full Goods)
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
    id: 'doc_3',
    docType: 'Guarda de Empties (Vazios)',
    storageKind: 'Empties (Vazios)',
    volumeM3: 14.5,
    storageCompany: 'Schenker Fairs Empties Depot',
  },
  {
    id: 'doc_4',
    docType: 'Guarda de Full Goods',
    storageKind: 'Full Goods',
    volumeM3: 8.0,
    storageCompany: 'DHL Trade Fairs',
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

assert.equal(model.emptiesStorage.length, 2);
assert.equal(model.emptiesStorage[0].storageKind, 'Empties (Vazios)');
assert.equal(model.emptiesStorage[1].storageKind, 'Full Goods');
assert.equal(model.totalEmptiesVolumeM3, 22.5);

// 2. Formatação WhatsApp do Guia de Acesso ao Cais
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
