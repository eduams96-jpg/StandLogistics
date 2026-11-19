// Fluxo 6: Duplicar Edição com "Viagens & Alojamento" → datas deslocadas pelo novo início,
// passageiros "Por tratar", sem valores nem adjudicações; a checklist de carga volta a pendente e as guias de
// transporte passam para a nova edição (antigos fair-checklist / fair-transport-doc).
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { createFair, createWorker, assignToFair, isoInDays } from './helpers/fixtures.mjs';

const plusDays = (iso, n) => isoInDays(n, new Date(`${iso}T12:00:00`));

await e2e('Duplicar edição com viagens e alojamento', async ({ api, open }) => {
  const fair = await createFair(api, { eventStart: isoInDays(30), eventEnd: isoInDays(33) });
  const w = await createWorker(api);
  await assignToFair(api, fair.id, w.id);
  await api.call('/records/travel', {
    method: 'POST',
    json: {
      fairId: fair.id,
      type: 'Voo Ida',
      date: isoInDays(28),
      flightNumber: 'TP432',
      origin: 'OPO',
      destination: 'CDG',
      workerIds: [w.id],
      passengerStatus: { [w.id]: 'Emitida' },
      status: 'Adjudicado',
      costAmount: 400,
      ref: 'ABC123',
    },
  });
  await api.call('/records/accommodation', {
    method: 'POST',
    json: {
      fairId: fair.id,
      hotel: 'Hôtel Ibis Roissy',
      checkIn: isoInDays(28),
      checkOut: isoInDays(34),
      status: 'Adjudicado',
      costAmount: 300,
      rooms: [
        {
          id: 'room_1',
          type: 'SINGLE',
          workerIds: [w.id],
          price: 300,
          dates: { [w.id]: { checkin: isoInDays(28), checkout: isoInDays(34) } },
        },
      ],
    },
  });

  await api.call('/records/fair_checklist', {
    method: 'POST',
    json: { fairId: fair.id, title: 'Projetores LED', stage: 'Carga Armazém', checked: true },
  });
  await api.call('/records/fair_transport_doc', {
    method: 'POST',
    json: { fairId: fair.id, docType: 'Guia CMR', ref: 'CMR-CLONE', validUntil: isoInDays(40) },
  });

  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await page.getByTitle('Mais ações da Feira').click();
  await page.locator('#fairCloneQuick').click();
  const newStart = plusDays(fair.eventStart, 365);
  await page.locator('#cloneFairName').fill('Feira Ação Teste 2027');
  await page.locator('#cloneFairStart').fill(newStart);
  await page.locator('#cloneOptTravel').check();
  await page.locator('#cloneSubmitBtn').click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  const fairs = (await api.call('/records/fair')).items;
  const clone = fairs.find((f) => f.name === 'Feira Ação Teste 2027');
  assert(clone, 'A nova edição não foi criada');
  assert(clone.eventStart === newStart, `Início da nova edição: ${clone.eventStart}`);
  assert(clone.eventEnd === plusDays(fair.eventEnd, 365), `Fim da nova edição: ${clone.eventEnd}`);

  const travel = (await api.call(`/records/travel?fairId=${clone.id}`)).items;
  assert(travel.length === 1, `Voos na nova edição: ${travel.length}`);
  const flight = travel[0];
  assert(flight.date === isoInDays(28 + 365), `Data do voo: ${flight.date}`);
  assert(flight.passengerStatus?.[w.id] === 'Por tratar', `Passageiro: ${flight.passengerStatus?.[w.id]}`);
  assert(!Number(flight.costAmount) && !flight.ref, 'O voo duplicado manteve valor ou referência');
  assert(flight.status !== 'Adjudicado', 'O voo duplicado ficou Adjudicado');

  const stays = (await api.call(`/records/accommodation?fairId=${clone.id}`)).items;
  assert(stays.length === 1, `Alojamentos na nova edição: ${stays.length}`);
  const room = stays[0].rooms?.[0];
  assert(room, 'Os quartos não foram duplicados');
  assert(
    room.dates?.[w.id]?.checkin === isoInDays(28 + 365),
    `Check-in do quarto: ${room.dates?.[w.id]?.checkin}`,
  );
  assert(room.price === undefined || room.price === '', `O quarto manteve o valor: ${room.price}`);
  assert(stays[0].status !== 'Adjudicado', 'O alojamento duplicado ficou Adjudicado');
  const checklist = (await api.call(`/records/fair_checklist?fairId=${clone.id}`)).items;
  assert(checklist.length === 1, `Checklist na nova edição: ${checklist.length}`);
  assert(checklist[0].title === 'Projetores LED' && !checklist[0].checked, 'Checklist não voltou a pendente');
  const docs = (await api.call(`/records/fair_transport_doc?fairId=${clone.id}`)).items;
  assert(docs.length === 1, `Guias de transporte na nova edição: ${docs.length}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
