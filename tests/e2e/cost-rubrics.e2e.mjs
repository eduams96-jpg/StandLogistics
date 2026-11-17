// Fluxo 7: Apuramento de Custos — Exportar Excel (.csv) e Imprimir funcionam e mostram os totais.
// (Erro da v0.47–v0.49: buildCostRubricsTable não existia e estes botões falhavam sem aviso.)
import fs from 'node:fs';
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { createFair } from './helpers/fixtures.mjs';

await e2e('Apuramento de Custos: exportar e imprimir', async ({ api, open }) => {
  const fair = await createFair(api);
  await api.call('/records/cost', {
    method: 'POST',
    json: {
      fairId: fair.id,
      category: 'Camiões',
      costStage: 'Adjudicado',
      amount: 2650,
      description: 'Camião',
    },
  });
  const { page, context, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#fairExportCostsBtn').click(),
  ]);
  const csv = fs.readFileSync(await download.path(), 'utf8');
  const truckLine = csv.split(/\r?\n/).find((l) => l.includes('Camiões'));
  assert(truckLine && /2650|2 650|2\.650/.test(truckLine), `Linha de Camiões no CSV: ${truckLine}`);

  // A impressão abre uma janela nova com a folha; o diálogo de impressão fica neutralizado.
  await context.addInitScript(() => (window.print = () => {}));
  const [sheet] = await Promise.all([
    context.waitForEvent('page'),
    page.locator('#fairPrintCostsBtn').click(),
  ]);
  await sheet.waitForLoadState();
  const text = await sheet.locator('body').innerText();
  assert(/2\s?650/.test(text.replace(/ | /g, ' ')), 'A folha impressa não mostra os 2 650 €');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
