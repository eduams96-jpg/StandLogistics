import assert from 'node:assert/strict';
import { weeklySummaryContent, createWeeklySummary, isoWeekKey } from '../app/weekly-summary.mjs';
import { fairStatus } from '../public/modules/fair-status/index.js';

// Semana ISO
assert.equal(isoWeekKey(new Date(2026, 10, 12)), '2026-W46');
assert.equal(isoWeekKey(new Date(2027, 0, 1)), '2026-W53');

// Conteúdo: só feiras dos próximos 90 dias ou a decorrer, ordenadas por início
const rows = [
  {
    fairId: 'f2',
    name: 'Feira Longe',
    start: '2027-06-01',
    end: '2027-06-05',
    days: 201,
    score: 10,
    readiness: 'setup',
  },
  {
    fairId: 'f1',
    name: 'Batimat 2026',
    city: 'Paris',
    start: '2026-11-30',
    end: '2026-12-04',
    days: 18,
    score: 62,
    readiness: 'attention',
    workers: 4,
    openPoints: 3,
    pendingTravel: 2,
    missingStay: 0,
    missingRoom: 1,
    pendingRfq: 1,
    capaDone: 5,
    capaTotal: 9,
    finance: { budget: 1000, variance: -250 },
  },
  {
    fairId: 'f0',
    name: 'A decorrer',
    start: '2026-11-10',
    end: '2026-11-14',
    days: -2,
    score: 90,
    readiness: 'ready',
    workers: 2,
    finance: {},
  },
  {
    fairId: 'fx',
    name: 'Passada',
    start: '2026-10-01',
    end: '2026-10-03',
    days: -42,
    score: 100,
    readiness: 'ready',
    workers: 2,
  },
];
const data = {
  f1: {
    fair: { buildStart: '2026-11-27' },
    task: [
      { title: 'Pedir eletricidade', due: '2026-11-15', state: 'Por fazer' },
      { title: 'Feita', due: '2026-11-15', state: 'Concluído' },
    ],
    requirement: [],
    travel: [{ type: 'Voo Ida', flightNumber: 'TP432', date: '2026-11-20', status: 'Em Cotação' }],
    accommodation: [],
    truck: [],
    fair_team: [{ workerId: 'w1' }],
  },
  f0: {},
};
const c = weeklySummaryContent(rows, (fid) => data[fid], { today: '2026-11-12' });
assert.equal(c.fairs, 2);
assert.match(c.subject, /Resumo semanal · 2 feiras/);
assert.ok(c.text.indexOf('A decorrer') < c.text.indexOf('Batimat 2026'), 'ordenadas por início');
assert.ok(!c.text.includes('Feira Longe') && !c.text.includes('Passada'));
assert.match(c.text, /Batimat 2026 · Paris — 30\/11\/2026 \(em 18 dias\)/);
assert.match(c.text, /Preparação 62% · Atenção/);
// "Falta:" = pendências (não informativas) do modelo único, no máximo 6 e "e mais N".
const open = fairStatus(data.f1, { today: '2026-11-12' })
  .pendencias.filter((p) => p.gravidade !== 'info')
  .map((p) => p.texto);
assert.ok(open.length > 6, 'o cenário tem mais de 6 pendências');
assert.ok(
  c.text.includes(`   Falta: ${[...open.slice(0, 6), `e mais ${open.length - 6}`].join('; ')}`),
  c.text,
);
assert.match(c.text, /15\/11\/2026 — Pedir eletricidade/);
assert.ok(!c.text.includes('Feita'));
assert.match(c.text, /20\/11\/2026 — Voo Ida TP432 por adjudicar\/emitir/);
assert.match(c.text, /24\/11\/2026 — 1 passe de montagem por emitir/);
assert.match(c.text, /a decorrer até 14\/11\/2026/);
assert.match(c.text, /Nada em falta\./);

// Agendador: dia/hora, uma vez por semana, forçar, falha com nova tentativa
let rules = { weeklyEmail: true, weeklyDay: 1, digestHour: 8, notificationEmail: 'logistica@example.test' },
  sent = [],
  now = new Date(2026, 10, 9, 7, 0),
  fail = false;
const run = createWeeklySummary({
  readRules: () => rules,
  saveRules: (p) => {
    rules = { ...rules, ...p };
  },
  smtpStatus: () => ({ configured: true }),
  content: ({ today }) => ({ subject: 'S ' + today, text: 'T' }),
  sendMail: async (m) => {
    if (fail) throw new Error('smtp_down');
    sent.push(m);
    return { ok: true };
  },
  clock: () => now,
});
assert.equal((await run()).reason, 'not_yet', 'segunda antes da hora');
now = new Date(2026, 10, 9, 9, 0);
assert.equal((await run()).sent, true);
assert.equal(sent.length, 1);
assert.equal(sent[0].subject, 'S 2026-11-09');
assert.equal(rules.lastWeeklyKey, '2026-W46');
now = new Date(2026, 10, 12, 10, 0);
assert.equal((await run()).reason, 'already_sent');
assert.equal((await run({ force: true })).sent, true, 'Enviar agora ignora a semana');
assert.equal(sent.length, 2);
// Programa fechado na segunda: envia na quarta seguinte
now = new Date(2026, 10, 18, 9, 0);
fail = true;
assert.equal((await run()).ok, false);
assert.equal(rules.lastWeeklyStatus, 'failed');
assert.equal((await run()).reason, 'retry_later');
fail = false;
now = new Date(2026, 10, 18, 9, 10);
assert.equal((await run()).sent, true);
assert.equal(rules.lastWeeklyKey, '2026-W47');
// Desativado
rules.weeklyEmail = false;
now = new Date(2026, 10, 23, 9, 0);
assert.equal((await run()).skipped, true);
assert.equal(sent.length, 3);

console.log('PASS weekly-summary-smoke');
