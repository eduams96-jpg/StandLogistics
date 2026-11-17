// Fluxo 2: adjudicar camião → custo na rubrica Camiões, alínea da Capa concluída, tarefa de matrícula.
// Adjudicar sem valor é recusado.
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { createFair, createSupplier, isoInDays } from './helpers/fixtures.mjs';

async function openFair(page, fairId) {
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await showFairTab(page, 'tudo');
  await page.locator('#fairSecTransport').waitFor();
}

async function addTruck(page, { supplierId, cost }) {
  await page.locator('#fairAddTruck').click();
  await page.locator('#qtSupplier').selectOption(supplierId);
  if (cost !== undefined) await page.locator('#qtCost').fill(String(cost));
  await page.locator('#modal button.primary', { hasText: 'Guardar' }).click();
}

await e2e('Adjudicar camião com valor', async ({ api, open }) => {
  const fair = await createFair(api);
  const supplier = await createSupplier(api);
  const { page, consoleErrors } = await open();
  await openFair(page, fair.id);
  await addTruck(page, { supplierId: supplier.id, cost: 2650 });
  await page.locator('[data-truck-adjudicate]').click();
  await page.locator('#modal button.primary', { hasText: 'Guardar' }).click();
  await page.locator('#modal').waitFor({ state: 'detached' });
  await page.locator('#fairSecTransport').getByText('Adjudicado').first().waitFor();

  const truck = (await api.call(`/records/truck?fairId=${fair.id}`)).items[0];
  assert(truck?.status === 'Adjudicado', `Estado do camião: ${truck?.status}`);
  const costs = (await api.call(`/records/cost?fairId=${fair.id}`)).items;
  const cost = costs.find((c) => c.linkedEntityId === truck.id);
  assert(cost, 'Não foi lançado custo ligado ao camião');
  assert(Number(cost.amount) === 2650, `Valor do custo: ${cost.amount}`);
  assert(cost.category === 'Camiões', `Rubrica do custo: ${cost.category}`);

  const tasks = (await api.call(`/records/task?fairId=${fair.id}`)).items;
  const capa = tasks.find((t) => t.qiCapaId === 'truck_contract');
  assert(capa?.state === 'Concluído', `Alínea da Capa: ${capa?.state}`);
  const plate = tasks.find((t) =>
    t.title.startsWith('Pedir matrícula do reboque e contacto do motorista — '),
  );
  assert(plate, 'Tarefa de matrícula não criada');
  assert(plate.due === isoInDays(2), `Prazo da tarefa de matrícula: ${plate.due}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Adjudicar camião a 0 € é recusado', async ({ api, open }) => {
  const fair = await createFair(api);
  const supplier = await createSupplier(api);
  const { page } = await open();
  await openFair(page, fair.id);
  await page.locator('#fairAddTruck').click();
  await page.locator('#qtSupplier').selectOption(supplier.id);
  await page.locator('#qtStatus').selectOption('Adjudicado');
  await page.locator('#modal button.primary', { hasText: 'Guardar' }).click();
  await page.getByText('Indica o valor (€) para adjudicar e lançar em Custos.').first().waitFor();

  const trucks = (await api.call(`/records/truck?fairId=${fair.id}`)).items;
  assert(!trucks.some((t) => t.status === 'Adjudicado'), 'Camião ficou Adjudicado sem valor');
  const costs = (await api.call(`/records/cost?fairId=${fair.id}`)).items;
  assert(costs.length === 0, `Foram lançados ${costs.length} custos`);
});
