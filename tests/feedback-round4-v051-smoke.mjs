import assert from 'node:assert/strict';
import {
  adjudicationEmailSubject,
  adjudicationEmailHtml,
  adjudicationTableHtml,
  generateTransportAdjudicationEmail,
} from '../public/modules/transport/adjudication-email.js';
import { signatureHtml } from '../public/modules/email-signature.js';
import { rubricStandLines } from '../public/modules/money/direct-amount.js';
import {
  roomingGridHtml,
  suggestRooms,
  roomsTotal,
  personDates,
  roomSlots,
} from '../public/modules/rooming-grid.js';
import { groupTravelLegs, hotelDatesFromLegs } from '../public/modules/travel-roundtrip.js';
import {
  buildTripAdjudicationRows,
  tripAdjudicationTableHtml,
} from '../public/modules/trip-adjudication-map.js';
import { accommodationRooms } from '../public/modules/operational-runtime.js';
import { buildRoomingListModel, roomingExcelTableHtml } from '../public/modules/fair-printables.js';
import { briefcaseSectionsHtml } from '../public/modules/fair-offline-briefcase.js';

// Setas das listas abrem e mantêm o menu (mousedown não tira o foco): e2e create-fair.

// Minuta: assunto "Adjudicação <Feira> <Mês> <Ano>", só e-mail, quadros, notas sem maiúsculas, assinatura
{
  const fair = {
    name: 'Exporiva',
    buildStart: '2027-01-20T08:00',
    venue: 'Expo Póvoa',
    city: 'Póvoa de Varzim',
  };
  assert.equal(adjudicationEmailSubject(fair), 'Adjudicação Exporiva Janeiro 2027');
  const rows = [
    { service: 'Exportação', transport: '1 Camião', unloadDate: '2027-01-20', price: 2000 },
    { service: 'Importação', transport: '1 Camião', loadDate: '2027-01-27', price: 2100 },
  ];
  const html = adjudicationEmailHtml({
    rows,
    fair,
    signature: 'Com os melhores cumprimentos,\nEduardo Machado\n---\nAviso legal',
  });
  assert.ok(html.includes('Vimos por este meio confirmar a adjudicação'));
  assert.ok(html.includes('<table') && html.includes('VALOR TOTAL') && html.includes('Morada da Feira'));
  assert.ok(html.includes('matrícula do reboque assim que possível'));
  assert.ok(!/IRREVOG|LACRADO|SEMPRE/.test(html), 'notes must not be in caps');
  assert.ok(
    html.includes('Eduardo Machado') && html.includes('font-size:9px'),
    'signature with small legal notice',
  );
  const table = adjudicationTableHtml({ rows, fair });
  assert.ok(
    table.includes('width:920px') && !table.includes('width:auto') && !table.includes('width:100%'),
    'table must keep explicit 920px Outlook width without auto collapse',
  );
  // Sem WhatsApp na minuta de adjudicação: e2e ui-contracts.
  const text = generateTransportAdjudicationEmail({ fair, truck: {} });
  assert.ok(text.startsWith('Assunto: Adjudicação Exporiva Janeiro 2027'));
  assert.ok(signatureHtml('A\n---\nB').includes('font-size:9px'));
}

// Apuramento: várias linhas por rubrica, incluindo valor geral da feira (sem stand)
{
  const budgets = [
    {
      fairId: 'f1',
      category: 'Camiões',
      amount: 1500,
      projectId: 'p1',
      isStandBudget: true,
      description: 'Camiões · Stand A',
    },
    {
      fairId: 'f1',
      category: 'Camiões',
      amount: 1100,
      projectId: 'p2',
      isStandBudget: true,
      description: 'Camiões · Stand B',
    },
    {
      fairId: 'f1',
      category: 'Camiões',
      amount: 400,
      projectId: '',
      isStandBudget: true,
      description: 'Camiões · Geral da feira',
    },
  ];
  assert.equal(rubricStandLines(budgets, 'f1', 'Camiões').length, 3);
}

