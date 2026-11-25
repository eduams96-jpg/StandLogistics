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
  await page.locator('#etSupplier').selectOption(supplierId);
  if (cost !== undefined) await page.locator('#etCost').fill(String(cost));
  await page.locator('#modal button.primary', { hasText: 'Guardar' }).click();
}

await e2e('Adjudicar camião com valor', async ({ api, open }) => {
  const fair = await createFair(api);
  const supplier = await createSupplier(api);
  const { page, consoleErrors } = await open();
  await openFair(page, fair.id);
  await addTruck(page, { supplierId: supplier.id, cost: 2650 });
  await page.locator('#fairSecTransport [data-truck-adjudicate]').click();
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
  await page.locator('#etSupplier').selectOption(supplier.id);
  await page.locator('#etStatus').selectOption('Adjudicado');
  await page.locator('#modal button.primary', { hasText: 'Guardar' }).click();
  await page.getByText('Indica o valor (€) para adjudicar e lançar em Custos.').first().waitFor();

  const trucks = (await api.call(`/records/truck?fairId=${fair.id}`)).items;
  assert(!trucks.some((t) => t.status === 'Adjudicado'), 'Camião ficou Adjudicado sem valor');
  const costs = (await api.call(`/records/cost?fairId=${fair.id}`)).items;
  assert(costs.length === 0, `Foram lançados ${costs.length} custos`);
});

await e2e('Camião numa perna adjudicada por cotação não cria segundo custo', async ({ api, open }) => {
  const fair = await createFair(api);
  const quote = (
    await api.call('/records/fair_transport_doc', {
      method: 'POST',
      json: {
        fairId: fair.id,
        docType: 'freight_quote',
        status: 'Adjudicada',
        carrier: 'Transportes Rápidos',
        exportPrice: 1800,
      },
    })
  ).item;
  await api.call('/records/cost', {
    method: 'POST',
    json: {
      fairId: fair.id,
      linkedEntityType: 'freight_quote',
      linkedEntityId: quote.id,
      costStage: 'Adjudicado',
      category: 'Camiões',
      amount: 1800,
      description: 'Cotação adjudicada',
    },
  });
  const created = (
    await api.call('/records/truck', {
      method: 'POST',
      json: { fairId: fair.id, company: 'Transportes Rápidos', plate: '11-AA-22', status: 'Em Cotação' },
    })
  ).item;
  const { page } = await open();
  await openFair(page, fair.id);
  await page.locator(`[data-fair-truck="${created.id}"]`).click();
  await page.locator('#etLeg').waitFor();
  assert(
    (await page.locator('#etCost').count()) === 0 || !(await page.locator('#etCost').isVisible()),
    'Valor visível',
  );
  await page.getByText('Adjudicado pela cotação Transportes Rápidos').first().waitFor();
  await page.locator('#etPlate').fill('33-BB-44');
  await page.locator('#modal button.primary', { hasText: 'Guardar' }).click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  const truck = (await api.call(`/records/truck?fairId=${fair.id}`)).items[0];
  assert(truck.plate === '33-BB-44', `Matrícula: ${truck.plate}`);
  assert(String(truck.quoteId) === String(quote.id), `quoteId: ${truck.quoteId}`);
  assert(truck.status === 'Adjudicado', `Estado: ${truck.status}`);
  assert(!(Number(truck.costAmount) > 0), `costAmount: ${truck.costAmount}`);
  const costs = (await api.call(`/records/cost?fairId=${fair.id}`)).items;
  assert(!costs.some((c) => c.linkedEntityType === 'truck'), 'Foi criado custo de camião a dobrar');
});

await e2e('Novo camião de volta sem data aparece na perna de volta', async ({ api, open }) => {
  const fair = await createFair(api);
  const { page } = await open();
  await openFair(page, fair.id);
  await page.locator('#fairAddTruck').click();
  await page.locator('#etLeg').selectOption('volta');
  await page.locator('#etCompany').fill('Camiões Volta Lda');
  await page.locator('#modal button.primary', { hasText: 'Guardar' }).click();
  await page.locator('#modal').waitFor({ state: 'detached' });
  await page.locator('.tr-leg[data-transport-leg="volta"]').getByText('Camiões Volta Lda').first().waitFor();
  const truck = (await api.call(`/records/truck?fairId=${fair.id}`)).items[0];
  assert(truck.leg === 'volta', `leg: ${truck.leg}`);
});

