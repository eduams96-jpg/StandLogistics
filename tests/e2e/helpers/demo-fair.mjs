// Feira de demonstração preenchida, para o varrimento dos ecrãs ter conteúdo real em cada secção.
import { createFair, createWorker, createSupplier, assignToFair, isoInDays } from './fixtures.mjs';

export async function seedDemoFair(api) {
  const fair = await createFair(api, {
    name: 'Feira Demonstração Ação',
    venue: 'Exponor',
    buildStart: isoInDays(27),
  });
  const supplier = await createSupplier(api);
  const workers = [];
  for (const name of ['João Conceição', 'Ana Simões']) {
    const w = await createWorker(api, { name });
    await assignToFair(api, fair.id, w.id);
    workers.push(w);
  }
  const ids = workers.map((w) => w.id);
  const post = (type, json) =>
    api.call(`/records/${type}`, { method: 'POST', json: { fairId: fair.id, ...json } });
  await post('project', { name: 'Stand Pavilhão 4', client: 'Cliente Ação' });
  await post('truck', {
    supplierId: supplier.id,
    company: supplier.name,
    costAmount: 2650,
    status: 'Adjudicado',
    date: isoInDays(26),
  });
  await post('travel', {
    type: 'Voo Ida',
    date: isoInDays(26),
    flightNumber: 'TP432',
    origin: 'OPO',
    destination: 'CDG',
    workerIds: ids,
    passengerStatus: Object.fromEntries(ids.map((id) => [id, 'Por tratar'])),
    status: 'Em Cotação',
  });
  await post('accommodation', {
    hotel: 'Hôtel Ibis Roissy',
    checkIn: isoInDays(26),
    checkOut: isoInDays(34),
    rooms: [{ id: 'room_1', type: 'TWIN', workerIds: ids }],
  });
  await post('cost', { category: 'Camiões', costStage: 'Adjudicado', amount: 2650, description: 'Camião' });
  await post('task', {
    title: 'Pedir planta ao organizador',
    state: 'Por fazer',
    due: isoInDays(5),
    handledBy: 'Nós',
  });
  return { fairId: fair.id };
}
