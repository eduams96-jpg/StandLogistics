import assert from 'node:assert/strict';
import {
  cardsFromTravels,
  legsFromCards,
  cardTotal,
  mergeableGroups,
  mergeCards,
  inverseCards,
  boardSummary,
  flightChanged,
  cardKey,
  validDateTime,
} from '../public/modules/flight-cards.js';
import { groupTravelLegs } from '../public/modules/travel-leg-groups.js';
import { persistRoundTripBoard, sameRecord } from '../public/modules/travel-roundtrip-sync.js';

// v0.93 (2A): modelo puro dos cartões de voo.
const rec = (o = {}) => ({
  id: 'r1',
  type: 'Voo Ida',
  date: '2026-12-01',
  time: '08:00',
  arrivalTime: '10:30',
  flightNumber: 'TP123',
  origin: 'LIS',
  destination: 'FRA',
  workerIds: ['a', 'b', 'c'],
  passengerStatus: { a: 'Por tratar', b: 'Emitida', c: 'Por tratar' },
  passengerPrices: { a: 150, b: 150, c: 180 },
  status: 'Em Cotação',
  costAmount: 480,
  company: 'TAP',
  ref: 'X1',
  supplierId: 's1',
  ...o,
});

// (a)
const cards = cardsFromTravels([
  rec(),
  rec({ id: 'r2', type: 'Voo Volta', flightNumber: 'TP124', origin: 'FRA', destination: 'LIS' }),
]);
assert.equal(cards.length, 2);
assert.equal(cards[0].leg, 'out');
assert.equal(cards[1].leg, 'ret');
assert.equal(cards[0].price, 150);
assert.equal(cardTotal(cards[0]), 480);
assert.equal(cards[0].recordId, 'r1');
const old = cardsFromTravels([
  { id: 'o1', type: 'Voo Ida', from: 'LIS', to: 'OPO', workerIds: ['a', 'b'], costAmount: 200 },
]);
assert.equal(old[0].origin, 'LIS');
assert.equal(old[0].destination, 'OPO');
assert.equal(old[0].price, 100);
assert.equal(cardTotal(old[0]), 200);

// (b)
const rows = [
  {
    workerId: 'a',
    adjudicated: false,
    prices: { out: 150 },
    out: { flight: 'TP123', date: '2026-12-01', from: 'LIS', to: 'FRA', time: '08:00', arrivalTime: '10:30' },
  },
  {
    workerId: 'b',
    adjudicated: false,
    prices: { out: 150 },
    out: { flight: 'TP123', date: '2026-12-01', from: 'LIS', to: 'FRA', time: '08:00', arrivalTime: '10:30' },
  },
  {
    workerId: 'c',
    adjudicated: false,
    prices: { out: 180 },
    out: { flight: 'TP123', date: '2026-12-01', from: 'LIS', to: 'FRA', time: '08:00', arrivalTime: '10:30' },
  },
];
const [legOut, legRet] = legsFromCards(cards);
assert.deepEqual([legOut.key, legOut.type, legOut.label], ['out', 'Voo Ida', 'Ida']);
assert.deepEqual([legRet.key, legRet.type, legRet.label], ['ret', 'Voo Volta', 'Volta']);
const expected = groupTravelLegs(rows, 'out')[0];
const got = legOut.groups[0];
assert.deepEqual(got.workerIds, expected.workerIds);
assert.deepEqual(got.passengerPrices, expected.passengerPrices);
assert.equal(got.legTotal, expected.legTotal);
assert.equal(got.flightNumber, expected.flightNumber);
assert.equal(got.adjudicated, false);
assert.equal(legRet.groups.length, 1);

// (c)
const one = (id, wid, price, extra = {}) =>
  rec({
    id,
    workerIds: [wid],
    passengerStatus: {},
    passengerPrices: { [wid]: price },
    costAmount: price,
    ...extra,
  });
