// Fluxo 1: Nova Feira com recinto (lista com seta) e horário de Montagem → aparece em Feiras e em Hoje.
import { e2e, goPage, assert } from './helpers/session.mjs';
import { isoInDays } from './helpers/fixtures.mjs';

const NAME = 'Feira Ação Teste';

await e2e('Criar feira', async ({ api, open }) => {
  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator('#newFair').click();
  const form = page.locator('#fairForm');
  await form.waitFor();

  await form.locator('#fName').fill(NAME);
  // Recinto pela seta da lista: deve abrir e manter o menu aberto (erro corrigido na v0.51).
  const venue = form.locator('[data-combo-field="venues"]');
  await venue.locator('[data-combo-toggle]').click();
  await venue.locator('.combo-dropdown').getByText('Exponor', { exact: true }).click();
  assert((await form.locator('#fVenue').inputValue()) === 'Exponor', 'Recinto não ficou "Exponor"');
  assert(
    (await form.locator('#fCity').inputValue()) !== '',
    'A cidade não foi preenchida a partir do recinto',
  );

  await form.locator('#fBuildStartDate').fill(isoInDays(28));
  await form.locator('#fEventStartDate').fill(isoInDays(30));
  await form.locator('#fEventEndDate').fill(isoInDays(33));
  await form.getByRole('button', { name: 'Guardar', exact: true }).click();
  await form.waitFor({ state: 'detached' });

  const fairs = (await api.call('/records/fair')).items || [];
  const fair = fairs.find((f) => f.name === NAME);
  assert(fair, `A feira "${NAME}" não foi gravada`);
  assert(fair.venue === 'Exponor', `Recinto gravado: ${fair.venue}`);
  // Sem hora, a data fica só data (não se inventa 00:00) — antigo fair-corrections-v0401.
  assert(fair.buildStart === isoInDays(28), `Início de montagem gravado: ${fair.buildStart}`);

  await goPage(page, 'fairs');
  assert(await page.locator('#view').getByText(NAME).first().isVisible(), 'A feira não aparece em Feiras');
  await goPage(page, 'today');
  assert(await page.locator('#view').getByText(NAME).first().isVisible(), 'A feira não aparece em Hoje');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
