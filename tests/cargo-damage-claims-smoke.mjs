import assert from 'node:assert/strict';
import {
  CLAIM_INCIDENT_TYPES,
  CLAIM_STATUSES,
  buildCargoClaimsModel,
  formatCargoClaimWhatsAppText,
  formatCargoClaimOfficialSheet,
} from '../public/modules/cargo-damage-claims.js';

// 1. Constantes
assert.ok(CLAIM_INCIDENT_TYPES.length >= 5);
assert.ok(CLAIM_STATUSES.includes('Pendente / Em Peritagem'));

// 2. Modelo de Sinistros
const mockFair = {
  id: 'f_1',
  name: 'Batimat Paris 2026',
  city: 'Paris',
  venue: 'Paris Expo Porte de Versailles',
};

const mockTrucks = [{ id: 't_1', company: 'TIR Ibérica', plate: '88-ZZ-99', driver: 'Manuel Pereira' }];

const mockDocs = [
  {
    id: 'clm_1',
    docType: 'cargo_damage_claim',
    truckId: 't_1',
    incidentType: 'Danos Físicos na Carga / Quebra',
    incidentDate: '2026-11-02',
    cmrRef: 'CMR-4458',
    cmrReservationMade: true,
    cmrReservationText: '2 paletes tombadas, cantos esmagados',
    affectedStands: 'Stand B14 / Hall 4',
    description: 'Abertura de portas revelou estiva desfeita durante travagem na autoestrada.',
    estimatedDamageEuro: 1250,
    status: 'Pendente / Em Peritagem',
  },
];

const model = buildCargoClaimsModel({
  transportDocs: mockDocs,
  trucks: mockTrucks,
  fair: mockFair,
});

assert.equal(model.totalClaims, 1);
assert.equal(model.pendingClaimsCount, 1);
assert.equal(model.totalEstimatedPrejudice, 1250);
assert.equal(model.claims[0].plate, '88-ZZ-99');
assert.equal(model.claims[0].carrier, 'TIR Ibérica');

// 3. Formatação WhatsApp
const waText = formatCargoClaimWhatsAppText({ fair: mockFair, claim: model.claims[0] });
assert.ok(waText.includes('COMUNICAÇÃO DE SINISTRO'));
assert.ok(waText.includes('88-ZZ-99'));
assert.ok(waText.includes('CMR-4458'));
assert.ok(waText.includes('SIM, foi lavrada reserva'));
assert.ok(waText.includes('1250.00'));

// 4. Folha Oficial A4
const html = formatCargoClaimOfficialSheet({ fair: mockFair, claim: model.claims[0] });
assert.ok(html.includes('AUTO DE NÃO-CONFORMIDADE E SINISTRO DE TRANSPORTE'));
assert.ok(html.includes('Batimat Paris 2026'));
assert.ok(html.includes('Paris Expo Porte de Versailles'));
assert.ok(html.includes('88-ZZ-99'));

console.log('cargo-damage-claims-smoke: OK');