const pair = cardsFromTravels([one('p1', 'a', 150, { ref: 'R1' }), one('p2', 'b', 180, { ref: 'R2' })]);
const groups = mergeableGroups(pair);
assert.equal(groups.length, 1);
assert.deepEqual(groups[0].sort(), pair.map((c) => c.id).sort());
const adjPair = cardsFromTravels([one('p1', 'a', 150), one('p2', 'b', 180, { status: 'Adjudicado' })]);
assert.deepEqual(mergeableGroups(adjPair), []);
const merged = mergeCards(pair, groups[0]);
assert.equal(merged.length, 1);
assert.equal(merged[0].price, 150);
assert.equal(merged[0].passengerPrices.b, 180);
assert.deepEqual(merged[0].workerIds, ['a', 'b']);
assert.equal(merged[0].ref, 'R1 / R2');
assert.equal(cardTotal(merged[0]), 330);

// (d)
const inv = inverseCards(cards.filter((c) => c.leg === 'out'));
assert.equal(inv.length, 1);
assert.equal(inv[0].leg, 'ret');
assert.equal(inv[0].origin, 'FRA');
assert.equal(inv[0].destination, 'LIS');
assert.equal(inv[0].date, '');
assert.equal(inv[0].flightNumber, '');
assert.equal(inv[0].recordId, null);
assert.deepEqual(inv[0].workerIds, ['a', 'b', 'c']);

// (e)
const team = ['a', 'b', 'c', 'd'];
const board = [
  { ...cards[0], workerIds: ['a', 'b', 'c'] },
  { ...cards[1], workerIds: ['a', 'b'] },
];
const sum = boardSummary(board, team, 2);
assert.equal(sum.people, 4);
assert.equal(sum.withOut, 3);
assert.equal(sum.withoutOut.length, 1);
assert.deepEqual(sum.withoutOut, ['d']);
assert.equal(sum.withoutRet.length, 2);
assert.equal(sum.rooms, 2);
assert.equal(sum.total, 480 + 300);
console.log('v093-flight-cards-smoke OK');

// Polimento: estado por pessoa, preço 0 explícito, volta, voos diferentes.
{
  const mk = (id, wid, price, st) =>
    rec({
      id,
      workerIds: [wid],
      passengerStatus: { [wid]: st },
      passengerPrices: price ? { [wid]: price } : {},
      costAmount: price,
    });
  const cs = cardsFromTravels([mk('m1', 'a', 150, 'Por tratar'), mk('m2', 'b', 0, 'Emitida')]);
  const m = mergeCards(cs, ['m1', 'm2']);
  assert.equal(m[0].passengerPrices.b, 0);
  assert.equal(cardTotal(m[0]), 150);
  const g = legsFromCards(m)[0].groups[0];
  assert.equal(g.passengerStatus.b, 'Emitida');
  assert.equal(g.legTotal, 150);
  // Ledger P1: o 0 explícito grava-se e volta a ler-se.
  assert.equal(g.passengerPrices.b, 0);
  const back = cardsFromTravels([
    { id: 'z', type: 'Voo Ida', workerIds: ['a', 'b'], passengerPrices: g.passengerPrices },
  ]);
  assert.equal(back[0].passengerPrices.b, 0);
  assert.equal(back[0].price, 150);
  assert.equal(cardTotal(back[0]), 150);
  assert.equal(flightChanged(back[0], { ...back[0] }), false);
  assert.equal(flightChanged(back[0], { ...back[0], workerIds: ['a'] }), true);
  const base = { ...back[0], passengerPrices: { b: 0 } };
  assert.equal(flightChanged(base, { ...base, price: 160 }), true);
  assert.equal(
    flightChanged(back[0], { ...back[0], passengerPrices: { ...back[0].passengerPrices, b: 10 } }),
    true,
  );
  const rg = legsFromCards(cards)[1].groups[0];
  assert.equal(rg.flightNumber, 'TP124');
  assert.equal(rg.origin, 'FRA');
  assert.equal(rg.destination, 'LIS');
  assert.deepEqual(rg.workerIds, ['a', 'b', 'c']);
  assert.equal(rg.legTotal, 480);
  assert.deepEqual(
    mergeableGroups(cardsFromTravels([one('d1', 'a', 150), one('d2', 'b', 150, { flightNumber: 'TP999' })])),
    [],
  );
}
console.log('v093-flight-cards-smoke polish OK');

