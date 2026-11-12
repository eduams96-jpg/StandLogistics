// Núcleo do modelo único "O que falta" (public/modules/fair-status/): fase, plurais, agregação, ordenação.
import assert from 'node:assert/strict';
import { fairStatus, currentPhase } from '../public/modules/fair-status/index.js';
import { pl, addDays } from '../public/modules/fair-status/text.js';
import { AREAS, registerRule, clearTestRules } from '../public/modules/fair-status/areas/index.js';

const today = '2026-11-12';

// currentPhase — tabela da spec §2, pela ordem.
assert.equal(currentPhase({ name: 'X' }, today, { hasAwardedCost: false }), 'orcamentar');
assert.equal(
  currentPhase({ eventStart: '2027-03-01', buildStart: '2027-02-26' }, today, { hasAwardedCost: false }),
  'orcamentar',
);
assert.equal(
  currentPhase({ eventStart: '2027-03-01', buildStart: '2027-02-26' }, today, { hasAwardedCost: true }),
  'preparar',
);
assert.equal(currentPhase({ eventStart: '2026-12-01' }, today, { hasAwardedCost: false }), 'preparar');
assert.equal(
  currentPhase({ buildStart: '2026-11-10', eventStart: '2026-11-14', eventEnd: '2026-11-16' }, today, {}),
  'montar',
);
assert.equal(currentPhase({ eventStart: '2026-11-12' }, today, {}), 'feira');
assert.equal(currentPhase({ eventStart: '2026-11-10', eventEnd: '2026-11-13' }, today, {}), 'feira');
assert.equal(currentPhase({ eventStart: '2026-11-01', eventEnd: '2026-11-03' }, today, {}), 'fechar');

// Texto
assert.equal(pl(1, 'bilhete', 'bilhetes'), '1 bilhete');
assert.equal(pl(2, 'bilhete', 'bilhetes'), '2 bilhetes');
assert.equal(pl(0, 'bilhete', 'bilhetes'), '0 bilhetes');
assert.equal(addDays('2026-11-30', 2), '2026-12-02');

// Feira só com nome: não rebenta, 10 áreas, fase orcamentar.
const empty = fairStatus({ fair: { name: 'X' } }, { today });
assert.equal(empty.fase, 'orcamentar');
assert.equal(empty.semaforo.total, 10);
assert.equal(AREAS.length, 10);
assert.ok(Array.isArray(empty.pendencias));

// Agregação e ordenação com regras de teste.
clearTestRules();
registerRule('transportes', () => [
  { area: 'transportes', fase: 'preparar', texto: 'sem prazo', prazo: '', gravidade: 'atencao', abrir: {} },
  {
    area: 'transportes',
    fase: 'preparar',
    texto: 'prazo tarde',
    prazo: '2026-12-20',
    gravidade: 'atencao',
    abrir: {},
  },
]);
registerRule('equipa', () => [
  { area: 'equipa', fase: 'fechar', texto: 'outra fase', prazo: '', gravidade: 'info', abrir: {} },
  { area: 'equipa', fase: 'fechar', texto: 'atrasada', prazo: '2026-11-01', gravidade: 'critico', abrir: {} },
]);
const s = fairStatus({ fair: { eventStart: '2026-12-05' } }, { today });
assert.equal(s.fase, 'preparar');
assert.deepEqual(
  s.pendencias.map((p) => p.texto),
  ['atrasada', 'prazo tarde', 'sem prazo', 'outra fase'],
);
assert.equal(s.areas.equipa.estado, 'bad');
assert.equal(s.areas.transportes.estado, 'warn');
assert.equal(s.areas.viagens.estado, 'ok');
assert.deepEqual(s.semaforo, { estado: 'bad', label: 'Crítico', ok: 8, total: 10 });
clearTestRules();

console.log('PASS fair-status-smoke');
