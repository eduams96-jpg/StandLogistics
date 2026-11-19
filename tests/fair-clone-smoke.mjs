import assert from 'node:assert';
import {
  suggestNextFairName,
  suggestNextFairStartDate,
  buildClonedFairPayload,
  executeFairClone,
  shiftIsoDate,
  toIsoDay,
} from '../public/modules/fair-clone.js';

// 1. Name suggestion with year progression
assert.strictEqual(suggestNextFairName('Batimat Paris 2026'), 'Batimat Paris 2027');
assert.strictEqual(suggestNextFairName('Maison & Objet'), 'Maison & Objet · Nova Edição');

// 2. Date suggestions (+1 calendar year vs +52 weeks same weekday)
assert.strictEqual(suggestNextFairStartDate('2026-10-05', 'calendar'), '2027-10-05');
assert.strictEqual(suggestNextFairStartDate('2026-10-05', 'weekday'), '2027-10-04');

// 3. Fair payload date shifting across all phases
const srcFair = {
  id: 'fair_old',
  name: 'Batimat Paris 2026',
  city: 'Paris',
  country: 'França',
  venue: 'Paris Expo',
  anticipationStart: '2026-10-01',
  anticipationEnd: '2026-10-02',
  buildStart: '2026-10-03',
  buildEnd: '2026-10-04',
  eventStart: '2026-10-05',
  eventEnd: '2026-10-08',
  dismantleStart: '2026-10-09',
  dismantleEnd: '2026-10-10',
  state: 'Concluída',
  isClosed: true,
};

const { payload: clonedPayload, delta } = buildClonedFairPayload(srcFair, {
  newName: 'Batimat Paris 2027',
  newStart: '2027-10-05',
});
assert.strictEqual(delta, 365);
assert.strictEqual(clonedPayload.name, 'Batimat Paris 2027');
assert.strictEqual(clonedPayload.anticipationStart, '2027-10-01');
assert.strictEqual(clonedPayload.buildStart, '2027-10-03');
assert.strictEqual(clonedPayload.eventStart, '2027-10-05');
assert.strictEqual(clonedPayload.eventEnd, '2027-10-08');
assert.strictEqual(clonedPayload.dismantleEnd, '2027-10-10');
assert.strictEqual(clonedPayload.state, 'Em Orçamentação');
assert.strictEqual(clonedPayload.isClosed, false);

// 4. End-to-end clone execution with mock API
const createdRecords = [];
const mockWorkspace = {
  fair: srcFair,
  project: [{ id: 'prj_1', fairId: 'fair_old', projectName: 'Stand A', standCode: 'H1-A10' }],
  budget: [{ id: 'bud_1', fairId: 'fair_old', projectId: 'prj_1', category: 'Transporte', amount: 4500 }],
  fair_checklist: [
    { id: 'chk_old', fairId: 'fair_old', label: 'Carga Camião 1', checked: true, checkedAt: '2026-10-01' },
  ],
  requirement: [
    {
      id: 'req_1',
      fairId: 'fair_old',
      projectId: 'prj_1',
      title: 'Eletricidade',
      due: '2026-09-20',
      state: 'Concluído',
    },
  ],
  task: [
    {
      id: 'tsk_1',
      fairId: 'fair_old',
      projectId: 'prj_1',
      title: 'Reservar empilhador',
      due: '2026-09-25',
      state: 'Concluído',
    },
  ],
  fair_transport_doc: [
    {
      id: 'doc_old',
      fairId: 'fair_old',
      title: 'Packing List',
      validFrom: '2026-10-01',
      validUntil: '2026-10-12',
    },
    {
      id: 'van_rent',
      fairId: 'fair_old',
      docType: 'support_van',
      ownership: 'Aluguer (Rent-a-Car)',
      rentalCompany: 'Sixt',
      rentalRef: 'SX9',
      rentalCost: 300,
      status: 'Adjudicado',
      pickupDate: '2026-10-02',
      returnDate: '2026-10-10',
      passengerIds: ['wrk_1'],
    },
  ],
  fair_team: [{ id: 'ft_1', fairId: 'fair_old', workerId: 'wrk_1', role: 'Montador' }],
  truck: [{ id: 'trk_1', fairId: 'fair_old', company: 'TransEur', plate: 'AA-00-BB', date: '2026-10-01' }],
  accommodation: [
    {
      id: 'acc_1',
      fairId: 'fair_old',
      hotelName: 'Hotel Ibis',
      checkin: '2026-10-02',
      checkout: '2026-10-10',
      bookingRef: 'REF123',
      status: 'Adjudicado',
      costAmount: 900,
      workerIds: ['wrk_1', 'wrk_2'],
      rooms: [
        {
          id: 'room_a',
          type: 'TWIN',
          label: '101',
          workerIds: ['wrk_1', 'wrk_2'],
          price: 900,
          dates: { wrk_2: { checkin: '2026-10-04', checkout: '2026-10-08' } },
        },
      ],
    },
  ],
  travel: [
    {
      id: 'trv_1',
      fairId: 'fair_old',
      projectId: 'prj_1',
      type: 'Voo Ida',
      date: '2026-10-02',
      time: '07:10',
      flightNumber: 'TP432',
      origin: 'OPO',
      destination: 'CDG',
      company: 'TAP',
      ref: 'ABC123',
      costAmount: 640,
      status: 'Adjudicado',
      workerIds: ['wrk_1', 'wrk_2'],
      passengerStatus: { wrk_1: 'Emitida', wrk_2: 'Emitida' },
    },
  ],
  contact: [{ id: 'cnt_old', fairId: 'fair_old', name: 'Organização', phone: '+33123456' }],
};

