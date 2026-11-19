// Fluxo 3: cotação de frete com sobretaxa → "✓ Escolher" no painel Transporte preenche o quadro → custo com sobretaxa.
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { createFair, createSupplier } from './helpers/fixtures.mjs';

await e2e('Cotação de frete com sobretaxa', async ({ api, open }) => {
  const fair = await createFair(api);
  await createSupplier(api);
  const { page, context, consoleErrors } = await open();
  // O botão final abre o cliente de e-mail (mailto:); no teste fica só registado.
  const mailtos = [];
  await context.route('mailto:*', (route) => {
    mailtos.push(route.request().url());
    route.abort();
  });
  // A adjudicação pede confirmação (confirm) — aceitar, como o utilizador faria.
  page.on('dialog', (d) => d.accept());
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);

  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await page.locator('#fairTransportPanelBtn').click();
  await page.locator('#addQuoteBtn').click();
  assert(
    await page.getByLabel('Volta incluída no preço').isVisible(),
    'Falta a caixa Volta incluída no preço',
  );
  await page.locator('#fqCarrier').fill('Transportes Ribeirão');
  await page.locator('#fqPrice').fill('1000');
  await page.locator('#fqSurcharge').fill('10');
  await page.locator('#modal button', { hasText: 'Guardar Cotação' }).click();

  const saved = (await api.call(`/records/fair_transport_doc?fairId=${fair.id}`)).items;
  assert(
    saved.length === 1 && saved[0].includesReturn === false,
    'includesReturn não gravado: ' + JSON.stringify(saved),
  );

  await page.locator('[data-quote-pick]').click();
  const modal = page.locator('#modal');
  await modal.locator('[data-panel-step="adjudicacao"]').getByText('Cotação escolhida').waitFor();
  assert(
    (await modal.innerText()).includes('1100 €'),
    'O quadro não vem preenchido com 1100 € (valor + sobretaxa)',
  );

  // O handle devolvido por renderAdjudicationEditor: read() devolve as linhas do quadro.
  const handleRows = await page.evaluate(async () => {
    const { renderAdjudicationEditor } = await import('/modules/transport/adjudication-editor.js');
    const host = document.createElement('div');
    document.body.appendChild(host);
    const esc = (v) => String(v ?? '');
    const h = renderAdjudicationEditor(host, {
      fair: { id: 'x', name: 'F' },
      ctx: { esc, toast() {}, api() {} },
    });
    const rows = h.read();
    host.remove();
    return { isArray: Array.isArray(rows), n: rows?.length, save: typeof h.save };
  });
  assert(
    handleRows.isArray && handleRows.n === 2 && handleRows.save === 'function',
    'read() deve devolver as linhas: ' + JSON.stringify(handleRows),
  );

  // Antes do botão final não há adjudicação.
  let costs = (await api.call(`/records/cost?fairId=${fair.id}`)).items;
  assert(costs.length === 0, 'A adjudicação aconteceu antes de confirmar');

  await modal.getByRole('button', { name: /Adjudicar e abrir e-mail/ }).click();
  for (let i = 0; i < 50 && !costs.length; i++) {
    await page.waitForTimeout(100);
    costs = (await api.call(`/records/cost?fairId=${fair.id}`)).items;
  }
  assert(costs.length === 1, `Custos lançados: ${costs.length}`);
  assert(Number(costs[0].amount) === 1100, `Valor do custo: ${costs[0].amount}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
