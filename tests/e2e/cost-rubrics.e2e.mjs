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
  // v0.56: custo fora das 8 rubricas e uma fatura → linha "Outras despesas" e coluna "Faturado".
  const { item: other } = await api.call('/records/cost', {
    method: 'POST',
    json: { fairId: fair.id, category: 'Outros', costStage: 'Gasto', amount: 120, description: 'Seguro' },
  });
  await api.call('/records/invoice', {
    method: 'POST',
    json: { fairId: fair.id, costId: other.id, number: 'FT 9', amount: 120, status: 'Paga' },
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
  const rows = csv.split(/\r?\n/).map((l) => l.split(';').map((v) => v.replace(/^"|"$/g, '')));
  const header = rows.find((r) => r[0] === 'Rubrica Oficial');
  assert(header?.at(-1) === 'Faturado (€)', `Cabeçalho do CSV: ${header}`);
  const otherLine = rows.find((r) => r[0] === 'Outras despesas');
  assert(
    otherLine && otherLine[4] === '120.00' && otherLine.at(-1) === '120.00',
    `Outras despesas: ${otherLine}`,
  );
  const total = rows.find((r) => r[0] === 'TOTAL GLOBAL');
  assert(total[4] === '2770.00' && total.at(-1) === '120.00', `Total do CSV: ${total}`);

  // A impressão abre uma janela nova com a folha; o diálogo de impressão fica neutralizado.
  await context.addInitScript(() => (window.print = () => {}));
  const [sheet] = await Promise.all([
    context.waitForEvent('page'),
    page.locator('#fairPrintCostsBtn').click(),
  ]);
  await sheet.waitForLoadState();
  const text = await sheet.locator('body').innerText();
  assert(/2\s?650/.test(text.replace(/ | /g, ' ')), 'A folha impressa não mostra os 2 650 €');
  assert(
    /Outras despesas/.test(text) && /Faturado/i.test(text),
    'Folha impressa sem "Outras despesas" ou Faturado',
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
