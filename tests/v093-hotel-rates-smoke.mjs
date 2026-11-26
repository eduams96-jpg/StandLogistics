import assert from 'node:assert/strict';
import {
  hasPricing,
  hasRates,
  nightlyBreakdown,
  normalizeRates,
  rateFor,
  roomCost,
} from '../public/modules/hotel-rates.js';

// v0.93 (1.10/1.11): preço por noite editável e taxa turística limitada às primeiras N noites de cada pessoa.
const r = { SINGLE: 65, tax: 2, overrides: { '2027-06-05': { SINGLE: 90 } }, taxMaxNights: 7 };
const single = { type: 'SINGLE', slots: [{ workerId: 'c', checkin: '2027-06-04', checkout: '2027-06-19' }] };
// 15 noites: 14×65 + 90 = 1000; taxa 7 noites × 2 = 14
assert.deepEqual(roomCost(single, r), { nights: 15, rate: 65, stay: 1000, tax: 14, total: 1014 });
assert.equal(rateFor('SINGLE', r, '2027-06-05'), 90);
assert.equal(rateFor('SINGLE', r, '2027-06-06'), 65);
assert.equal(rateFor('SINGLE', r), 65);
assert.equal(nightlyBreakdown([single], r).rows[1].byType.SINGLE, 90);
assert.equal(nightlyBreakdown([single], r).totals.tax, 14);

// Normalização: valores inválidos descartados, vírgula decimal aceite, 0 = todas as noites.
const n = normalizeRates({
  SINGLE: 65,
  overrides: { '2027-06-05': { single: '90,5', TWIN: 0 }, lixo: { SINGLE: 5 }, '2027-06-06': {} },
  taxMaxNights: '7.9',
});
assert.deepEqual(n.overrides, { '2027-06-05': { SINGLE: 90.5 } });
assert.equal(n.taxMaxNights, 7);
assert.equal(normalizeRates({}).taxMaxNights, 0);
assert.deepEqual(normalizeRates({}).overrides, {});
assert.deepEqual(normalizeRates(normalizeRates(r)), normalizeRates(r), 'idempotente');

// Taxa por pessoa: cada pessoa conta as suas primeiras N noites (chegadas desfasadas).
const twin = {
  type: 'TWIN',
  slots: [
    { workerId: 'a', checkin: '2027-06-04', checkout: '2027-06-10' },
    { workerId: 'b', checkin: '2027-06-08', checkout: '2027-06-14' },
  ],
};
const t = roomCost(twin, { TWIN: 100, tax: 1, taxMaxNights: 4 });
assert.equal(t.nights, 10);
assert.equal(t.tax, 8, '2 pessoas × 4 noites');
// DOUBLE sem tarifa própria: override do tipo DOUBLE aplica-se por cima da tarifa TWIN.
assert.equal(
  rateFor('DOUBLE', { TWIN: 130, overrides: { '2027-06-05': { DOUBLE: 150 } } }, '2027-06-05'),
  150,
);
assert.equal(rateFor('DOUBLE', { TWIN: 130 }, '2027-06-05'), 130);
// Arredondamento a cêntimos e tipo sem tarifa base mas com preços por noite.
assert.equal(
  normalizeRates({ overrides: { '2027-06-05': { SINGLE: 90.456, TWIN: 0.001 } } }).overrides['2027-06-05']
    .SINGLE,
  90.46,
);
assert.equal(
  normalizeRates({ overrides: { '2027-06-05': { TWIN: 0.001 } } }).overrides['2027-06-05'],
  undefined,
);
const onlyOv = { overrides: { '2027-06-05': { SINGLE: 90 }, '2027-06-06': { SINGLE: 80 } } };
assert.ok(!hasRates(onlyOv) && hasPricing(onlyOv) && !hasPricing({ tax: 2 }));
assert.deepEqual(roomCost(single, onlyOv), { nights: 15, rate: 0, stay: 170, tax: 0, total: 170 });
console.log('v093-hotel-rates smoke OK');