// Cotação adjudicada só para a ida (1 800 €, custo lançado) + camiões de teste.
async function awardedIdaQuote(api, fair) {
  const quote = (
    await api.call('/records/fair_transport_doc', {
      method: 'POST',
      json: {
        fairId: fair.id,
        docType: 'freight_quote',
        status: 'Adjudicada',
        carrier: 'Transportes Rápidos',
        exportPrice: 1800,
        includesReturn: false,
      },
    })
  ).item;
  await api.call('/records/cost', {
    method: 'POST',
    json: {
      fairId: fair.id,
      linkedEntityType: 'freight_quote',
      linkedEntityId: quote.id,
      costStage: 'Adjudicado',
      category: 'Camiões',
      amount: 1800,
      description: 'Cotação adjudicada',
    },
  });
  return quote;
}

await e2e('Formulário do camião: mudar a perna mostra ou esconde o valor', async ({ api, open }) => {
  const fair = await createFair(api);
  await awardedIdaQuote(api, fair);
  const { page, consoleErrors } = await open();
  await openFair(page, fair.id);
  await page.locator('#fairAddTruck').click();
  await page.locator('#etLeg').waitFor();
  const note = page.locator('#etQuoteNote');
  const cost = page.locator('#etCost');
  assert((await page.locator('#etLeg').inputValue()) === 'ida', 'Perna inicial');
  assert(await note.isVisible(), 'Ida: falta a nota da cotação');
  assert((await note.innerText()).includes('Transportes Rápidos'), `Nota: ${await note.innerText()}`);
  assert(!(await cost.isVisible()), 'Ida: o valor devia estar escondido');
  await page.locator('#etLeg').selectOption('volta');
  assert(!(await note.isVisible()), 'Volta: a nota devia estar escondida');
  assert(await cost.isVisible(), 'Volta: o valor devia estar visível');
  assert(await page.locator('#etStatus').isVisible(), 'Volta: o estado devia estar visível');
  await page.locator('#etLeg').selectOption('ida');
  assert(await note.isVisible(), 'Ida (outra vez): falta a nota da cotação');
  assert(!(await cost.isVisible()), 'Ida (outra vez): o valor devia estar escondido');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Camião com custo próprio movido para uma perna com cotação', async ({ api, open }) => {
  const fair = await createFair(api);
  const quote = await awardedIdaQuote(api, fair);
  const truck = (
    await api.call('/records/truck', {
      method: 'POST',
      json: {
        fairId: fair.id,
        leg: 'volta',
        company: 'Camiões Volta Lda',
        plate: '11-AA-22',
        status: 'Adjudicado',
        costAmount: 500,
      },
    })
  ).item;
  await api.call('/records/cost', {
    method: 'POST',
    json: {
      fairId: fair.id,
      linkedEntityType: 'truck',
      linkedEntityId: truck.id,
      costStage: 'Adjudicado',
      category: 'Camiões',
      amount: 500,
      description: 'Camião volta',
    },
  });
  const { page, consoleErrors } = await open();
  await openFair(page, fair.id);
  await page.locator(`[data-fair-truck="${truck.id}"]`).click();
  await page.locator('#etLeg').waitFor();
  assert(await page.locator('#etCost').isVisible(), 'Na volta o camião mostra o seu valor');
  await page.locator('#etLeg').selectOption('ida');
  assert(!(await page.locator('#etCost').isVisible()), 'Na ida (com cotação) o valor esconde-se');
  await page.locator('#modal button.primary', { hasText: 'Guardar' }).click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  const saved = (await api.call(`/records/truck?fairId=${fair.id}`)).items[0];
  assert(saved.leg === 'ida', `leg: ${saved.leg}`);
  assert(String(saved.quoteId) === String(quote.id), `quoteId: ${saved.quoteId}`);
  assert(saved.status === 'Adjudicado', `Estado: ${saved.status}`);
  // O custo próprio não é apagado em silêncio: fica à vista e o "O que falta" avisa do custo a dobrar.
  const costs = (await api.call(`/records/cost?fairId=${fair.id}`)).items;
  assert(costs.filter((c) => c.linkedEntityType === 'truck').length === 1, 'O custo do camião foi apagado');
  assert(costs.filter((c) => c.linkedEntityType === 'freight_quote').length === 1, 'Custo da cotação');
  await page.locator('#fairStatusPanel', { hasText: 'Transporte com custo a dobrar' }).waitFor();
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
