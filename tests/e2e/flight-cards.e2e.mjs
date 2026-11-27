// v0.93 (2A, 1.13–1.15): Quadro de Deslocações com separadores, cartões de voo e barra de resumo.
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { createFair, createWorker, assignToFair } from './helpers/fixtures.mjs';

const year = new Date().getFullYear() + 1;
const OUT_DATE = `${year}-01-05`;

async function setup(api, names = ['Ana Simões', 'Bruno Lopes', 'Carla Dias']) {
  const fair = await createFair(api);
  const people = [];
  for (const name of names) {
    const w = await createWorker(api, { name });
    await assignToFair(api, fair.id, w.id);
    people.push(w);
  }
  return { fair, people };
}

async function openBoard(page, fair) {
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await page.locator('#fairAddTravel').click();
  const form = page.locator('#rtForm');
  await form.waitFor();
  return form;
}

const card = (form, leg, i = 0) => form.locator(`.fc-card[data-fc-leg="${leg}"]`).nth(i);

await e2e('Cartões de voo: ida, volta inversa, resumo e Quadro final', async ({ api, open }) => {
  const { fair, people } = await setup(api);
  const [ana, bruno, carla] = people;
  const { page, consoleErrors } = await open();
  const form = await openBoard(page, fair);

  const tabs = form.getByRole('tab');
  const names = (await tabs.allInnerTexts()).map((t) => t.trim());
  assert(
    JSON.stringify(names.map((n) => n.replace(/^\W+\s*/u, ''))) ===
      JSON.stringify(['Voos', 'Hotel', 'Carro', 'Quadro final']),
    `Separadores: ${JSON.stringify(names)}`,
  );
  assert((await form.getByRole('tablist').count()) === 1, 'Falta role=tablist');

  await form.getByRole('button', { name: '+ Voo de ida' }).click();
  const out = card(form, 'out');
  await out.waitFor();
  await out.locator('[data-fc="flightNumber"]').fill('TP432');
  await out.locator('[data-fc="date"]').fill(OUT_DATE);
  await out.locator('[data-fc="origin"]').fill('Porto');
  await out.locator('[data-fc="destination"]').fill('Paris Orly');
  await out.locator('[data-fc="time"]').fill('07:10');
  await out.locator('[data-fc="arrivalTime"]').fill('12:40');
  await out.locator('[data-fc="price"]').fill('150');
  // Um voo novo traz marcadas as pessoas ainda sem ida: fica só com a Ana e o Bruno.
  for (const w of [ana, bruno]) await out.locator(`[data-fc-on="${w.id}"]`).check();
  await out.locator(`[data-fc-on="${carla.id}"]`).uncheck();

  await form.getByRole('button', { name: 'Volta = inverso da ida' }).click();
  const ret = card(form, 'ret');
  await ret.waitFor();
  assert((await ret.locator('[data-fc="origin"]').inputValue()) === 'Paris Orly', 'Volta: De errado');
  assert((await ret.locator('[data-fc="destination"]').inputValue()) === 'Porto', 'Volta: Para errado');
  for (const w of [ana, bruno])
    assert(await ret.locator(`[data-fc-on="${w.id}"]`).isChecked(), `Volta sem ${w.name}`);
  assert(!(await ret.locator(`[data-fc-on="${carla.id}"]`).isChecked()), 'Volta com a Carla');

  const summary = form.locator('#rtSummary');
  await summary.getByText('1 sem ida').waitFor();
  const sumText = await summary.innerText();
  assert(/3 pessoas/.test(sumText), `Resumo: ${sumText}`);
  assert(/600,00/.test(sumText.replace(/\s/g, ' ')), `Total no resumo: ${sumText}`);

  await form.getByRole('button', { name: 'Guardar deslocação' }).click();
  await form.waitFor({ state: 'detached' });

  let travels = [];
  for (let i = 0; i < 50; i++) {
    travels = (await api.call(`/records/travel?fairId=${fair.id}`)).items;
    if (travels.length === 2) break;
    await page.waitForTimeout(100);
  }
  assert(travels.length === 2, `Registos de voo: ${travels.length}`);
  assert(
    travels.every((t) => (t.workerIds || []).length === 2),
    `Pessoas por voo: ${travels.map((t) => (t.workerIds || []).length)}`,
  );
  const ida = travels.find((t) => t.type === 'Voo Ida');
  assert(ida?.flightNumber === 'TP432' && ida.destination === 'Paris Orly', `Ida: ${JSON.stringify(ida)}`);
  assert(Number(ida.costAmount) === 300, `Custo da ida: ${ida.costAmount}`);

  await page.locator('#fairSecTravel').getByText('TP432').first().waitFor();
  await page.locator('#fairAddTravel').click();
  await form.waitFor();
  await card(form, 'out').waitFor();
  assert((await form.locator('.fc-card').count()) === 2, 'Reabrir: número de cartões mudou');
  assert(
    (await card(form, 'out').locator('[data-fc="flightNumber"]').inputValue()) === 'TP432',
    'Reabrir: voo da ida perdido',
  );
  assert(
    (await card(form, 'out').locator('[data-fc="price"]').inputValue()).startsWith('150'),
    'Reabrir: preço por pessoa perdido',
  );
  assert(
    (await card(form, 'ret').locator('[data-fc="origin"]').inputValue()) === 'Paris Orly',
    'Reabrir: volta perdida',
  );

  await form.getByRole('tab', { name: /Quadro final/ }).click();
  const rows = form.locator('#rtFinalHost [data-fc-final-row]');
  await rows.first().waitFor();
  assert((await rows.count()) === 3, `Quadro final: ${await rows.count()} pessoas`);
  const anaRow = form.locator(`#rtFinalHost [data-fc-final-row="${ana.id}"]`);
  assert(/TP432/.test(await anaRow.innerText()), 'Quadro final: ida da Ana em falta');
  assert(/Paris Orly → Porto/.test(await anaRow.innerText()), 'Quadro final: volta da Ana em falta');
  const carlaRow = form.locator(`#rtFinalHost [data-fc-final-row="${carla.id}"]`);
  assert(/Falta/.test(await carlaRow.innerText()), 'Quadro final: a Carla devia ter falhas');
  // Clicar num voo do Quadro final abre-o no separador Voos.
  await anaRow.locator('[data-fc-open]').first().click();
  await card(form, 'out').locator('[data-fc="flightNumber"]').waitFor({ state: 'visible' });
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Cartões de voo: voo faturado não muda de pessoas', async ({ api, open }) => {
  const { fair, people } = await setup(api, ['Ana Simões', 'Bruno Lopes']);
  const ids = people.map((w) => w.id);
  const travel = (
    await api.call('/records/travel', {
      method: 'POST',
      json: {
        fairId: fair.id,
        type: 'Voo Ida',
        date: OUT_DATE,
        flightNumber: 'TP432',
        origin: 'Porto',
        destination: 'Paris Orly',
        workerIds: ids,
        passengerStatus: Object.fromEntries(ids.map((id) => [id, 'Emitida'])),
        passengerPrices: Object.fromEntries(ids.map((id) => [id, 150])),
        status: 'Adjudicado',
        costAmount: 300,
      },
    })
  ).item;
  const cost = (
    await api.call('/records/cost', {
      method: 'POST',
      json: {
        fairId: fair.id,
        category: 'Viagens',
        costStage: 'Adjudicado',
        amount: 300,
        description: 'Voo Ida TP432',
        linkedEntityType: 'travel',
        linkedEntityId: travel.id,
      },
    })
  ).item;
  await api.call('/records/invoice', {
    method: 'POST',
    json: { fairId: fair.id, costId: cost.id, number: 'FT 2026/1', amount: 300 },
  });
  const { page, consoleErrors } = await open();
  const form = await openBoard(page, fair);
  const out = card(form, 'out');
  await out.waitFor();
  // O voo faturado não tem × ativo: não se elimina daqui.
  const del = out.locator('[data-fc-del]');
  assert(await del.isDisabled(), 'O × do voo faturado devia estar desativado');
  assert(
    (await del.getAttribute('title')) === 'Voo faturado — não pode ser eliminado aqui',
    `Título do ×: ${await del.getAttribute('title')}`,
  );
  await out.locator(`[data-fc-on="${ids[1]}"]`).uncheck();
  await out
    .locator('[data-fc-warn]')
    .getByText(/Este voo já está faturado/)
    .waitFor();
  await form.getByRole('button', { name: 'Guardar deslocação' }).click();
  await form
    .locator('#rtSaveMsg')
    .getByText(/Este voo já está faturado/)
    .waitFor();
  assert(await form.isVisible(), 'O quadro fechou apesar do bloqueio');
  await page.waitForTimeout(300);
  const after = (await api.call(`/records/travel/${travel.id}`)).item;
  assert((after.workerIds || []).length === 2, `Gravou a mudança: ${JSON.stringify(after.workerIds)}`);
  const costAfter = (await api.call(`/records/cost/${cost.id}`)).item;
  assert(Number(costAfter.amount) === 300, `Custo faturado mudou: ${costAfter.amount}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e(
  'Cartões de voo: × num voo gravado pergunta antes e a mensagem conta o eliminado',
  async ({ api, open }) => {
    const { fair, people } = await setup(api, ['Ana Simões']);
    const id = people[0].id;
    const post = async (type, json) => (await api.call(`/records/${type}`, { method: 'POST', json })).item;
    const ida = await post('travel', {
      fairId: fair.id,
      type: 'Voo Ida',
      date: OUT_DATE,
      flightNumber: 'TP432',
      origin: 'Porto',
      destination: 'Paris Orly',
      workerIds: [id],
      status: 'Em Cotação',
    });
    const volta = await post('travel', {
      fairId: fair.id,
      type: 'Voo Volta',
      date: `${year}-01-09`,
      flightNumber: 'TP433',
      origin: 'Paris Orly',
      destination: 'Porto',
      workerIds: [id],
      status: 'Em Cotação',
    });
    const { page, consoleErrors } = await open();
    const asked = [];
    let accept = false;
    page.on('dialog', (d) => (asked.push(d.message()), accept ? d.accept() : d.dismiss()));
    const form = await openBoard(page, fair);
    const ret = card(form, 'ret');
    await ret.waitFor();
    await ret.locator('[data-fc-del]').click();
    assert(asked.includes('Eliminar este voo?'), `Perguntas: ${JSON.stringify(asked)}`);
    assert((await form.locator('.fc-card[data-fc-leg="ret"]').count()) === 1, 'Cancelar eliminou o voo');
    accept = true;
    await ret.locator('[data-fc-del]').click();
    await form.locator('.fc-card[data-fc-leg="ret"]').waitFor({ state: 'detached' });
    // Um cartão novo (ainda não gravado) sai sem perguntar.
    const before = asked.length;
    await form.getByRole('button', { name: '+ Voo de ida' }).click();
    await card(form, 'out', 1).waitFor();
    await card(form, 'out', 1).locator('[data-fc-del]').click();
    await card(form, 'out', 1).waitFor({ state: 'detached' });
    assert(asked.length === before, `Cartão novo perguntou: ${JSON.stringify(asked.slice(before))}`);
    await form.getByRole('button', { name: 'Guardar deslocação' }).click();
    await form.waitFor({ state: 'detached' });
    await page
      .getByText(/1 voo eliminado/)
      .first()
      .waitFor();
    assert(
      (await api.call(`/records/travel/${volta.id}`).catch((e) => ({ gone: e }))).item == null,
      'A volta não foi eliminada',
    );
    assert((await api.call(`/records/travel/${ida.id}`)).item?.id === ida.id, 'A ida desapareceu');
    assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
  },
);

await e2e('Cartões de voo: escrever logo depois de fechar', async ({ api, open }) => {
  const { fair } = await setup(api, ['Ana Simões']);
  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.accept());
  const form = await openBoard(page, fair);
  await form.getByRole('button', { name: '+ Voo de ida' }).click();
  const out = card(form, 'out');
  await out.waitFor();
  // Fechar o painel de escala do cartão e escrever logo num campo do quadro.
  await out.locator('[data-fc-stop-toggle]').click();
  await out.locator('[data-fc="via"]').fill('LIS');
  let t0 = await page.evaluate(() => performance.now());
  await out.locator('[data-fc-stop-close]').click();
  await out.locator('[data-fc="flightNumber"]').fill('TP1');
  let ms = (await page.evaluate(() => performance.now())) - t0;
  assert(ms < 1000, `Escrever depois de fechar a escala demorou ${Math.round(ms)} ms`);
  assert((await out.locator('[data-fc-stop-toggle]').innerText()).includes('LIS'), 'A escala perdeu-se');

  // Fechar o quadro (com alterações → confirmar) e escrever logo num campo da ficha.
  t0 = await page.evaluate(() => performance.now());
  await page.locator('#modal [data-close]').first().click();
  await form.waitFor({ state: 'detached' });
  const field = page.locator('#view input[type="text"]:visible').first();
  await field.fill('ABC123');
  ms = (await page.evaluate(() => performance.now())) - t0;
  assert((await field.inputValue()) === 'ABC123', 'O campo da ficha não aceitou o texto');
  assert(ms < 1000, `Escrever depois de fechar o quadro demorou ${Math.round(ms)} ms`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e(
  'Cartões de voo: gravar sem mexer não muda nada; o preço do cartão muda o custo',
  async ({ api, open }) => {
    const { fair, people } = await setup(api);
    const ids = people.map((w) => w.id);
    const post = async (type, json) => (await api.call(`/records/${type}`, { method: 'POST', json })).item;
    // Agência arquivada e mala com um valor antigo: fora das listas, mas não podem perder-se ao gravar.
    const oldAgency = await post('supplier', {
      name: 'Agência Antiga',
      categories: ['Agência de Viagens'],
      archived: true,
    });
    const ida = await post('travel', {
      fairId: fair.id,
      type: 'Voo Ida',
      date: OUT_DATE,
      flightNumber: 'TP432',
      supplierId: oldAgency.id,
      company: 'TAP',
      passengerBaggage: { [ids[0]]: 'Mala 23 kg' },
      origin: 'Porto',
      destination: 'Paris Orly',
      workerIds: ids,
      passengerStatus: Object.fromEntries(ids.map((id) => [id, 'Emitida'])),
      status: 'Adjudicado',
      costAmount: 100,
    });
    const cost = await post('cost', {
      fairId: fair.id,
      category: 'Viagens',
      costStage: 'Adjudicado',
      amount: 100,
      description: 'Bilhetes da agência',
      linkedEntityType: 'travel',
      linkedEntityId: ida.id,
    });
    // Registo antigo só com workerId e um voo adjudicado sem valor: não podem perder-se nem impedir gravar.
    const old = await post('travel', {
      fairId: fair.id,
      type: 'Voo Volta',
      date: `${year}-01-09`,
      origin: 'Paris Orly',
      destination: 'Porto',
      workerId: ids[0],
      status: 'Adjudicado',
    });
    const snap = async () =>
      JSON.stringify([
        (await api.call(`/records/travel/${ida.id}`)).item,
        (await api.call(`/records/travel/${old.id}`)).item,
        (await api.call(`/records/cost/${cost.id}`)).item,
      ]);
    const before = await snap();
    const { page, consoleErrors } = await open();
    const form = await openBoard(page, fair);
    await card(form, 'out').waitFor();
    assert(
      await card(form, 'ret').locator(`[data-fc-on="${ids[0]}"]`).isChecked(),
      'O registo só com workerId perdeu a pessoa',
    );
    // 100 € / 3 pessoas: o cartão e o resumo mostram o valor do registo (100,00), não 99,99.
    await card(form, 'out').locator('[data-fc-total]').getByText('100,00').waitFor();
    assert(/100,00/.test(await form.locator('#rtSummary').innerText()), 'O resumo não mostra 100,00 €');
    await form.getByRole('button', { name: 'Guardar deslocação' }).click();
    await form.waitFor({ state: 'detached' });
    await page.getByText('Nada para gravar').first().waitFor();
    await page.waitForTimeout(300);
    assert((await snap()) === before, 'Gravar sem mexer alterou voos ou o custo ligado');

    await page.locator('#fairAddTravel').click();
    await form.waitFor();
    const out = card(form, 'out');
    await out.locator('[data-fc="price"]').fill('40');
    await out.locator('[data-fc-total]').getByText('120,00').waitFor();
    await form.getByRole('button', { name: 'Guardar deslocação' }).click();
    await form.waitFor({ state: 'detached' });
    let saved;
    for (let i = 0; i < 50; i++) {
      saved = (await api.call(`/records/travel/${ida.id}`)).item;
      if (Number(saved.costAmount) === 120) break;
      await page.waitForTimeout(100);
    }
    assert(Number(saved.costAmount) === 120, `costAmount depois de mudar o preço: ${saved.costAmount}`);
    const linked = (await api.call(`/records/cost/${cost.id}`)).item;
    assert(Number(linked.amount) === 120, `Custo ligado: ${linked.amount}`);
    assert(
      JSON.stringify((await api.call(`/records/travel/${old.id}`)).item.workerIds || [ids[0]]).includes(
        ids[0],
      ),
      'Volta antiga perdeu a pessoa',
    );

    // Um voo sem ninguém marcado: pergunta «Eliminar este voo?» em vez de gravar um registo vazio.
    const asked = [];
    page.on('dialog', (d) => (asked.push(d.message()), d.accept()));
    await page.locator('#fairAddTravel').click();
    await form.waitFor();
    await card(form, 'ret').locator(`[data-fc-on="${ids[0]}"]`).uncheck();
    await form.getByRole('button', { name: 'Guardar deslocação' }).click();
    await form.waitFor({ state: 'detached' });
    assert(
      asked.some((m) => /Eliminar este voo\?/.test(m)),
      `Perguntas: ${JSON.stringify(asked)}`,
    );
    let left = [];
    for (let i = 0; i < 50; i++) {
      left = (await api.call(`/records/travel?fairId=${fair.id}`)).items;
      if (left.length === 1) break;
      await page.waitForTimeout(100);
    }
    assert(left.length === 1 && left[0].id === ida.id, `Voos depois de eliminar: ${left.length}`);
    assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
  },
);

await e2e(
  'Cartões de voo: registos antigos fora do formato voltam iguais ao gravar sem mexer',
  async ({ api, open }) => {
    const { fair, people } = await setup(api, ['Ana Simões', 'Bruno Lopes']);
    const [a, b] = people.map((w) => w.id);
    const post = async (type, json) => (await api.call(`/records/${type}`, { method: 'POST', json })).item;
    // Escala em texto livre (sem detalhe), data e hora impossíveis, pessoa repetida e preço com 3 casas;
    // adjudicado e faturado: nada disto pode contar como mudança nem bloquear.
    const odd = await post('travel', {
      fairId: fair.id,
      type: 'Voo Ida',
      date: `${year}-02-30`,
      time: '25:00',
      flightNumber: 'TP100',
      origin: 'Porto',
      stopover: 'Lisboa (escala 2h)',
      destination: 'Milão',
      workerIds: [a, a, b],
      passengerStatus: { [a]: 'Emitida', [b]: 'Emitida' },
      passengerPrices: { [a]: 33.333, [b]: 50 },
      status: 'Adjudicado',
      costAmount: 83.33,
    });
    const cost = await post('cost', {
      fairId: fair.id,
      category: 'Viagens',
      costStage: 'Adjudicado',
      amount: 83.33,
      linkedEntityType: 'travel',
      linkedEntityId: odd.id,
    });
    await post('invoice', { fairId: fair.id, costId: cost.id, number: 'FT 1', amount: 83.33 });
    // Detalhe só com aeroporto e texto da escala diferente do detalhe.
    const back = await post('travel', {
      fairId: fair.id,
      type: 'Voo Volta',
      date: `${year}-03-04`,
      origin: 'Milão',
      stopover: 'MAD (TP1 08:00)',
      stopoverDetail: { airport: 'Madrid' },
      destination: 'Porto',
      workerIds: [a, b],
      passengerStatus: { [a]: 'Por tratar', [b]: 'Por tratar' },
      status: 'Em Cotação',
    });
    // Datas bem formadas mas impossíveis (mês 13, dia 32, mês 00): o quadro abre e voltam iguais.
    const bad = [];
    for (const [i, d] of ['13-01', '02-32', '00-10'].entries()) {
      bad.push(
        await post('travel', {
          fairId: fair.id,
          type: 'Voo Ida',
          date: `${year}-${d}`,
          flightNumber: `TP9${i}`,
          origin: 'Porto',
          destination: 'Milão',
          workerIds: [b],
          passengerStatus: { [b]: 'Por tratar' },
          status: 'Em Cotação',
        }),
      );
    }
    const car = await post('fair_transport_doc', {
      fairId: fair.id,
      docType: 'support_van',
      ownership: 'Aluguer (Rent-a-Car)',
      rentalCompany: 'Europcar',
      rentalCost: 150,
      pickupDate: `${year}-03-01`,
      returnDate: `${year}-03-04`,
      passengerIds: [a],
      status: 'Em Cotação',
    });
    const snap = async () =>
      JSON.stringify([
        (await api.call(`/records/travel/${odd.id}`)).item,
        (await api.call(`/records/travel/${back.id}`)).item,
        (await api.call(`/records/cost/${cost.id}`)).item,
        (await api.call(`/records/fair_transport_doc/${car.id}`)).item,
        ...(await Promise.all(bad.map(async (t) => (await api.call(`/records/travel/${t.id}`)).item))),
      ]);
    const before = await snap();
    const { page, consoleErrors } = await open();
    const form = await openBoard(page, fair);
    await card(form, 'ret').waitFor();
    for (const d of ['13-01', '02-32', '00-10']) {
      assert(
        (await form.locator(`input[data-fc="date"][type="text"][value="${year}-${d}"]`).count()) === 1,
        `Data ${year}-${d} não ficou num campo de texto`,
      );
    }
    await form.getByRole('button', { name: 'Guardar deslocação' }).click();
    await form.waitFor({ state: 'detached' });
    await page.getByText('Nada para gravar').first().waitFor();
    await page.waitForTimeout(300);
    const after = await snap();
    assert(after === before, `Gravar sem mexer alterou registos:\n${before}\n${after}`);
    assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
  },
);

await e2e('Cartões de voo: De/Para sugerem aeroportos já usados', async ({ api, open }) => {
  const { fair, people } = await setup(api, ['Ana Simões']);
  const post = async (type, json) => (await api.call(`/records/${type}`, { method: 'POST', json })).item;
  await post('travel', {
    fairId: fair.id,
    type: 'Voo Ida',
    origin: 'Porto',
    destination: 'Paris Orly',
    workerIds: [people[0].id],
  });
  await post('travel', {
    fairId: fair.id,
    type: 'Voo Ida',
    from: 'Porto',
    to: 'Milão - Malpensa',
    workerIds: [people[0].id],
  });
  const places = (await api.call('/travel/places')).places;
  assert(places[0] === 'Porto', `Porto devia vir primeiro: ${JSON.stringify(places)}`);

  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.accept());
  const form = await openBoard(page, fair);
  await form.getByRole('button', { name: '+ Voo de ida' }).click();
  const c = card(form, 'out', 2);
  const to = c.locator('[data-fc="destination"]');
  await to.waitFor();
  await to.focus();
  assert((await to.inputValue()) === '', 'Focar não pode escrever no campo');
  await to.pressSequentially('Po');
  const list = page.locator('.place-suggest');
  await list.waitFor();
  assert((await list.getByRole('option').allInnerTexts()).includes('Porto'), 'Falta «Porto» nas sugestões');
  assert((await to.inputValue()) === 'Po', 'Escrever não pode completar o texto sozinho');
  // Teclado: ↓ + Enter escolhe; Esc fecha sem mudar o texto.
  await to.press('ArrowDown');
  await to.press('Enter');
  assert((await to.inputValue()) === 'Porto', `Enter devia escolher «Porto»: ${await to.inputValue()}`);
  await to.fill('Mil');
  await list.waitFor();
  await to.press('Escape');
  await list.waitFor({ state: 'hidden' });
  assert((await to.inputValue()) === 'Mil', 'Esc não pode mudar o texto');
  // Clique escolhe.
  await to.fill('Mil');
  await list.getByRole('option', { name: 'Milão - Malpensa' }).click();
  assert((await to.inputValue()) === 'Milão - Malpensa', 'Clique devia escolher a sugestão');
  // Aeroporto da escala também sugere.
  await c.locator('[data-fc-stop-toggle]').click();
  const via = c.locator('[data-fc="via"]');
  await via.focus();
  await via.evaluate(
    (el) =>
      new Promise((ok) => {
        const t = () => (el.__placeSuggest ? ok() : setTimeout(t, 20));
        t();
      }),
  );
  await via.pressSequentially('Mil');
  await list.getByRole('option', { name: 'Milão - Malpensa' }).waitFor();
  await via.press('Escape');
  assert((await via.inputValue()) === 'Mil', 'Esc na escala não pode mudar o texto');
  await via.fill('');
  // Formulário de uma viagem (Origem).
  await page.locator('#modal [data-close]').first().click();
  await page
    .locator('#modal')
    .waitFor({ state: 'detached' })
    .catch(() => {});
  await goPage(page, 'travel');
  await page.locator('[data-travel-view="list"]').click();
  await page.locator('[data-travel-edit]').first().click();
  const from = page.locator('#tFrom');
  await from.fill('');
  await from.pressSequentially('Po');
  await list.getByRole('option', { name: 'Porto' }).click();
  assert((await from.inputValue()) === 'Porto', 'Origem devia aceitar a sugestão');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
