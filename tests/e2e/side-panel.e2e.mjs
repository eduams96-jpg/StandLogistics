// v0.54: janelas em painel lateral (ficha visível), grelhas grandes em largura total com "Voltar à ficha".
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';

async function openFair(page, fairId) {
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await page.locator('#fairStatusPanel').waitFor();
  await showFairTab(page, 'tudo');
}

await e2e('Painel lateral e janelas largas', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const { page, consoleErrors } = await open({ width: 1366, height: 768 });
  await openFair(page, fairId);

  // (a) "+ Camião" abre ao lado; a ficha continua visível e com scroll.
  await page.locator('#fairAddTruck').click();
  const panel = page.locator('#modal.side');
  await panel.waitFor();
  await page.waitForTimeout(300); // fim da animação de entrada
  const box = await panel.boundingBox();
  assert(box.width >= 480 && box.width <= 1366 * 0.5 + 1, `Largura do painel: ${box.width}`);
  assert(
    Math.round(box.x + box.width) === 1366,
    `O painel não está encostado à direita: ${box.x}+${box.width}`,
  );
  const status = await page.locator('#fairStatusPanel').boundingBox();
  assert(status && status.x + 10 < box.x, 'A ficha não está visível à esquerda do painel');
  const y0 = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollBy(0, 400));
  assert((await page.evaluate(() => window.scrollY)) > y0, 'A ficha não faz scroll com o painel aberto');
  assert(
    (await page.locator('[data-side-back-main]').count()) === 0,
    'Formulário normal não deve ter "Voltar à ficha"',
  );
  await page.locator('#modal [data-close]').first().click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  // (b) Painel Transporte (cotações): largura total com "← Voltar à ficha".
  await page.locator('#fairTransportPanelBtn').click();
  await page.locator('#modal.side.wide').waitFor();
  await page.waitForTimeout(300);
  const wide = await page.locator('#modal').boundingBox();
  assert(wide.width > 1366 * 0.6, `Janela larga estreita: ${wide.width}`);
  await page.locator('[data-side-back-main]').click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  // (c) Fora da ficha (Nova Feira na página Feiras): lateral, sem "Voltar à ficha", obrigatórios marcados.
  await goPage(page, 'fairs');
  await page.locator('#newFair').click();
  await page.locator('#modal.side #fairForm').waitFor();
  assert(
    (await page.locator('[data-side-back-main]').count()) === 0,
    'Nova Feira não deve ter "Voltar à ficha"',
  );
  const nameLabel = await page.locator('#fairForm label', { has: page.locator('#fName') }).innerText();
  assert(nameLabel.includes('*'), `Campo obrigatório sem asterisco: ${nameLabel}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Painel lateral: voltar atrás', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  await api.call('/records/fair_transport_doc', {
    method: 'POST',
    json: {
      fairId,
      docType: 'freight_quote',
      carrier: 'Transportes Ribeirão',
      price: 1000,
      surcharge: 10,
      vehicle: '1 FTL (13.6 LDM)',
    },
  });
  const { page, context } = await open({ width: 1366, height: 768 });
  page.on('dialog', (d) => d.accept());
  await context.route('mailto:*', (r) => r.abort());
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openFair(page, fairId);

  // (d) Painel Transporte → "+ Cotação" (editor por cima) → "← 🚚 Transporte…" volta ao mesmo painel
  // (mesmo nó, com o estado).
  await page.locator('#fairTransportPanelBtn').click();
  await page.locator('#addQuoteBtn').waitFor();
  await page.evaluate(() => (document.getElementById('modalContainer').__marca = 'comparador'));
  await page.locator('#addQuoteBtn').click();
  const back = page.locator('[data-side-back]');
  await back.waitFor();
  assert((await back.innerText()).includes('🚚 Transporte'), `Botão voltar: ${await back.innerText()}`);
  await back.click();
  await page.locator('#addQuoteBtn').waitFor();
  const marca = await page.evaluate(() => document.getElementById('modalContainer').__marca);
  assert(marca === 'comparador', 'O painel anterior não foi reposto (estado perdido)');

  // (e) Escolher, adjudicar e gravar → depois de fechar, a pilha fica vazia.
  await page.locator('[data-quote-pick]').first().click();
  await page.locator('#adjMailBtn').click();
  for (
    let i = 0;
    i < 50 &&
    !(await api.call(`/records/fair_transport_doc?fairId=${fairId}`)).items.some(
      (q) => q.status === 'Adjudicada',
    );
    i++
  ) {
    await page.waitForTimeout(100);
  }
  if (await page.locator('#modal').count()) await page.locator('[data-side-back-main]').first().click();
  await page.locator('#modal').waitFor({ state: 'detached' });
  await page.locator('#fairAddTruck').click();
  await page.locator('#modal.side').waitFor();
  assert((await page.locator('[data-side-back]').count()) === 0, 'A pilha não ficou vazia depois de fechar');
});

await e2e('Painel lateral: redesenhar a mesma janela não cria "voltar"', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const { page } = await open({ width: 1366, height: 768 });
  await openFair(page, fairId);
  await page.locator('#fairTransportPanelBtn').click();
  await page.locator('#addQuoteBtn').click();
  await page.locator('#fqCarrier').fill('Transportes Ribeirão');
  await page.locator('#fqPrice').fill('900');
  await page.locator('#modal button', { hasText: 'Guardar Cotação' }).click();
  await page.locator('[data-quote-pick]').first().waitFor();
  const backs = await page.locator('[data-side-back]').count();
  assert(
    backs === 0,
    `Depois de gravar, o painel Transporte mostra ${backs} botão(ões) de voltar para cópias antigas`,
  );
});

await e2e('Painel lateral: alterações por gravar', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const { page } = await open({ width: 1366, height: 768 });
  await openFair(page, fairId);
  const dialogs = [];
  let answer = false;
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    answer ? d.accept() : d.dismiss();
  });

  // (g) escrever e carregar em Esc pergunta; recusar mantém; aceitar fecha.
  await page.locator('#fairAddTruck').click();
  await page.locator('#etRef').fill('REF-1');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  assert(
    dialogs.some((m) => m.includes('alterações por gravar')),
    `Sem pergunta: ${JSON.stringify(dialogs)}`,
  );
  assert((await page.locator('#modal').count()) === 1, 'Fechou apesar de recusar');
  answer = true;
  await page.locator('#modal [data-close]').first().click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  // (h) sem escrever, Esc fecha sem perguntar.
  dialogs.length = 0;
  await page.locator('#fairAddTruck').click();
  await page.locator('#modal').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });
  assert(dialogs.length === 0, `Perguntou sem alterações: ${JSON.stringify(dialogs)}`);

  // (i) gravar não pergunta.
  await page.locator('#fairAddTruck').click();
  await page.locator('#etCost').fill('500');
  await page.locator('#modal button.primary', { hasText: 'Guardar' }).click();
  await page.locator('#modal').waitFor({ state: 'detached' });
  assert(dialogs.length === 0, `Perguntou ao gravar: ${JSON.stringify(dialogs)}`);

  // (j) com o painel aberto, a pergunta de texto (askText) aparece por cima e o painel mantém-se.
  await page.locator('#fairAddTruck').click();
  await page.locator('#modal').waitFor();
  await page.evaluate(() => document.getElementById('fairSaveTemplate').click());
  const ask = page.locator('.ask-dialog');
  await ask.waitFor();
  const onTop = await page.evaluate(() => {
    const r = document.querySelector('.ask-dialog').getBoundingClientRect();
    return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.ask-dialog');
  });
  assert(onTop, 'A pergunta de texto ficou escondida atrás do painel');
  await page.locator('.ask-dialog [data-ask-cancel]').click();
  assert((await page.locator('#modal').count()) === 1, 'O painel fechou com a pergunta de texto');
});

await e2e('Painel lateral: interruptor nas Definições', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const { page } = await open({ width: 1366, height: 768 });
  const toggle = page.locator('#panelModeToggle');

  // (k) desligar nas Definições → janelas centradas, também depois de recarregar; voltar a ligar.
  await goPage(page, 'settings');
  await toggle.waitFor();
  assert(await toggle.isChecked(), 'O painel lateral devia estar ligado por omissão');
  await toggle.uncheck();
  await openFair(page, fairId);
  await page.locator('#fairAddTruck').click();
  await page.locator('#modal').waitFor();
  assert(
    !(await page.locator('#modal').getAttribute('class')).includes('side'),
    'Desligado mas abriu ao lado',
  );
  await page.keyboard.press('Escape');
  await page.reload();
  await openFair(page, fairId);
  await page.locator('#fairAddTruck').click();
  await page.locator('#modal').waitFor();
  assert(
    !(await page.locator('#modal').getAttribute('class')).includes('side'),
    'A preferência não ficou guardada',
  );
  await page.keyboard.press('Escape');
  await goPage(page, 'settings');
  await toggle.check();
  await openFair(page, fairId);
  await page.locator('#fairAddTruck').click();
  await page.locator('#modal.side').waitFor();
});

await e2e('Painel lateral: não perder alterações (revisão final)', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  await api.call('/records/fair_transport_doc', {
    method: 'POST',
    json: {
      fairId,
      docType: 'freight_quote',
      carrier: 'Transportes Ribeirão',
      price: 1000,
      surcharge: 10,
      vehicle: '1 FTL (13.6 LDM)',
    },
  });
  const { page } = await open({ width: 1366, height: 768 });
  const dialogs = [];
  page.on('dialog', (d) => (dialogs.push(d.message()), d.dismiss()));
  await openFair(page, fairId);

  // (1) Janela "mãe" com alterações → abrir uma "filha" → Esc volta à mãe (não fecha tudo).
  await page.locator('#fairTransportPanelBtn').click();
  await page.locator('#addQuoteBtn').waitFor();
  await page.evaluate(() =>
    document.getElementById('modalContainer').dispatchEvent(new Event('input', { bubbles: true })),
  );
  await page.locator('#addQuoteBtn').click();
  await page.locator('[data-side-back]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#addQuoteBtn').waitFor();
  // "Voltar à ficha" (fechar tudo) com a mãe alterada pergunta; recusar mantém tudo. O editor da cotação
  // não é largo (sem botão "Voltar à ficha"): o fecho total é o mesmo evento que esse botão envia.
  await page.locator('#addQuoteBtn').click();
  await page.locator('[data-side-back]').waitFor();
  await page.locator('#modal').dispatchEvent('side-close');
  await page.waitForTimeout(200);
  assert(
    dialogs.some((m) => m.includes('alterações por gravar')),
    `Sem pergunta: ${JSON.stringify(dialogs)}`,
  );
  assert((await page.locator('#modal').count()) === 1, 'Fechou apesar de recusar');

  // (2) Formulário a meio + clicar noutra página do menu → pergunta; recusar fica na ficha com o formulário.
  await page.locator('[data-side-back]').click();
  await page
    .locator('[data-side-back-main]')
    .first()
    .evaluate((b) => b.closest('#modal').remove());
  dialogs.length = 0;
  await page.locator('#fairAddTruck').click();
  await page.locator('#etRef').fill('REF-2');
  await page.locator('#nav [data-page="today"]').click();
  await page.waitForTimeout(300);
  assert(
    dialogs.some((m) => m.includes('alterações por gravar')),
    'Mudar de página não perguntou',
  );
  assert(
    (await page.locator('#etRef').inputValue()) === 'REF-2',
    'O formulário perdeu-se ao mudar de página',
  );
});

await e2e('Painel lateral: mudar de página fecha a janela sem alterações', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const { page } = await open({ width: 1366, height: 768 });
  await openFair(page, fairId);
  await page.locator('#fairAddTruck').click();
  await page.locator('#modal').waitFor();
  await page.locator('#nav [data-page="today"]').click();
  await page.locator('#modal').waitFor({ state: 'detached' });
});