const result = await executeFairClone(
  mockWorkspace,
  {
    newName: 'Batimat Paris 2027',
    newStart: '2027-10-05',
    cloneProjects: true,
    cloneChecklist: true,
    cloneTasksAndDocs: true,
    cloneTeam: true,
    cloneLogistics: true,
  },
  {
    api: async (url, opts = {}) => {
      const type = url.replace('/records/', '');
      const item = { ...(opts.json || {}), id: `${type}_new_${createdRecords.length + 1}` };
      createdRecords.push({ type, item });
      return { ok: true, item };
    },
  },
);

assert.strictEqual(result.newFairId, 'fair_new_1');
const newBudget = createdRecords.find((r) => r.type === 'budget')?.item;
assert.strictEqual(newBudget.projectId, 'project_new_2', 'cloned budget must link to new project ID');

const newChecklist = createdRecords.find((r) => r.type === 'fair_checklist')?.item;
assert.strictEqual(newChecklist.checked, false, 'cloned checklist must reset checked state');

const newTruck = createdRecords.find((r) => r.type === 'truck')?.item;
assert.strictEqual(newTruck.plate, '', 'cloned truck structure must clear specific plate');
assert.strictEqual(newTruck.date, '2027-10-01', 'cloned truck must shift date');

// 5. Viagens & Alojamento: voos, quartos e rent-a-car copiados com datas deslocadas e sem adjudicação
const newTravel = createdRecords.find((r) => r.type === 'travel')?.item;
assert.ok(newTravel, 'voos devem ser copiados');
assert.strictEqual(newTravel.date, '2027-10-02');
assert.strictEqual(newTravel.flightNumber, 'TP432');
assert.deepStrictEqual(newTravel.workerIds, ['wrk_1', 'wrk_2']);
assert.deepStrictEqual(newTravel.passengerStatus, { wrk_1: 'Por tratar', wrk_2: 'Por tratar' });
assert.strictEqual(newTravel.status, 'Em Cotação');
assert.strictEqual(newTravel.costAmount, 0);
assert.strictEqual(newTravel.ref, '');
assert.strictEqual(newTravel.projectId, 'project_new_2');
const newStay = createdRecords.find((r) => r.type === 'accommodation')?.item;
assert.strictEqual(newStay.checkin, '2027-10-02');
assert.strictEqual(newStay.bookingRef, '');
assert.strictEqual(newStay.status, 'Em Cotação');
assert.strictEqual(newStay.costAmount, 0);
assert.strictEqual(newStay.rooms.length, 1);
assert.deepStrictEqual(newStay.rooms[0].workerIds, ['wrk_1', 'wrk_2']);
assert.strictEqual(newStay.rooms[0].label, '101');
assert.strictEqual(newStay.rooms[0].price, undefined, 'valor do quarto não passa para a nova edição');
assert.deepStrictEqual(newStay.rooms[0].dates.wrk_2, { checkin: '2027-10-04', checkout: '2027-10-08' });
const docs = createdRecords.filter((r) => r.type === 'fair_transport_doc').map((r) => r.item);
assert.strictEqual(docs.length, 2, 'documento + rent-a-car, sem duplicar');
const car = docs.find((x) => x.docType === 'support_van');
assert.strictEqual(car.pickupDate, '2027-10-02');
assert.strictEqual(car.returnDate, '2027-10-10');
assert.strictEqual(car.rentalRef, '');
assert.strictEqual(car.rentalCost, 0);
assert.strictEqual(car.status, 'Em Cotação');
assert.deepStrictEqual(car.passengerIds, ['wrk_1']);

// 6. Sem a opção Viagens & Alojamento não se cria nada disso
const created2 = [];
await executeFairClone(
  mockWorkspace,
  { newStart: '2027-10-05', cloneTravel: false },
  {
    api: async (url, opts = {}) => {
      const type = url.replace('/records/', '');
      const item = { ...(opts.json || {}), id: `${type}_n${created2.length + 1}` };
      created2.push({ type, item });
      return { item };
    },
  },
);
assert.ok(!created2.some((r) => r.type === 'travel' || r.type === 'accommodation'));
assert.ok(!created2.some((r) => r.type === 'fair_transport_doc' && r.item.docType === 'support_van'));

// 7. Com o d0 real da aplicação (devolve Date) as datas têm de ser deslocadas na mesma
const { d0: appD0 } = await import('../public/modules/core-ui.js');
const withAppD0 = buildClonedFairPayload(srcFair, { newStart: '2027-10-05', d0: appD0 });
assert.strictEqual(withAppD0.delta, 365, 'd0 que devolve Date não pode anular o desvio');
assert.strictEqual(withAppD0.payload.buildStart, '2027-10-03');
assert.strictEqual(withAppD0.payload.eventStart, '2027-10-05');
assert.strictEqual(shiftIsoDate('2026-10-01T08:30', 365, { d0: appD0 }), '2027-10-01T08:30');
assert.strictEqual(toIsoDay(new Date(2026, 9, 5, 12)), '2026-10-05');
const created3 = [];
await executeFairClone(
  mockWorkspace,
  { newStart: '2027-10-05' },
  {
    d0: appD0,
    api: async (url, opts = {}) => {
      const type = url.replace('/records/', '');
      const item = { ...(opts.json || {}), id: type + '_m' + (created3.length + 1) };
      created3.push({ type, item });
      return { item };
    },
  },
);
assert.strictEqual(created3.find((r) => r.type === 'fair').item.buildStart, '2027-10-03');
assert.strictEqual(created3.find((r) => r.type === 'travel').item.date, '2027-10-02');
assert.strictEqual(created3.find((r) => r.type === 'task').item.due, '2027-09-25');

console.log('fair-clone smoke: ok');
