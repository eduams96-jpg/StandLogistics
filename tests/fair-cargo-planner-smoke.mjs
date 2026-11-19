import assert from 'node:assert/strict';
import {
  VEHICLE_PRESETS,
  CARGO_VOLUME_PRESETS,
  calculateItemLdm,
  buildTruckCargoPlanModel,
  formatCargoPlanSummaryText,
} from '../public/modules/fair-cargo-planner.js';

// 1. Validar Presets (Apenas Semi-reboques e Carrinha 3.5t; rígido e contentor marítimo foram retirados)
assert.equal(VEHICLE_PRESETS.length, 3, 'Deve conter apenas 3 presets de viatura');
assert.ok(VEHICLE_PRESETS.some((p) => p.id === 'tir_standard'));
assert.ok(VEHICLE_PRESETS.some((p) => p.id === 'tir_mega'));
assert.ok(VEHICLE_PRESETS.some((p) => p.id === 'van_35t'));
assert.ok(
  !VEHICLE_PRESETS.some((p) => p.id.includes('container') || p.id.includes('rigid')),
  'Contentor e rígido retirados',
);

// 2. Cálculo de LDM
// Europalete: (1.20 * 0.80) / 2.40 = 0.40 LDM
const euroLdm = calculateItemLdm(1.2, 0.8, 1);
assert.equal(euroLdm, 0.4, '1 Europalete deve ter 0.4 LDM');

// 2 Europaletes empilháveis em 2 andares: (0.4 * 2) / 2 = 0.4 LDM
const stackedEuroLdm = calculateItemLdm(1.2, 0.8, 2, true, 2);
assert.equal(stackedEuroLdm, 0.4, '2 Europaletes sobrepostas contam 0.4 LDM');

// 3. Modelo do Plano de Carga
const mockTruck = {
  id: 'tr_1',
  company: 'TransNorte',
  plate: 'AA-10-BB',
  driver: 'Manuel Fernandes',
  vehicleType: 'tir_standard',
};

const mockProjects = [{ id: 'proj_1', name: 'Stand Alpha', hall: 'Hall 14', stand: 'B22' }];

const mockItems = [
  {
    id: 'c1',
    truckId: 'tr_1',
    projectId: 'proj_1',
    title: 'Palete Perfis Alumínio',
    lengthM: 1.2,
    widthM: 0.8,
    heightM: 1.5,
    quantity: 4,
    weightKg: 200,
    stowageOrder: 1,
  },
  {
    id: 'c2',
    truckId: 'tr_1',
    projectId: 'proj_1',
    title: 'Caixa de Ferragens',
    lengthM: 1.2,
    widthM: 1.0,
    heightM: 1.0,
    quantity: 2,
    weightKg: 300,
    stowageOrder: 2,
  },
];

const plan = buildTruckCargoPlanModel({
  truck: mockTruck,
  cargoItems: mockItems,
  projects: mockProjects,
});

assert.equal(plan.items.length, 2);
assert.equal(plan.vehicleLength, 13.6);
// 4 x 0.4 LDM = 1.6 LDM + 2 x ((1.2*1.0)/2.4 = 0.5 LDM) = 1.0 LDM => Total 2.6 LDM
assert.equal(plan.totalLdm, 2.6);
assert.equal(plan.totalWeightKg, 4 * 200 + 2 * 300); // 1400 kg
assert.equal(plan.isOverLdm, false);
assert.equal(plan.isOverWeight, false);

const summaryText = formatCargoPlanSummaryText(plan, 'Construmat 2026');
assert.ok(summaryText.includes('PLANO DE CARGA & LDM'));
assert.ok(summaryText.includes('TransNorte'));
assert.ok(summaryText.includes('2.6 / 13.6 m LDM'));
assert.ok(summaryText.includes('Stand Alpha'));

console.log('fair-cargo-planner-smoke: OK');
