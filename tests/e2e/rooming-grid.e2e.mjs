// Fluxo 5: quadro de quartos na ficha da Feira — valores por quarto gravam sozinhos e somam em costAmount.
import { e2e, goPage, assert, openFromStatusPanel, showFairTab } from './helpers/session.mjs';
import { createFair, createWorker, assignToFair } from './helpers/fixtures.mjs';

async function accommodation(api, fairId) {
  return (await api.call(`/records/accommodation?fairId=${fairId}`)).items[0];
}

async function waitFor(fn, message) {
  for (let i = 0; i < 50; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error(message);
}

await e2e('Quadro de quartos', async ({ api, open }) => {
  const fair = await createFair(api);
  for (const name of ['João Conceição', 'Ana Simões']) {
    const w = await createWorker(api, { name });
    await assignToFair(api, fair.id, w.id);
  }
  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await openFromStatusPanel(page, 'Sem alojamento');
  await page.locator('#qsHotel').fill('Hôtel Ibis Roissy');
  await page.getByRole('button', { name: 'Guardar e distribuir quartos' }).click();
  await page.locator('#modal').waitFor({ state: 'detached' });

  const section = page.locator('#fairSecStay');
  const suggested = (await accommodation(api, fair.id)).rooms || [];
  assert(suggested.length === 1, `Quartos sugeridos para 2 pessoas: ${suggested.length}`);

  const prices = section.locator('[data-rg-price]');
  await prices.first().fill('300');
  await prices.first().blur();
  await section.locator('[data-rg-add="SINGLE"]').click();
  await waitFor(async () => (await prices.count()) === 2, 'O quarto Single não apareceu no quadro');
  await prices.nth(1).fill('200');
  await prices.nth(1).blur();

  await waitFor(
    async () => Number((await accommodation(api, fair.id)).costAmount) === 500,
    'costAmount não ficou 500',
  );
  const stay = await accommodation(api, fair.id);
  const saved = stay.rooms.map((r) => Number(r.price)).sort((a, b) => b - a);
  assert(JSON.stringify(saved) === '[300,200]', `Preços gravados: ${JSON.stringify(saved)}`);

  await page.reload();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await page.locator('#fairSecStay [data-rg-price]').first().waitFor();
  const shown = await page
    .locator('#fairSecStay [data-rg-price]')
    .evaluateAll((els) => els.map((e) => e.value));
  assert(
    JSON.stringify(shown) === '["300","200"]',
    `Valores no quadro depois de recarregar: ${JSON.stringify(shown)}`,
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