// Revisão (ronda 1): abrir e gravar sem mexer não muda o registo nem o custo.
{
  const single = cardsFromTravels([{ id: 's1', type: 'Voo Volta', workerId: 'z', costAmount: 90 }])[0];
  assert.deepEqual(single.workerIds, ['z']);
  assert.equal(cardTotal(single), 90);

  // Preços todos iguais gravados por pessoa voltam como preço do voo: mudar o preço do cartão mexe no total.
  const same = cardsFromTravels([
    { id: 'e1', type: 'Voo Ida', workerIds: ['a', 'b'], passengerPrices: { a: 150, b: 150 } },
  ])[0];
  assert.deepEqual(same.passengerPrices, {});
  assert.equal(cardTotal({ ...same, price: 160 }), 320);
  assert.notEqual(cardKey({ ...same, price: 160 }), cardKey(same));

  // 100 € para 3 pessoas: gravar sem mudar nada não escreve; mudar só o n.º do voo mantém 100 € (não 99,99).
  const calls = [];
  const api = async (path, opt = {}) => (
    calls.push([path, opt.method || 'GET', opt.json]),
    { item: opt.json }
  );
  const rec = {
    id: 't3',
    fairId: 'f',
    type: 'Voo Ida',
    workerIds: ['a', 'b', 'c'],
    costAmount: 100,
    status: 'Em Cotação',
  };
  const save = (cards) =>
    persistRoundTripBoard({
      fid: 'f',
      api,
      costs: [],
      legs: legsFromCards(cards),
      rawRows: [],
      activeTravels: [rec],
      activeStays: [],
      activeCars: [],
      hotelSup: [],
      hotelPayloads: [],
      desiredCars: [],
      fields: { costAmount: 0 },
    });
  const third = cardsFromTravels([rec]);
  await save(third);
  assert.deepEqual(
    calls.filter((c) => c[0].startsWith('/records/travel')),
    [],
    'gravar sem mexer escreveu o voo',
  );
  await save([{ ...third[0], flightNumber: 'TP9' }]);
  const patch = calls.find((c) => c[1] === 'PATCH');
  assert.equal(patch?.[2].costAmount, 100);
  assert.equal(patch?.[2].flightNumber, 'TP9');
}
console.log('v093-flight-cards-smoke review OK');

