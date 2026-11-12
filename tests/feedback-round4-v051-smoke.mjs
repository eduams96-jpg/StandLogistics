import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { adjudicationEmailSubject, adjudicationEmailHtml, adjudicationTableHtml, generateTransportAdjudicationEmail, rubricStandLines, buildCostRubricsTable, signatureHtml } from '../public/modules/fair-quality-impact.js';
import { roomingGridHtml, suggestRooms, roomsTotal, personDates, roomSlots } from '../public/modules/rooming-grid.js';
import { groupTravelLegs, hotelDatesFromLegs } from '../public/modules/travel-roundtrip.js';
import { buildTripAdjudicationRows, tripAdjudicationTableHtml } from '../public/modules/trip-adjudication-map.js';
import { accommodationRooms } from '../public/modules/operational-runtime.js';
import { buildRoomingListModel, roomingExcelTableHtml } from '../public/modules/fair-printables.js';
import { briefcaseSectionsHtml } from '../public/modules/fair-offline-briefcase.js';

const root = path.resolve(import.meta.dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

// Setas das listas: o mousedown na seta não pode tirar o foco ao campo (senão o menu abre e fecha logo)
{
  const src = read('public/modules/fair-form-helpers.js');
  assert.ok(src.includes("toggle.addEventListener('mousedown', e => e.preventDefault())"));
  assert.ok(src.includes('if (document.activeElement === input) return;'));
}

// Minuta: assunto "Adjudicação <Feira> <Mês> <Ano>", só e-mail, quadros, notas sem maiúsculas, assinatura
{
  const fair = { name: 'Exporiva', buildStart: '2027-01-20T08:00', venue: 'Expo Póvoa', city: 'Póvoa de Varzim' };
  assert.equal(adjudicationEmailSubject(fair), 'Adjudicação Exporiva Janeiro 2027');
  const rows = [{ service: 'Exportação', transport: '1 Camião', unloadDate: '2027-01-20', price: 2000 }, { service: 'Importação', transport: '1 Camião', loadDate: '2027-01-27', price: 2100 }];
  const html = adjudicationEmailHtml({ rows, fair, signature: 'Com os melhores cumprimentos,\nEduardo Machado\n---\nAviso legal' });
  assert.ok(html.includes('Vimos por este meio confirmar a adjudicação'));
  assert.ok(html.includes('<table') && html.includes('VALOR TOTAL') && html.includes('Morada da Feira'));
  assert.ok(html.includes('matrícula do reboque assim que possível'));
  assert.ok(!/IRREVOG|LACRADO|SEMPRE/.test(html), 'notes must not be in caps');
  assert.ok(html.includes('Eduardo Machado') && html.includes('font-size:9px'), 'signature with small legal notice');
  const table = adjudicationTableHtml({ rows, fair });
  assert.ok(table.includes('width:auto') && !table.includes('width:100%'), 'table must not stretch the e-mail');
  assert.ok(!read('public/modules/fair-quality-impact.js').includes('waAdjudicationBtn'), 'no WhatsApp in the adjudication e-mail');
  const text = generateTransportAdjudicationEmail({ fair, truck: {} });
  assert.ok(text.startsWith('Assunto: Adjudicação Exporiva Janeiro 2027'));
  assert.ok(signatureHtml('A\n---\nB').includes('font-size:9px'));
}

// Apuramento: várias linhas por rubrica, incluindo valor geral da feira (sem stand)
{
  const budgets = [
    { fairId: 'f1', category: 'Camiões', amount: 1500, projectId: 'p1', isStandBudget: true, description: 'Camiões · Stand A' },
    { fairId: 'f1', category: 'Camiões', amount: 1100, projectId: 'p2', isStandBudget: true, description: 'Camiões · Stand B' },
    { fairId: 'f1', category: 'Camiões', amount: 400, projectId: '', isStandBudget: true, description: 'Camiões · Geral da feira' }
  ];
  assert.equal(rubricStandLines(budgets, 'f1', 'Camiões').length, 3);
  const row = buildCostRubricsTable({ budgets, costs: [] }).find(r => r.label === 'Camiões');
  assert.equal(row.budgeted, 3000);
  assert.deepEqual(row.stands.map(s => s.label), ['Stand A', 'Stand B', 'Geral da feira']);
}

// Quadro de quartos na ficha da Feira
{
  assert.equal(roomSlots('TWIN'), 2);
  const rooms = suggestRooms(['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(rooms.map(r => r.type), ['TWIN', 'TRIPLE']);
  const stay = { id: 's1', hotel: 'Hotel Mar', checkin: '2027-01-20', checkout: '2027-01-27', workerIds: ['a', 'b', 'x'] };
  const roomList = [{ id: 'r1', type: 'TWIN', label: 'Quarto 1', workerIds: ['a', 'b'], price: 180, dates: { b: { checkin: '2027-01-21', checkout: '2027-01-27' } } }];
  assert.equal(roomsTotal(roomList), 180);
  assert.deepEqual(personDates(stay, roomList[0], 'b'), { checkin: '2027-01-21', checkout: '2027-01-27' });
  assert.deepEqual(personDates(stay, roomList[0], 'a'), { checkin: '2027-01-20', checkout: '2027-01-27' });
  const html = roomingGridHtml(stay, { rooms: roomList, people: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Bruno' }, { id: 'x', name: 'Xico' }] });
  assert.ok(html.includes('rowspan="2"') && html.includes('data-rg-price') && html.includes('Sem quarto: Xico'));
  // o helper comum não pode perder valor e datas por pessoa
  const kept = accommodationRooms({ rooms: roomList })[0];
  assert.equal(kept.price, 180);
  assert.equal(kept.dates.b.checkin, '2027-01-21');
  // a Rooming List do hotel usa as datas individuais
  const model = buildRoomingListModel({ stays: [{ ...stay, rooms: roomList }], workers: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Bruno' }] });
  assert.ok(roomingExcelTableHtml(model, { fmtDate: v => v }).includes('2027-01-21'));
  assert.ok(!read('public/modules/fair-project-ui.js').includes('id="fairRoomPlanner"'), 'no extra planner click needed');
}

// Nova Deslocação: escalas, datas do hotel a partir dos voos
{
  const rows = [
    { workerId: 'a', out: { flight: 'TP432', date: '2027-01-19', from: 'OPO', via: 'LIS', to: 'CDG' }, ret: { date: '2027-01-28' } },
    { workerId: 'b', out: { flight: 'TP432', date: '2027-01-19', from: 'OPO', via: 'LIS', to: 'CDG' }, ret: { date: '2027-01-27' } }
  ];
  const out = groupTravelLegs(rows, 'out');
  assert.equal(out.length, 1);
  assert.equal(out[0].stopover, 'LIS');
  assert.deepEqual(hotelDatesFromLegs(rows), { checkin: '2027-01-19', checkout: '2027-01-28' });
}

// Mapa de adjudicação: voos, hotel e rent-a-car num só quadro
{
  const rows = buildTripAdjudicationRows({
    travels: [{ id: 't1', type: 'Voo Ida', flightNumber: 'TP432', date: '2027-01-19', origin: 'OPO', stopover: 'LIS', destination: 'CDG', workerIds: ['a'], costAmount: 1200, status: 'Em Cotação' }],
    stays: [{ id: 's1', hotel: 'Ibis', checkin: '2027-01-19', checkout: '2027-01-28', rooms: [{ type: 'TWIN' }], workerIds: ['a'], costAmount: 1800, status: 'Adjudicado' }],
    vans: [{ id: 'v1', docType: 'support_van', ownership: 'Aluguer (Rent-a-Car)', rentalCompany: 'Europcar', rentalCost: 450 }, { id: 'v2', docType: 'support_van', ownership: 'Própria da Empresa' }],
    workers: [{ id: 'a', name: 'Ana' }]
  });
  assert.deepEqual(rows.map(r => r.section), ['Voos', 'Hotel', 'Rent-a-car']);
  assert.ok(rows[0].detail.includes('via LIS'));
  const html = tripAdjudicationTableHtml(rows);
  assert.ok(html.includes('3.450,00') || html.includes('3450'), 'grand total');
}

// Mala: a Feira não mostra "horário por definir"
{
  const sec = briefcaseSectionsHtml({ fair: { name: 'X', eventStart: '2027-01-23', eventEnd: '2027-01-26' } });
  const feira = sec.stands.split('<b>Feira</b>')[1].split('</div>')[0];
  assert.ok(!feira.includes('horário por definir'));
}

// Sugestões implementadas: Mapa de Controlo, lembrete de matrícula, e-mail da Rooming List, alerta a 85%
{
  const cm = await import('../public/modules/control-map.js');
  const items = [['Equipa', 'ok', 'ok'], ['Transportes', 'warn', '0/1 adjudicados'], ['Documentação', 'bad', '1 em falta']];
  assert.equal(cm.overallHealth(items).state, 'bad');
  const d = {
    fair: { name: 'Exporiva', buildStart: '2027-01-20' },
    task: [{ title: 'Enviar planta', due: '2027-01-10', state: 'Por fazer' }, { title: 'Feito', due: '2027-01-11', state: 'Concluído' }],
    truck: [{ company: 'Lousada', date: '2027-01-15', status: 'Adjudicado', plate: '' }],
    fair_team: [{ workerId: 'a', badgeStatus: 'Por pedir' }]
  };
  const dl = cm.upcomingDeadlines(d, { today: '2027-01-08' });
  assert.deepEqual(dl.map(x => x.text), ['Enviar planta', 'Camião Lousada: sem matrícula', '1 passe de montagem por emitir (3 dias antes)', 'Início Montagem']);
assert.equal(cm.upcomingDeadlines(d, { today: '2027-01-08', days: 5 }).length, 1);
  const dl2 = cm.upcomingDeadlines(d, { today: '2027-01-12', days: 14 });
  assert.ok(dl2.some(x => /passe/.test(x.text)) && dl2.some(x => x.text === 'Início Montagem'));
  assert.ok(cm.upcomingDeadlines(d, { today: '2027-01-12' }).find(x => x.text === 'Enviar planta').late);
  const html = cm.controlMapSectionHtml(items, { d });
  assert.ok(html.includes('data-control-fix="#fairFreightQuotesBtn"') && html.includes('Próximos 14 dias') && html.includes('Crítico'));
  assert.ok(!html.includes('data-control-fix="#fairStaffingEdit"'), 'no fix button for areas already ok');
  assert.ok(cm.controlSummaryText(d.fair, items, dl).startsWith('Exporiva — Estado geral: 🔴 Crítico'));
}
{
  const { ensurePlateReminder, plateReminderTitle } = await import('../public/modules/fair-quality-impact.js');
  const posted = [];
  const api = async (url, o = {}) => { if (o.method === 'POST') { posted.push(o.json); return { item: o.json }; } return { items: posted.map(x => ({ ...x })) }; };
  await ensurePlateReminder({ fairId: 'f1', vendor: 'Lousada', api, today: new Date('2027-01-01T12:00:00Z') });
  await ensurePlateReminder({ fairId: 'f1', vendor: 'Lousada', api });
  assert.equal(posted.length, 1, 'one reminder per carrier');
  assert.equal(posted[0].title, plateReminderTitle('Lousada'));
  assert.equal(posted[0].due, '2027-01-03');
}
{
  const { roomingEmailHtml, roomingEmailSubject, buildRoomingListModel: build } = await import('../public/modules/fair-printables.js');
  const { signatureHtml: sig } = await import('../public/modules/fair-quality-impact.js');
  assert.equal(roomingEmailSubject({ name: 'Exporiva' }, { checkin: '2027-01-19' }), 'Rooming List Exporiva Janeiro 2027');
  const m = build({ fair: { name: 'Exporiva' }, stays: [{ id: 's', hotel: 'Ibis', checkin: '2027-01-19', checkout: '2027-01-28', rooms: [{ type: 'TWIN', workerIds: ['a'] }] }], workers: [{ id: 'a', name: 'Ana' }] });
  const html = roomingEmailHtml(m, { signature: 'Eduardo\n---\nAviso', signatureHtml: sig });
  assert.ok(html.includes('width:auto') && html.includes('Ana') && html.includes('1 TWIN') && html.includes('Eduardo'));
}
assert.ok(read('app/automations.mjs').includes('budgetWarningPct:85'));
assert.ok(read('public/modules/travel-ui.js').includes("if(status[k]==='Por tratar')status[k]='Emitida'"));

console.log('PASS feedback-round4-v051-smoke');
