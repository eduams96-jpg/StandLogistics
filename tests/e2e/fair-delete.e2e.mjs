// v0.93: eliminar uma feira concluída. Um custo com o número da fatura gravado bloqueia; a pergunta avisa que
// o Controlo importado fica guardado.
import { e2e, goPage, assert } from './helpers/session.mjs';
import { createFair, isoInDays } from './helpers/fixtures.mjs';

await e2e('Eliminar feira: custo faturado bloqueia e a pergunta fala do Controlo', async ({ api, open }) => {
  const fair = await createFair(api, {
    name: 'Feira Concluída',
    state: 'Concluída',
    eventStart: isoInDays(-30),
    eventEnd: isoInDays(-27),
  });
  const cost = (
    await api.call('/records/cost', {
      method: 'POST',
      json: { fairId: fair.id, name: 'Stand', amount: 80, invoiceNumber: 'FT 1/2026' },
    })
  ).item;
  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator('#fairState').selectOption('closed');
  const del = page.locator(`#fairTable [data-delete-fair="${fair.id}"]`);
  await del.waitFor();
  await del.click();
  const dialog = page.locator('.ask-dialog');
  await dialog.waitFor();
  const text = await dialog.innerText();
  assert(/Os registos do Controlo importado ficam guardados\./.test(text), `Pergunta: ${text}`);
  await dialog.locator('input').fill('Feira Concluída');
  await dialog.locator('button[type="submit"]').click();
  await page
    .locator('#toast')
    .getByText(/custos faturados.*FT 1\/2026/)
    .waitFor();
  assert((await api.call(`/records/fair/${fair.id}`)).item?.id === fair.id, 'A feira foi eliminada');
  assert(Number((await api.call(`/records/cost/${cost.id}`)).item?.amount) === 80, 'O custo faturado mudou');
  const other = consoleErrors.filter((m) => !/status of 409/.test(m));
  assert(other.length === 0, `Erros de consola: ${other.join(' | ')}`);
});