// Revisão (ronda 3): registos fora do formato, hotel e rent-a-car sem mudanças não se reescrevem.
{
  const odd = cardsFromTravels([
    { id: 'o', type: 'Voo Ida', workerIds: ['a', 'a', 'b'], passengerPrices: { a: 33.333, b: 50 } },
  ])[0];
  assert.deepEqual(odd.workerIds, ['a', 'b']);
  assert.equal(cardTotal(odd), 83.33);
  const ui = { ...odd, passengerPrices: { ...odd.passengerPrices } };
  assert.equal(cardKey(ui), cardKey(odd));
  assert.equal(flightChanged(odd, ui), false);

  assert.equal(sameRecord({ a: '', n: 0, x: { b: 1 } }, { a: null, n: '', x: { b: '1' } }), true);
  assert.equal(sameRecord({ a: 'x' }, { a: 'y' }), false);
  assert.equal(sameRecord({ ids: ['a'] }, { ids: ['b'] }, ['ids']), true);

  const calls = [];
  const api = async (path, opt = {}) => (calls.push([path, opt.method || 'GET']), { item: opt.json });
  const rooms = [
    { id: 'r1', type: 'SINGLE', label: 'Quarto 1', workerIds: ['a'], adjudicated: false, price: 200 },
  ];
  const stay = {
    id: 'h1',
    fairId: 'f',
    supplierId: '',
    hotel: 'Ibis',
    checkin: '2027-03-01',
    checkout: '2027-03-04',
    costAmount: 200,
    adjudicatedAmount: 0,
    status: 'Em Cotação',
    workerIds: ['a'],
    rooms,
  };
  const car = {
    id: 'c1',
    fairId: 'f',
    docType: 'support_van',
    ownership: 'Aluguer (Rent-a-Car)',
    rentalCompany: 'Europcar',
    rentalCost: 150,
    pickupDate: '2027-03-01',
    returnDate: '2027-03-04',
    passengerIds: ['z'],
    status: 'Em Cotação',
  };
  const done = await persistRoundTripBoard({
    fid: 'f',
    api,
    costs: [],
    legs: legsFromCards([]),
    rawRows: [{ workerId: 'a' }],
    activeTravels: [],
    activeStays: [stay],
    activeCars: [car],
    hotelSup: [],
    hotelPayloads: [
      {
        stayId: 'h1',
        hotel: 'Ibis',
        checkin: '2027-03-01',
        checkout: '2027-03-04',
        costAmount: 200,
        adjudicatedCost: 0,
        hasAdjudicated: false,
        allAdjudicated: false,
        workerIds: ['a'],
        rooms,
      },
    ],
    desiredCars: [
      {
        id: 'c1',
        company: 'Europcar',
        vanType: '',
        pickupDate: '2027-03-01',
        pickupTime: '',
        pickupLocation: '',
        returnDate: '2027-03-04',
        returnTime: '',
        returnLocation: '',
        ref: '',
        cost: 150,
        adjudicated: false,
      },
    ],
    fields: { costAmount: 0 },
  });
  assert.deepEqual(calls, [], `escreveu sem mudanças: ${JSON.stringify(calls)}`);
  assert.deepEqual(done, []);
}
console.log('v093-flight-cards-smoke round3 OK');

// round4: datas/horas bem formadas mas impossíveis não rebentam e não cabem num campo de data/hora.
for (const v of ['2026-13-01', '2026-02-32', '2026-00-10', '2026-02-30', '2025-02-29', '8:35', 'x']) {
  assert.equal(validDateTime('date', v), false, v);
}
for (const v of ['2026-02-28', '2028-02-29', '2026-12-31']) assert.equal(validDateTime('date', v), true, v);
for (const v of ['25:00', '12:60', '24:00', '8:35', '12:00:60'])
  assert.equal(validDateTime('time', v), false, v);
for (const v of ['00:00', '23:59', '10:30:15']) assert.equal(validDateTime('time', v), true, v);
console.log('v093-flight-cards-smoke round4 OK');

// Revisão final: eliminar hotel, carro ou voo aparece na mensagem (não «Nada para gravar»).
{
  const calls = [];
  const api = async (path, opt = {}) => (calls.push([path, opt.method || 'GET']), { item: opt.json });
  const done = await persistRoundTripBoard({
    fid: 'f',
    api,
    costs: [],
    legs: legsFromCards([]),
    rawRows: [],
    activeTravels: [{ id: 't1', fairId: 'f', type: 'Voo Ida', workerIds: ['a'] }],
    activeStays: [{ id: 'h1', fairId: 'f', hotel: 'Ibis' }],
    activeCars: [
      { id: 'c1', fairId: 'f', docType: 'support_van', rentalCompany: 'Europcar' },
      { id: 'c2', fairId: 'f', docType: 'support_van', rentalCompany: 'Sixt' },
    ],
    hotelSup: [],
    hotelPayloads: [],
    desiredCars: [],
    fields: { costAmount: 0 },
  });
  assert.deepEqual(done, ['1 voo eliminado', '1 hotel eliminado', '2 carros eliminados']);
  assert.equal(calls.filter((c) => c[1] === 'DELETE').length, 4);
}
console.log('v093-flight-cards-smoke deletions OK');
