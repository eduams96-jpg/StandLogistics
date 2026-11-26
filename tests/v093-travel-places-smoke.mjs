import assert from 'node:assert/strict';
import { travelPlaces } from '../app/travel-places.mjs';
import { filterPlaces } from '../public/modules/place-suggest.js';

// v0.93 (1.12): lista de aeroportos aprendida das viagens.
assert.deepEqual(
  travelPlaces(
    [
      { from: 'Porto', to: 'Paris Orly' },
      { origin: 'porto', destination: 'Milão - Malpensa' },
    ],
    ['Lisboa'],
  ),
  ['Porto', 'Paris Orly', 'Milão - Malpensa', 'Lisboa'],
);

// Sem distinguir maiúsculas/acentos; grafia da primeira ocorrência; vazios ignorados.
assert.deepEqual(
  travelPlaces(
    [{ origin: 'Milão' }, { to: 'MILAO' }, { to: 'Faro' }, { from: '  ', to: null }, null],
    ['faro'],
  ),
  ['Milão', 'Faro'],
);
// Mais usados primeiro.
assert.deepEqual(travelPlaces([{ to: 'A' }, { to: 'B' }, { to: 'B' }]), ['B', 'A']);
// Máx. 200.
const many = Array.from({ length: 300 }, (_, i) => ({ to: `Local ${i}` }));
assert.equal(travelPlaces(many).length, 200);
assert.deepEqual(travelPlaces(undefined), []);

// Filtro do componente: começa-por antes de contém, sem acentos, máx. 8.
assert.deepEqual(filterPlaces(['Faro', 'Porto', 'Aeroporto de Lisboa', 'Paris'], 'po'), [
  'Porto',
  'Aeroporto de Lisboa',
]);
assert.deepEqual(filterPlaces(['Milão - Malpensa'], 'MILA'), ['Milão - Malpensa']);
assert.deepEqual(filterPlaces(['Porto'], 'Porto'), []);
console.log('v093-travel-places-smoke: OK');
