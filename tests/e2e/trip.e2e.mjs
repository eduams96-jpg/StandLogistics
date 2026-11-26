// Fluxo 4: Nova Deslocação com voo de ida e volta, hotel e rent-a-car, adjudicada →
// custos nas rubricas Viagens / Hotel / Despesas de Mobilidade e passageiros "Emitida".
import { e2e, goPage, assert, openFromStatusPanel, showFairTab } from './helpers/session.mjs';
import { createFair, createWorker, assignToFair, isoInDays } from './helpers/fixtures.mjs';

await e2e('Nova Deslocação adjudicada', async ({ api, open }) => {
  const fair = await createFair(api);
  for (const name of ['João Conceição', 'Ana Simões']) {
    const w = await createWorker(api, { name });
    await assignToFair(api, fair.id, w.id);
  }
  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await openFromStatusPanel(page, 'Sem viagens registadas');
  const form = page.locator('#rtForm');
  await form.waitFor();

  // v0.93: um cartão por voo; um voo de ida novo traz marcada toda a equipa ainda sem ida.
  await form.getByRole('button', { name: '+ Voo de ida' }).click();
  const out = form.locator('.fc-card[data-fc-leg="out"]').first();
  const fill = async (card, key, value) => {
    await card.locator(`[data-fc="${key}"]`).fill(value);
    await card.locator(`[data-fc="${key}"]`).dispatchEvent('change');
  };
  await fill(out, 'flightNumber', 'TP432');
  await fill(out, 'date', isoInDays(28));
  await fill(out, 'origin', 'OPO');
  await fill(out, 'destination', 'CDG');
  await fill(out, 'price', '100');
  const people = out.locator('[data-fc-on]');
  assert((await people.count()) === 2, 'O cartão não mostra uma linha por pessoa da equipa');
  for (let i = 0; i < 2; i++)
    assert(await people.nth(i).isChecked(), `Pessoa ${i + 1} não ficou marcada no voo`);
  await form.getByRole('button', { name: 'Volta = inverso da ida' }).click();
  const ret = form.locator('.fc-card[data-fc-leg="ret"]').first();
  assert((await ret.locator('[data-fc="origin"]').inputValue()) === 'CDG', 'A volta não inverteu a rota');
  await fill(ret, 'flightNumber', 'TP433');
  await fill(ret, 'date', isoInDays(34));

  // Grava voos, hotel e rent-a-car (separadores) e adjudica no separador ✓ Adjudicações.
  await form.getByRole('tab', { name: /Hotel/ }).click();
  await form.locator('#rtHotel').fill('Hôtel Ibis Roissy');
  await form.locator('#rtHotelCost').fill('600');
  await form.getByRole('tab', { name: /Carro/ }).click();
  await form.locator('#rtCarCo').fill('Europcar');
  await form.locator('#rtCarCost').fill('150');
  await form.getByRole('button', { name: 'Guardar deslocação' }).click();
  await form.waitFor({ state: 'detached' });

  // Espera a ficha redesenhada (o hotel já aparece no Alojamento) antes de reabrir.
  await page.locator('#fairSecStay').getByText('Hôtel Ibis Roissy').first().waitFor();
  // Reabrir mostra os valores pré-preenchidos (sem reset).
  await page.locator('#fairAddTravel').click();
  await form.waitFor();
  assert((await form.locator('.fc-card').count()) === 2, 'Os voos não voltaram como cartões');
  assert(
    (await form.locator('#rtHotel').inputValue()) === 'Hôtel Ibis Roissy',
    'Hotel não persistiu no quadro',
  );
  assert((await form.locator('#rtCarCo').inputValue()) === 'Europcar', 'Rent-a-car não persistiu no quadro');
  await page.locator('#modal [data-close]').first().click();
  await form.waitFor({ state: 'detached' });

  // Adjudicar todas as deslocações pendentes diretamente na Central de Adjudicações.
  await showFairTab(page, 'adjudicacoes');
  await page.locator('#adjAwardAllTripsBtn').click();

  const byCategory = {};
  for (let i = 0; i < 50; i++) {
    const costs = (await api.call(`/records/cost?fairId=${fair.id}`)).items;
    for (const k of Object.keys(byCategory)) delete byCategory[k];
    for (const c of costs) byCategory[c.category] = (byCategory[c.category] || 0) + Number(c.amount);
    if (Object.keys(byCategory).length >= 3) break;
    await page.waitForTimeout(100);
  }
  const got = JSON.stringify(byCategory);
  assert(byCategory['Viagens'] === 400, `Custo de Viagens errado: ${got}`);
  assert(byCategory['Hotel'] === 600, `Custo de Hotel errado: ${got}`);
  assert(byCategory['Despesas de Mobilidade'] === 150, `Custo de Mobilidade errado: ${got}`);

  const travel = (await api.call(`/records/travel?fairId=${fair.id}`)).items;
  assert(travel.length === 2, `Voos gravados: ${travel.length}`);
  const states = travel.flatMap((t) => (t.workerIds || []).map((w) => t.passengerStatus?.[w]));
  assert(states.length === 4, `Passageiros nos voos: ${states.length}`);
  assert(
    states.every((s) => s === 'Emitida'),
    `Estados dos passageiros: ${states.join(', ')}`,
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

// Abrir e fechar a janela sem mexer em nada não pode perguntar "Há alterações por gravar".
await e2e('Nova Deslocação fecha sem aviso', async ({ api, open }) => {
  const fair = await createFair(api);
  const w = await createWorker(api, { name: 'Rui Teste' });
  await assignToFair(api, fair.id, w.id);
  const { page, consoleErrors } = await open();
  const dialogs = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    d.dismiss();
  });
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await openFromStatusPanel(page, 'Sem viagens registadas');
  const form = page.locator('#rtForm');
  await form.waitFor();
  await page.waitForTimeout(400);
  await page.locator('#modal [data-close]:visible').first().click();
  await form.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  assert(dialogs.length === 0, `Perguntou sem alterações: ${JSON.stringify(dialogs)}`);
  assert(!(await form.count()), 'A janela não fechou');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

// A janela de rotas só pergunta "Há alterações por gravar" se o utilizador escreveu alguma coisa.
for (const mode of ['lateral', 'janela'])
  await e2e(`Janela de rotas (${mode}) fecha sem perguntar quando nada mudou`, async ({ api, open }) => {
    const fair = await createFair(api);
    const w = await createWorker(api, { name: 'João Conceição' });
    await assignToFair(api, fair.id, w.id);
    const { page, context, consoleErrors } = await open();
    await context.addInitScript((m) => localStorage.setItem('slLitePanelMode', m), mode);
    await page.reload();
    await page.locator('#nav').waitFor();
    const asked = [];
    page.on('dialog', (d) => {
      asked.push(d.message());
      d.dismiss();
    });
    await goPage(page, 'fairs');
    await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
    await showFairTab(page, 'tudo');
    await openFromStatusPanel(page, 'Sem viagens registadas');
    const form = page.locator('#rtForm');
    await form.waitFor();
    // Percorrer os separadores e campos sem escrever (foco e cliques) não suja a janela.
    await form.getByRole('tab', { name: /Hotel/ }).click();
    await form.locator('#rtHotel').click();
    await form.locator('#rtHotelIn').focus();
    await form.getByRole('tab', { name: /Quadro final/ }).click();
    await form.getByRole('tab', { name: /Voos/ }).click();
    await page.locator('#modal [data-close]').first().click();
    await page.locator('#modal').waitFor({ state: 'detached' });
    assert(asked.length === 0, `Perguntou sem alterações: ${asked.join(' | ')}`);

    // Com um valor escrito, pergunta; recusar mantém a janela.
    await openFromStatusPanel(page, 'Sem viagens registadas');
    await page.locator('#rtForm').getByRole('tab', { name: /Hotel/ }).click();
    await page.locator('#rtForm #rtHotel').fill('Ibis');
    await page.locator('#modal [data-close]').first().click();
    assert(asked.length === 1, `Devia ter perguntado uma vez: ${asked.length}`);
    assert(await page.locator('#rtForm').isVisible(), 'A janela fechou apesar de recusar');
    assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
  });

// v0.93 (1.10/1.11): preço por noite editável e taxa turística limitada às primeiras N noites.
await e2e('Hotel: preço por noite editável e máx. noites com taxa', async ({ api, open }) => {
  const fair = await createFair(api);
  const w = await createWorker(api, { name: 'Rui Teste' });
  await assignToFair(api, fair.id, w.id);
  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await openFromStatusPanel(page, 'Sem viagens registadas');
  const form = page.locator('#rtForm');
  await form.waitFor();
  await form.getByRole('tab', { name: /Hotel/ }).click();
  await form.locator('#rtRateSINGLE').fill('65');
  await form.locator('#rtRateTax').fill('2');
  await form.locator('#rtRateTaxMax').fill('2');
  await form.locator('#rtAddSingle').click();
  const room = form.locator('[data-rth-room]').first();
  await room.locator('[data-rth-in]').first().fill(isoInDays(30));
  await room.locator('[data-rth-in]').first().dispatchEvent('change');
  await room.locator('[data-rth-out]').first().fill(isoInDays(34));
  await room.locator('[data-rth-out]').first().dispatchEvent('change');
  await form.locator('#rtShowNights').click();
  const cells = page.locator('#rtNightsHost [data-rth-night]');
  await cells.first().waitFor();
  assert((await cells.count()) === 4, `Noites na tabela: ${await cells.count()}`);
  const footTotal = async () => (await page.locator('#rtNightsHost tfoot th').nth(3).innerText()).trim();
  const before = await footTotal();
  await cells.nth(1).fill('90');
  await cells.nth(1).press('Tab');
  await page.waitForFunction(() => document.querySelector('#rtNightsHost [data-rth-night].is-changed'));
  const after = await footTotal();
  assert(
    /Calcular preços dos quartos/.test(await form.locator('#rtRatesStale').innerText()),
    'Falta o aviso para recalcular os quartos',
  );
  assert(before !== after, `O total não mudou (${before} → ${after})`);
  // Total = 3×65 + 90 + taxa 2 noites × 2 € = 289 €
  assert(/289/.test(after), `Total esperado 289 €, veio ${after}`);
  let saved;
  for (let i = 0; i < 40; i++) {
    saved = (await api.call(`/records/fair/${fair.id}`)).item?.hotelRates;
    if (saved?.overrides && Object.keys(saved.overrides).length) break;
    await page.waitForTimeout(100);
  }
  assert(saved?.taxMaxNights === 2, `taxMaxNights gravado: ${JSON.stringify(saved)}`);
  const night = Object.keys(saved.overrides)[0];
  assert(saved.overrides[night].SINGLE === 90, `Override gravado: ${JSON.stringify(saved)}`);

  // Fechar (descartando o quadro) e reabrir: o valor editado mantém-se e «Repor» volta à tarifa base.
  page.on('dialog', (d) => d.accept());
  await page.locator('#modal [data-close]').first().click();
  await form.waitFor({ state: 'detached' });
  await page.locator('#fairAddTravel').click();
  await form.waitFor();
  await form.getByRole('tab', { name: /Hotel/ }).click();
  assert((await form.locator('#rtRateTaxMax').inputValue()) === '2', 'Máx. noites não persistiu');
  await form.locator('#rtAddSingle').click();
  const room2 = form.locator('[data-rth-room]').first();
  await room2.locator('[data-rth-in]').first().fill(isoInDays(30));
  await room2.locator('[data-rth-in]').first().dispatchEvent('change');
  await room2.locator('[data-rth-out]').first().fill(isoInDays(34));
  await room2.locator('[data-rth-out]').first().dispatchEvent('change');
  await form.locator('#rtShowNights').click();
  const changed = page.locator('#rtNightsHost [data-rth-night].is-changed');
  await changed.first().waitFor();
  assert((await changed.first().inputValue()) === '90', 'O preço da noite não persistiu');
  await page.locator('#rtNightsHost [data-rth-reset]').first().click();
  await page.waitForFunction(() => !document.querySelector('#rtNightsHost [data-rth-night].is-changed'));
  assert(/264/.test(await footTotal()), `Total depois de repor: ${await footTotal()}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
