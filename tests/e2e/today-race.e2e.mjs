// Regressão: navegar para outra página enquanto o Hoje ainda carrega não pode deixar o Hoje
// redesenhar-se por cima (o import de today-importance.js chegava depois da mudança de página).
import { e2e, goPage, assert } from './helpers/session.mjs';
import { createFair } from './helpers/fixtures.mjs';

await e2e('Hoje não se redesenha por cima de outra página', async ({ api, open }) => {
  const fair = await createFair(api, {});
  const { page } = await open();
  let hit;
  const hitP = new Promise((r) => (hit = r));
  await page.route('**/modules/today-importance.js*', async (route) => {
    hit();
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue().catch(() => {});
  });
  await page.locator('#nav [data-page="today"]').click();
  await hitP; // o Hoje já chegou ao import pendente
  await page.locator('#nav [data-page="fairs"]').click();
  await page.waitForTimeout(2500);
  await page
    .locator(`#view [data-open-fair="${fair.id}"]`)
    .first()
    .waitFor({ state: 'visible', timeout: 5000 });
  const heading = (await page.locator('#view h3').first().innerText()).trim();
  assert(heading !== 'Hoje', `a página Feiras foi substituída pelo Hoje (${heading})`);
});
