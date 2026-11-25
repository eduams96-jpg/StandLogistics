// v0.58: painel único "Transporte" (cotações → adjudicação → camiões) e ligações da secção Transportes.
import { e2e, goPage, assert, showFairTab, openFromStatusPanel } from './helpers/session.mjs';
import { createFair, createSupplier } from './helpers/fixtures.mjs';

const quote = (fairId, carrier, exportPrice) => ({
  fairId,
  docType: 'freight_quote',
  carrier,
  vehicleType: '1 FTL (13.6 LDM)',
  exportPrice,
  priceBase: exportPrice,
  includesReturn: false,
  route: 'Lisboa (Exportação)',
  status: 'Recebida',
});

async function openFair(page, fairId, tab = 'tudo') {
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await page.locator('#fairStatusPanel').waitFor();
  await showFairTab(page, tab);
  await page.locator('#fairSecTransport').waitFor({ state: 'attached' });
}

async function until(page, fn, tries = 60) {
  for (let i = 0; i < tries; i++) {
    if (await fn()) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

const list = async (api, type, fairId) => (await api.call(`/records/${type}?fairId=${fairId}`)).items;

await e2e('Painel Transporte: cotações → adjudicação → camião', async ({ api, open }) => {
  const fair = await createFair(api);
  await createSupplier(api);
  for (const q of [quote(fair.id, 'Transportes Ribeirão', 1500), quote(fair.id, 'Trans Caro', 2000)])
    await api.call('/records/fair_transport_doc', { method: 'POST', json: q });
  await api.call('/records/fair_transport_doc', {
    method: 'POST',
    json: { fairId: fair.id, docType: 'Passe / Autorização de Pavilhão', ref: 'P-77' },
  });
  const cheap = (await list(api, 'fair_transport_doc', fair.id)).find(
    (x) => x.carrier === 'Transportes Ribeirão',
  );

  const { page, context, consoleErrors } = await open();
  const mailtos = [];
  await context.route('mailto:*', (route) => {
    mailtos.push(route.request().url());
    route.abort();
  });
  page.on('dialog', (d) => d.accept());
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openFair(page, fair.id);

  // (1) Linha da ida: "Cotações 2"; o passo abre o painel no bloco Cotações.
  const step = page.locator('#fairSecTransport [data-transport-step="cotacoes"][data-transport-leg="ida"]');
  assert((await step.innerText()).includes('Cotações 2'), `Passo cotações: ${await step.innerText()}`);
  // (3) O documento geral aparece no bloco "Documentos gerais".
  const general = page.locator('#fairSecTransport [data-transport-general-docs]');
  assert((await general.innerText()).includes('P-77'), 'Documento geral em falta');
  // Sem danos registados não há linha de danos.
  assert((await page.locator('[data-transport-claims]').count()) === 0, 'Linha de danos sem danos');

  await step.click();
  const panel = page.locator('#modal');
  await panel.locator('[data-panel-step="cotacoes"]').waitFor();
  assert((await panel.locator('h3').first().innerText()).includes('🚚 Transporte'), 'Título do painel');
  for (const s of ['cotacoes', 'adjudicacao', 'camioes'])
    assert((await panel.locator(`[data-panel-step="${s}"]`).count()) === 1, `Falta o bloco ${s}`);

  // "✓ Escolher" na mais barata → quadro dessa cotação → "✓ Adjudicar e abrir e-mail".
  await panel.locator(`[data-quote-pick="${cheap.id}"]`).click();
  const mail = panel.locator('#adjMailBtn');
  await mail.waitFor();
  assert((await mail.innerText()).includes('Adjudicar'), `Botão do e-mail: ${await mail.innerText()}`);
  assert(
    (await panel.locator('#adjTotal').innerText()).includes('1500'),
    'O quadro não vem da cotação escolhida',
  );
  await mail.click();
  const awarded = await until(page, async () => {
    const q = (await list(api, 'fair_transport_doc', fair.id)).find((x) => x.id === cheap.id);
    return q?.status === 'Adjudicada' && (await list(api, 'cost', fair.id)).length > 0;
  });
  assert(awarded, 'A cotação não foi adjudicada');
  let costs = await list(api, 'cost', fair.id);
  const quoteCosts = costs.filter((c) => c.linkedEntityType === 'freight_quote');
  assert(quoteCosts.length === 1, `Custos da cotação: ${quoteCosts.length}`);
  await until(page, async () => mailtos.length > 0);

  // (2) Bloco Camiões: matrícula da ida → camião ligado à cotação, sem custo próprio.
  const row = panel.locator('[data-panel-truck="ida"]');
  await row.waitFor();
  await row.locator('input[name="matricula"]').fill('00-AA-00');
  await row.locator('[data-panel-truck-save]').click();
  assert(
    await until(page, async () => (await list(api, 'truck', fair.id)).length === 1),
    'Camião não criado',
  );
  const [truck] = await list(api, 'truck', fair.id);
  assert(truck.quoteId === cheap.id, `quoteId: ${truck.quoteId}`);
  assert(truck.leg === 'ida' && truck.status === 'Adjudicado', `Camião: ${truck.leg} ${truck.status}`);
  assert(truck.plate === '00-AA-00', `Matrícula: ${truck.plate}`);
  costs = await list(api, 'cost', fair.id);
  assert(!costs.some((c) => c.linkedEntityType === 'truck'), 'Criou um custo de camião a dobrar');

  // Fechar o painel redesenha a ficha.
  await panel.locator('[data-close]').first().click();
  await page.locator('#modal').waitFor({ state: 'detached' });
  await page.locator('#fairSecTransport', { hasText: '✓ Adjudicado (cotação)' }).waitFor();
  const status = await page.locator('#fairStatusPanel').textContent();
  assert(!status.includes('por adjudicar'), 'O "O que falta" ainda diz "por adjudicar"');

  // A janela "✎" do camião numa perna adjudicada por cotação não mostra o valor.
  await page.locator('#fairSecTransport [data-fair-truck]').first().click();
  await page.locator('#etLeg').waitFor();
  assert(!(await page.locator('#etCostWrap').isVisible()), 'O valor do camião está visível');
  await page.locator('#modal [data-close]').first().click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Painel Transporte: eliminar cotação adjudicada limpa custo e camião', async ({ api, open }) => {
  const fair = await createFair(api);
  const doc = await api.call('/records/fair_transport_doc', {
    method: 'POST',
    json: { ...quote(fair.id, 'Trans A', 900), status: 'Adjudicada' },
  });
  const qid = doc.id || doc.item?.id || (await list(api, 'fair_transport_doc', fair.id))[0].id;
  await api.call('/records/cost', {
    method: 'POST',
    json: { fairId: fair.id, amount: 900, linkedEntityType: 'freight_quote', linkedEntityId: qid },
  });
  await api.call('/records/truck', {
    method: 'POST',
    json: { fairId: fair.id, leg: 'ida', status: 'Adjudicado', quoteId: qid, plate: 'AA-00-BB' },
  });
  const { page, consoleErrors } = await open();
  let asked = '';
  page.on('dialog', (d) => {
    asked = d.message();
    d.accept();
  });
  await openFair(page, fair.id);
  await page.locator('#fairTransportPanelBtn').click();
  const panel = page.locator('#modal');
  await panel.locator(`[data-del-quote="${qid}"]`).click();
  assert(
    await until(page, async () => (await list(api, 'fair_transport_doc', fair.id)).length === 0),
    'A cotação adjudicada não foi eliminada',
  );
  assert(asked.startsWith('Eliminar esta cotação adjudicada?'), `Confirmação: ${asked}`);
  const costs = await list(api, 'cost', fair.id);
  assert(!costs.some((c) => c.linkedEntityType === 'freight_quote'), 'Ficou custo da cotação eliminada');
  const [truck] = await list(api, 'truck', fair.id);
  assert(!truck.quoteId && truck.status === 'Em Cotação', `Camião: "${truck.quoteId}" ${truck.status}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Painel Transporte: modo janela volta ao painel depois do editor', async ({ api, open }) => {
  const fair = await createFair(api);
  await api.call('/records/fair_transport_doc', { method: 'POST', json: quote(fair.id, 'Trans A', 900) });
  const { page, consoleErrors } = await open();
  await page.evaluate(() => localStorage.setItem('slLitePanelMode', 'janela'));
  await openFair(page, fair.id);

  await page.locator('#fairTransportPanelBtn').click();
  const panel = page.locator('#modal');
  await panel.locator('[data-panel-step="cotacoes"]').waitFor();
  assert(!(await panel.getAttribute('class')).includes('side'), 'Abriu em painel lateral no modo janela');
  assert((await panel.locator('[data-quote-pick]').count()) === 1, 'Linhas de cotação');

  await panel.locator('#addQuoteBtn').click();
  await page.locator('#fqCarrier').fill('Trans B');
  await page.locator('#fqExportPrice').fill('800');
  await page.locator('#modal button', { hasText: 'Guardar Cotação' }).click();
  await page.locator('#modal [data-panel-step="cotacoes"]').waitFor();
  assert(
    await until(page, async () => (await page.locator('#modal [data-quote-pick]').count()) === 2),
    'O painel não voltou com mais uma cotação',
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Painel Transporte: barra de Preparar, Mais ▾, passo e 1024 px', async ({ api, open }) => {
  const fair = await createFair(api);
  await api.call('/records/fair_transport_doc', { method: 'POST', json: quote(fair.id, 'Trans A', 900) });
  await api.call('/records/fair_transport_doc', {
    method: 'POST',
    json: { fairId: fair.id, docType: 'cargo_damage_claim', status: 'Pendente / Em Peritagem' },
  });
  const { page, consoleErrors } = await open({ width: 1024, height: 768 });
  await openFair(page, fair.id, 'preparar');

  // (6) Sem scroll horizontal a 1024 px.
  const wide = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert(wide[0] <= wide[1], `Scroll horizontal: ${wide[0]} > ${wide[1]}`);

  // (5) Os atalhos de Transporte e Credenciação saíram do topo de Preparar; o painel abre diretamente do cartão Transporte.
  assert(
    (await page
      .locator('.fair-phase-bar[data-phases="preparar"] [data-phase-click="fairTransportPanelBtn"]')
      .count()) === 0,
    'Atalho Transporte ainda está na barra de topo de Preparar',
  );
  await page.locator('#fairTransportPanelBtn').click();
  await page.locator('#modal [data-panel-step="cotacoes"]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });

  // Os 5 botões extra ficam visíveis diretamente em Transportes (sem menu Mais ▾ oculto).
  assert((await page.locator('#fairSecTransport details.fair-more').count()) === 0, 'Ainda tem Mais ▾');
  for (const id of [
    'fairFreightQuotesBtn',
    'fairSecAdjudicationBtn',
    'fairCargoPlannerBtn',
    'fairCargoClaimsBtn',
    'fairFleetTimelineBtn',
  ]) {
    assert(await page.locator(`#${id}`).isVisible(), `Botão ${id} escondido`);
  }
  await page.locator('#fairSecAdjudicationBtn').click();
  await page.locator('#modal [data-panel-step="adjudicacao"]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });

  // Danos registados: a linha aparece e abre os Danos.
  await page.locator('[data-transport-claims]').click();
  await page.locator('#modal', { hasText: 'Dano' }).first().waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });

  // "+ camião" da perna abre o formulário com a perna escolhida.
  await page.locator('[data-transport-add-truck="ida"]').click();
  await page.locator('#etLeg').waitFor();
  assert((await page.locator('#etLeg').inputValue()) === 'ida', 'Perna do novo camião');
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });

  // "O que falta" → "por adjudicar" abre o painel no passo Adjudicação.
  await openFromStatusPanel(page, 'Transporte de ida por adjudicar');
  await page.locator('#modal [data-panel-step="adjudicacao"]').waitFor();
  const target = await until(page, () =>
    page.evaluate(
      () => document.activeElement?.closest('[data-panel-step]')?.dataset.panelStep === 'adjudicacao',
    ),
  );
  assert(target, 'O painel não foi para o passo Adjudicação');
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'detached' });

  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Página Transportes: redesenha ao fechar o painel depois de adjudicar', async ({ api, open }) => {
  const fair = await createFair(api);
  const doc = await api.call('/records/fair_transport_doc', {
    method: 'POST',
    json: quote(fair.id, 'Trans A', 900),
  });
  await api.call('/records/truck', {
    method: 'POST',
    json: { fairId: fair.id, company: 'Camião Z', status: 'Em Cotação' },
  });
  const qid = doc.item?.id || doc.id;
  const { page, context, consoleErrors } = await open();
  await context.route('mailto:*', (route) => route.abort());
  page.on('dialog', (d) => d.accept());
  await goPage(page, 'fleet');
  const rows = page.locator('.fleet-trucks .row:not(.head)');
  await rows.first().waitFor();
  assert((await rows.first().innerText()).includes('Em Cotação'), 'A linha do camião devia estar em cotação');
  await page.locator('#transportFairSelect').selectOption(fair.id);
  await page.locator('#openGlobalQuotesBtn').click();
  const panel = page.locator('#modal');
  await panel.locator(`[data-quote-pick="${qid}"]`).click();
  await panel.locator('#adjMailBtn').click();
  assert(
    await until(page, async () => (await list(api, 'truck', fair.id))[0]?.status === 'Adjudicado'),
    'O camião não foi ligado à cotação',
  );
  await panel.locator('[data-close]').first().click();
  await page.locator('#modal').waitFor({ state: 'detached' });
  assert(
    await until(page, async () => (await rows.first().innerText()).includes('Adjudicado')),
    'A página Transportes não foi redesenhada depois de adjudicar',
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Painel Transporte: camião adjudicado por si não fica ligado a cotação', async ({ api, open }) => {
  const fair = await createFair(api);
  await api.call('/records/fair_transport_doc', { method: 'POST', json: quote(fair.id, 'Trans A', 900) });
  const truck = (
    await api.call('/records/truck', {
      method: 'POST',
      json: { fairId: fair.id, leg: 'ida', company: 'Camiões X', status: 'Adjudicado', costAmount: 700 },
    })
  ).item;
  const { page, consoleErrors } = await open();
  await openFair(page, fair.id);
  await page.locator('#fairTransportPanelBtn').click();
  const row = page.locator('#modal [data-panel-truck="ida"]');
  await row.waitFor();
  await row.locator('input[name="matricula"]').fill('00-AA-00');
  await row.locator('[data-panel-truck-save]').click();
  assert(
    await until(page, async () => (await list(api, 'truck', fair.id))[0]?.plate === '00-AA-00'),
    'Camião não gravado',
  );
  const [saved] = await list(api, 'truck', fair.id);
  assert(saved.id === truck.id && !saved.quoteId, `quoteId: "${saved.quoteId}"`);
  assert(saved.status === 'Adjudicado', `Estado: ${saved.status}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
