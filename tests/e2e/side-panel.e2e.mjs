// v0.54: janelas em painel lateral (ficha visível), grelhas grandes em largura total com "Voltar à ficha".
import { e2e, goPage, assert } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';

async function openFair(page, fairId) {
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await page.locator('#fairStatusPanel').waitFor();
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

  // (b) Comparador de cotações: largura total com "← Voltar à ficha".
  await page.locator('#fairFreightQuotesBtn').click();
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
