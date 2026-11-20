// Alertas de viagens, alojamento, transporte e orçamento lidos dos modelos (fairPeople, fairTransport,
// fairMoney), com o motor real numa base temporária. Spec 2026-11-18-redesign-3a §6 e §11.1–§11.3.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { addDays, localDay } from '../public/modules/fair-status/text.js';
import { fairPeople } from '../public/modules/people/fair-people.js';
import { fairTransport } from '../public/modules/transport/fair-transport.js';
import { fairMoney } from '../public/modules/money/fair-money.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-automations-models-'));
process.env.STAND_DATA_DIR = path.join(tmp, 'data');
const { db, upsertRecord } = await import('../app/db.mjs');
const { deriveAutomationEvents, syncAutomationEvents, actOnAutomationEvent } =
  await import('../app/automations.mjs');
const { fairWorkspace } = await import('../app/fair-workspace.mjs');

// O id de hoje (v0.58.0), calculado à mão: sha1 das partes, como o eventId de app/automations.mjs.
const handId = (kind, ...parts) =>
  'auto_' +
  createHash('sha1')
    .update([kind, ...parts].join('|'))
    .digest('hex')
    .slice(0, 20);

const today = localDay();
const put = (type, item) => upsertRecord(type, item, null, 'test');
const fair = (id, name, o) => put('fair', { id, name, state: 'Em preparação', isClosed: false, ...o });
const dates = (start, extra = {}) => ({
  buildStart: addDays(today, start),
  eventStart: addDays(today, start + 2),
  eventEnd: addDays(today, start + 4),
  dismantleEnd: addDays(today, start + 5),
  ...extra,
});