// Quadro de quartos na ficha da Feira
{
  assert.equal(roomSlots('TWIN'), 2);
  const rooms = suggestRooms(['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(
    rooms.map((r) => r.type),
    ['TWIN', 'TRIPLE'],
  );
  const stay = {
    id: 's1',
    hotel: 'Hotel Mar',
    checkin: '2027-01-20',
    checkout: '2027-01-27',
    workerIds: ['a', 'b', 'x'],
  };
  const roomList = [
    {
      id: 'r1',
      type: 'TWIN',
      label: 'Quarto 1',
      workerIds: ['a', 'b'],
      price: 180,
      dates: { b: { checkin: '2027-01-21', checkout: '2027-01-27' } },
    },
  ];
  assert.equal(roomsTotal(roomList), 180);
  assert.deepEqual(personDates(stay, roomList[0], 'b'), { checkin: '2027-01-21', checkout: '2027-01-27' });
  assert.deepEqual(personDates(stay, roomList[0], 'a'), { checkin: '2027-01-20', checkout: '2027-01-27' });
  const html = roomingGridHtml(stay, {
    rooms: roomList,
    people: [
      { id: 'a', name: 'Ana' },
      { id: 'b', name: 'Bruno' },
      { id: 'x', name: 'Xico' },
    ],
  });
  assert.ok(
    html.includes('rowspan="2"') && html.includes('data-rg-price') && html.includes('Sem quarto: Xico'),
  );
  // o helper comum não pode perder valor e datas por pessoa
  const kept = accommodationRooms({ rooms: roomList })[0];
  assert.equal(kept.price, 180);
  assert.equal(kept.dates.b.checkin, '2027-01-21');
  // a Rooming List do hotel usa as datas individuais
  const model = buildRoomingListModel({
    stays: [{ ...stay, rooms: roomList }],
    workers: [
      { id: 'a', name: 'Ana' },
      { id: 'b', name: 'Bruno' },
    ],
  });
  assert.ok(roomingExcelTableHtml(model, { fmtDate: (v) => v }).includes('2027-01-21'));
  // Sem #fairRoomPlanner na ficha: e2e ui-contracts.
}

// Nova Deslocação: escalas, datas do hotel a partir dos voos
{
  const rows = [
    {
      workerId: 'a',
      out: { flight: 'TP432', date: '2027-01-19', from: 'OPO', via: 'LIS', to: 'CDG' },
      ret: { date: '2027-01-28' },
    },
    {
      workerId: 'b',
      out: { flight: 'TP432', date: '2027-01-19', from: 'OPO', via: 'LIS', to: 'CDG' },
      ret: { date: '2027-01-27' },
    },
  ];
  const out = groupTravelLegs(rows, 'out');
  assert.equal(out.length, 1);
  assert.equal(out[0].stopover, 'LIS');
  assert.deepEqual(hotelDatesFromLegs(rows), { checkin: '2027-01-19', checkout: '2027-01-28' });
}

// Mapa de adjudicação: voos, hotel e rent-a-car num só quadro
{
  const rows = buildTripAdjudicationRows({
    travels: [
      {
        id: 't1',
        type: 'Voo Ida',
        flightNumber: 'TP432',
        date: '2027-01-19',
        origin: 'OPO',
        stopover: 'LIS',
        destination: 'CDG',
        workerIds: ['a'],
        costAmount: 1200,
        status: 'Em Cotação',
      },
    ],
    stays: [
      {
        id: 's1',
        hotel: 'Ibis',
        checkin: '2027-01-19',
        checkout: '2027-01-28',
        rooms: [{ type: 'TWIN' }],
        workerIds: ['a'],
        costAmount: 1800,
        status: 'Adjudicado',
      },
    ],
    vans: [
      {
        id: 'v1',
        docType: 'support_van',
        ownership: 'Aluguer (Rent-a-Car)',
        rentalCompany: 'Europcar',
        rentalCost: 450,
      },
      { id: 'v2', docType: 'support_van', ownership: 'Própria da Empresa' },
    ],
    workers: [{ id: 'a', name: 'Ana' }],
  });
  assert.deepEqual(
    rows.map((r) => r.section),
    ['Voos', 'Hotel', 'Rent-a-car'],
  );
  assert.ok(rows[0].detail.includes('via LIS'));
  const html = tripAdjudicationTableHtml(rows);
  assert.ok(html.includes('3.450,00') || html.includes('3450'), 'grand total');
}

// Mala: a Feira não mostra "horário por definir"
{
  const sec = briefcaseSectionsHtml({
    fair: { name: 'X', eventStart: '2027-01-23', eventEnd: '2027-01-26' },
  });
  const feira = sec.stands.split('<b>Feira</b>')[1].split('</div>')[0];
  assert.ok(!feira.includes('horário por definir'));
}

// Sugestões implementadas: Mapa de Controlo, lembrete de matrícula, e-mail da Rooming List, alerta a 85%
{
  // v0.53: o Mapa de Controlo passou a ser o painel 'O que falta' (fair-status); mesmo cenário, mesmas regras.
  const { fairStatus } = await import('../public/modules/fair-status/index.js');
  const { statusSummaryText } = await import('../public/modules/fair-status-panel.js');
  const d = {
    fair: { name: 'Exporiva', buildStart: '2027-01-20', eventStart: '2027-01-22' },
    task: [
      { title: 'Enviar planta', due: '2027-01-10', state: 'Por fazer' },
      { title: 'Feito', due: '2027-01-11', state: 'Concluído' },
    ],
    truck: [{ company: 'Lousada', date: '2027-01-15', status: 'Adjudicado', plate: '' }],
    fair_team: [{ workerId: 'a', badgeStatus: 'Por pedir' }],
  };
  const dl = fairStatus(d, { today: '2027-01-08' }).prazos;
  assert.deepEqual(
    dl.map((x) => x.texto),
    [
      'Enviar planta',
      'Transporte de ida: sem matrícula',
      '1 passe de montagem por emitir (3 dias antes)',
      'Início Montagem',
      'Início Feira',
    ],
  );
  const dl2 = fairStatus(d, { today: '2027-01-12' }).prazos;
  assert.ok(dl2.some((x) => /passe/.test(x.texto)) && dl2.some((x) => x.texto === 'Início Montagem'));
  assert.ok(dl2.find((x) => x.texto === 'Enviar planta').atrasado);
  const st = fairStatus(d, { today: '2027-01-12' });
  assert.equal(st.areas.transportes.estado, 'warn');
  assert.ok(statusSummaryText(st, d.fair).startsWith('Exporiva — Estado geral: '));
}
{
  const { ensurePlateReminder, plateReminderTitle } = await import('../public/modules/capa-tasks.js');
  const posted = [];
  const api = async (url, o = {}) => {
    if (o.method === 'POST') {
      posted.push(o.json);
      return { item: o.json };
    }
    return { items: posted.map((x) => ({ ...x })) };
  };
  await ensurePlateReminder({
    fairId: 'f1',
    vendor: 'Lousada',
    api,
    today: new Date('2027-01-01T12:00:00Z'),
  });
  await ensurePlateReminder({ fairId: 'f1', vendor: 'Lousada', api });
  assert.equal(posted.length, 1, 'one reminder per carrier');
  assert.equal(posted[0].title, plateReminderTitle('Lousada'));
  assert.equal(posted[0].due, '2027-01-03');
}
{
  const {
    roomingEmailHtml,
    roomingEmailSubject,
    buildRoomingListModel: build,
  } = await import('../public/modules/fair-printables.js');
  const { signatureHtml: sig } = await import('../public/modules/email-signature.js');
  assert.equal(
    roomingEmailSubject({ name: 'Exporiva' }, { checkin: '2027-01-19' }),
    'Rooming List Exporiva Janeiro 2027',
  );
  const m = build({
    fair: { name: 'Exporiva' },
    stays: [
      {
        id: 's',
        hotel: 'Ibis',
        checkin: '2027-01-19',
        checkout: '2027-01-28',
        rooms: [{ type: 'TWIN', workerIds: ['a'] }],
      },
    ],
    workers: [{ id: 'a', name: 'Ana' }],
  });
  const html = roomingEmailHtml(m, { signature: 'Eduardo\n---\nAviso', signatureHtml: sig });
  assert.ok(
    html.includes('width:auto') &&
      html.includes('Ana') &&
      html.includes('1 TWIN') &&
      html.includes('Eduardo'),
  );
}
// budgetWarningPct 85: automations-alerts-smoke. "Emitida" em massa nas Viagens: e2e page-requests.

console.log('PASS feedback-round4-v051-smoke');