try {
  // F1: Ana só tem carro (sem voo); Bruno tem ida e não tem volta; Bruno tem alojamento sem quarto.
  fair('am_f1', 'Feira Pessoas', dates(10));
  put('worker', { id: 'am_w1', name: 'Ana' });
  put('worker', { id: 'am_w2', name: 'Bruno' });
  put('worker', { id: 'am_w3', name: 'Carla' });
  put('fair_team', { id: 'am_t1', fairId: 'am_f1', workerId: 'am_w1' });
  put('fair_team', { id: 'am_t2', fairId: 'am_f1', workerId: 'am_w2' });
  put('travel', {
    id: 'am_car',
    fairId: 'am_f1',
    type: 'Aluguer de Carro',
    date: addDays(today, 9),
    workerIds: ['am_w1'],
    passengerStatus: { am_w1: 'Confirmada' },
  });
  put('travel', {
    id: 'am_ida',
    fairId: 'am_f1',
    type: 'Voo Ida',
    date: addDays(today, 9),
    workerIds: ['am_w2'],
    passengerStatus: { am_w2: 'Emitida' },
  });
  put('accommodation', { id: 'am_s1', fairId: 'am_f1', hotel: 'Hotel', workerIds: ['am_w2'], rooms: [] });

  // F2: Carla sem nenhuma viagem e ninguém com ida; alojamento não aplicável.
  fair('am_f2', 'Feira Sem Idas', dates(12, { preparationApplicability: { accommodation: false } }));
  put('fair_team', { id: 'am_t3', fairId: 'am_f2', workerId: 'am_w3' });

  // F3: volta sem nada, a 10 dias (desmontagem); F4: a 20 dias; F5: volta adjudicada por camião.
  fair('am_f3', 'Feira Volta 10', dates(-1, { dismantleStart: addDays(today, 10) }));
  fair('am_f4', 'Feira Volta 20', dates(5, { dismantleStart: addDays(today, 20) }));
  fair('am_f5', 'Feira Volta Adjudicada', dates(5, { dismantleStart: addDays(today, 10) }));
  put('truck', { id: 'am_tr5', fairId: 'am_f5', leg: 'volta', status: 'Adjudicado', company: 'TransX' });
  // F7: ida com um camião sem adjudicação (em cotação), a 5 dias.
  fair('am_f7', 'Feira Cotação', dates(5));
  put('truck', { id: 'am_tr7', fairId: 'am_f7', leg: 'ida', company: 'TransY' });

  // F6: orçamento 1000; custo 900 sem fatura; fatura de 500 sem custo (não conta no comprometido).
  fair('am_f6', 'Feira Dinheiro', dates(60));
  put('budget', { id: 'am_b6', fairId: 'am_f6', category: 'Geral', amount: 1000 });
  put('cost', { id: 'am_c6', fairId: 'am_f6', category: 'Geral', amount: 900, costStage: 'Gasto' });
  put('invoice', { id: 'am_i6', fairId: 'am_f6', number: 'FT-1', amount: 500, status: 'Recebida' });

  // F8: rubrica oficial acima do orçamento (Hotel 1000 / 1100). F9: categorias fora das 8 contam juntas em
  // "Outras despesas" (orçamento 'Geral' 500, custo 'Extra' 600), como na ficha e no alerta do total.
  fair('am_f8', 'Feira Rubrica', dates(60));
  put('budget', { id: 'am_b8', fairId: 'am_f8', category: 'Hotel', amount: 1000 });
  put('cost', { id: 'am_c8', fairId: 'am_f8', category: 'Hotel', amount: 1100, costStage: 'Gasto' });
  fair('am_f9', 'Feira Outras', dates(60));
  put('budget', { id: 'am_b9', fairId: 'am_f9', category: 'Geral', amount: 500 });
  put('cost', { id: 'am_c9', fairId: 'am_f9', category: 'Extra', amount: 600, costStage: 'Adjudicado' });

  const events = deriveAutomationEvents();
  const of = (fid) => events.filter((e) => String(e.fairId) === fid);
  const titles = (fid) => of(fid).map((e) => e.title);

  // Sem voo de ida (com carro) e o id de hoje
  const miss = events.find((e) => e.id === handId('travel-missing', 'am_f1', 'am_w1'));
  assert.ok(miss, `travel-missing de Ana: ${titles('am_f1').join(' | ')}`);
  assert.equal(miss.title, 'Sem voo de ida · Ana');
  assert.equal(miss.type, 'travel');
  assert.equal(miss.severity, 'medium');
  assert.equal(miss.meta, 'Feira Pessoas · operação em 10 dias');
  assert.ok(!titles('am_f1').includes('Sem voo de ida · Bruno'));

  // Sem voo de volta: Bruno e Ana (a feira já tem uma ida)
  const ret = events.find((e) => e.id === handId('travel-return-missing', 'am_f1', 'am_w2'));
  assert.ok(ret, 'travel-return-missing de Bruno');
  assert.equal(ret.title, 'Sem voo de volta · Bruno');
  assert.equal(ret.severity, 'medium');
  assert.ok(titles('am_f1').includes('Sem voo de volta · Ana'));

  // Ninguém com ida: sem travel-return-missing
  assert.ok(titles('am_f2').includes('Sem voo de ida · Carla'));
  assert.ok(!titles('am_f2').some((t) => t.startsWith('Sem voo de volta')), titles('am_f2').join(' | '));
  // Alojamento não aplicável na F2; na F1 Ana sem alojamento e Bruno sem quarto (ids de hoje)
  assert.ok(!of('am_f2').some((e) => e.type === 'accommodation'));
  assert.ok(events.some((e) => e.id === handId('stay-missing', 'am_f1', 'am_w1')));
  assert.equal(
    events.find((e) => e.id === handId('room-missing', 'am_f1', 'am_w2'))?.title,
    'Quarto por atribuir · Bruno',
  );

  // Transporte por perna
  const leg = (fid, perna) => events.find((e) => e.id === handId('transport-unawarded', fid, perna));
  const v3 = leg('am_f3', 'volta');
  assert.ok(v3, `transport-unawarded volta F3: ${titles('am_f3').join(' | ')}`);
  assert.equal(v3.title, 'Sem transporte de volta · Feira Volta 10');
  assert.equal(v3.severity, 'medium');
  assert.equal(v3.type, 'travel');
  assert.equal(v3.entityType, 'fair');
  assert.equal(v3.dueDate, addDays(today, 10));
  assert.equal(v3.meta, 'Sem cotações nem camiões · volta em 10 dias');
  assert.equal(leg('am_f3', 'ida')?.severity, 'high', 'ida da F3 começou ontem');
  assert.equal(leg('am_f4', 'volta'), undefined, 'volta a 20 dias');
  assert.equal(leg('am_f4', 'ida')?.title, 'Sem transporte de ida · Feira Volta 20');
  const i7 = leg('am_f7', 'ida');
  assert.equal(i7?.title, 'Transporte de ida por adjudicar · Feira Cotação');
  assert.equal(i7.severity, 'high');
  assert.equal(i7.meta, '1 camião · ida em 5 dias');
  assert.equal(leg('am_f5', 'volta'), undefined, 'volta adjudicada');

  // Orçamento: comprometido (custos), não faturas sem custo
  const ws6 = fairWorkspace('am_f6');
  assert.equal(fairMoney(ws6, { today }).totais.comprometido, 900);
  const budget = events.find((e) => e.id === handId('budget', 'am_f6', 'warning'));
  assert.ok(budget, `budget F6: ${titles('am_f6').join(' | ')}`);
  assert.equal(budget.title, 'Orçamento próximo do limite · Feira Dinheiro');
  assert.match(budget.meta.replace(/\s/g, ' '), /^90% · 900,00 € \/ 1000,00 €$/);
  assert.equal(
    events.find((e) => e.id === handId('budget', 'am_f6', 'over')),
    undefined,
  );

  // Categoria acima do orçamento: mesma medida do alerta do total (fairMoney, por rubrica)
  const cat8 = events.find((e) => e.id === handId('budget-category', 'am_f8', 'Hotel'));
  assert.ok(cat8, `budget-category F8: ${titles('am_f8').join(' | ')}`);
  assert.equal(cat8.title, 'Categoria acima do orçamento · Hotel');
  assert.match(cat8.meta.replace(/\s/g, ' '), /^Feira Rubrica · 110% · 1100,00 € \/ 1000,00 €$/);
  const cat9 = events.find((e) => e.id === handId('budget-category', 'am_f9', 'Outras despesas'));
  assert.ok(cat9, `budget-category F9: ${titles('am_f9').join(' | ')}`);
  assert.equal(cat9.title, 'Categoria acima do orçamento · Outras despesas');
  assert.ok(!events.some((e) => e.id === handId('budget-category', 'am_f6', 'Geral')));

  // Nunca um alerta para o que o modelo dá como tratado
  const models = new Map();
  const model = (fid) => {
    if (!models.has(fid)) {
      const ws = fairWorkspace(fid);
      models.set(fid, { people: fairPeople(ws, { today }), transport: fairTransport(ws, { today }) });
    }
    return models.get(fid);
  };
  let checked = 0;
  for (const e of events) {
    const fid = String(e.fairId);
    const wid = String(e.workerId || '');
    const kinds = {
      'travel-missing': () => !model(fid).people.pessoas.find((p) => p.workerId === wid).ida,
      'travel-return-missing': () => {
        const ps = model(fid).people.pessoas;
        return !ps.find((p) => p.workerId === wid).volta && ps.some((p) => p.ida);
      },
      'stay-missing': () => model(fid).people.missingStay.includes(wid),
      'room-missing': () => model(fid).people.roomUnassigned.includes(wid),
    };
    for (const [kind, ok] of Object.entries(kinds)) {
      if (e.id !== handId(kind, fid, wid)) continue;
      assert.ok(ok(), `${kind} contradiz o modelo: ${e.title}`);
      checked++;
    }
    for (const perna of ['ida', 'volta']) {
      if (e.id !== handId('transport-unawarded', fid, perna)) continue;
      const p = model(fid).transport.pernas[perna];
      assert.ok(
        p.aplicavel && ['sem_transporte', 'em_cotacao'].includes(p.estado),
        `${e.title}: ${p.estado}`,
      );
      checked++;
    }
  }
  assert.ok(checked >= 10, `verificados ${checked}`);

  // Estado guardado: resolvido à mão continua resolvido depois de nova verificação
  syncAutomationEvents();
  actOnAutomationEvent(miss.id, 'resolve');
  const again = syncAutomationEvents().events.find((e) => e.id === miss.id);
  assert.equal(again.status, 'resolved');
  assert.equal(again.autoResolved, false);
  assert.equal(again.title, 'Sem voo de ida · Ana');

  console.log(
    `automations-models smoke: ok (${events.length} alertas, ${checked} verificados contra os modelos)`,
  );
} finally {
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
