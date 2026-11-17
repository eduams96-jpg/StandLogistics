// v0.56 (Dinheiro): a secção "Apuramento de Custos" da ficha lê o modelo fairMoney, mostra as linhas
// de cada rubrica no próprio sítio (abrir/fechar) e lembra as rubricas abertas depois de gravar.
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';
import { createFair } from './helpers/fixtures.mjs';
import { fairMoney } from '../../public/modules/money/fair-money.js';
import { localDay } from '../../public/modules/fair-status/text.js';

const FMT = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const norm = (s) =>
  String(s ?? '')
    .replace(/[\s  ]+/g, ' ')
    .trim();
const euro = (n) => norm(FMT.format(n));
const today = localDay();

async function openFair(page, fairId) {
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await showFairTab(page, 'tudo');
  await page.locator('#fairSecFinance').waitFor();
}
const lines = (page, rubric) => page.locator(`[data-money-lines="${rubric}"]`);
const visible = (loc) => loc.isVisible();

// Espera pelo redesenho da ficha (a secção antiga é substituída por uma nova).
async function markSection(page) {
  await page.evaluate(() => (document.getElementById('fairSecFinance').dataset.old = '1'));
}
async function waitRedraw(page) {
  await page.waitForFunction(() => {
    const s = document.getElementById('fairSecFinance');
    return s && !s.dataset.old;
  });
}

await e2e('Apuramento de Custos com linhas e faturas', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const [truck] = (await api.call(`/records/truck?fairId=${fairId}`)).items;
  const costs = (await api.call(`/records/cost?fairId=${fairId}`)).items;
  const truckCost = costs.find((c) => c.category === 'Camiões');
  // O custo do camião fica como a adjudicação o deixa: ligado ao camião e ao fornecedor.
  await api.call(`/records/cost/${encodeURIComponent(truckCost.id)}`, {
    method: 'PATCH',
    json: { ...truckCost, linkedEntityType: 'truck', linkedEntityId: truck.id, supplierId: truck.supplierId },
  });
  const post = (type, json) => api.call(`/records/${type}`, { method: 'POST', json: { fairId, ...json } });
  await post('cost', { category: 'Outros', costStage: 'Gasto', amount: 120, description: 'Seguro' });
  await post('budget', { category: 'Hotel', amount: 3000, description: 'Hotel' });

  const ws = await api.call(`/fairs/${fairId}/workspace`);
  const T = fairMoney(ws, { today }).totais;
  assert(T.comprometido === 2650 + 120, `Comprometido no modelo: ${T.comprometido}`);

  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.dismiss());
  await openFair(page, fairId);
  const sec = page.locator('#fairSecFinance');

  // (a) Resumo com os 5 valores do modelo.
  for (const k of ['orcamentado', 'comprometido', 'faturado', 'porPagar', 'saldo']) {
    const text = norm(await sec.locator(`[data-money-total="${k}"]`).innerText());
    assert(text === euro(T[k]), `Resumo ${k}: "${text}" ≠ ${euro(T[k])}`);
  }

  // (b) Camiões abre e mostra a linha do camião adjudicado (Transportes, empresa, sem fatura).
  assert(!(await visible(lines(page, 'Camiões'))), 'Camiões já aberto antes do clique');
  await sec.locator('[data-money-toggle="Camiões"]').click();
  const truckLines = lines(page, 'Camiões');
  assert(await visible(truckLines), 'As linhas de Camiões não abriram');
  const truckText = norm(await truckLines.innerText());
  assert(/Transportes/.test(truckText) && /Adjudicado/.test(truckText), `Linha do camião: ${truckText}`);
  assert(/sem fatura/.test(truckText), `Linha do camião sem "sem fatura": ${truckText}`);
  const sup = truckLines.locator(`[data-fin-supplier="${truck.supplierId}"]`);
  assert(norm(await sup.innerText()) === 'Transportes Ribeirão', 'Fornecedor da linha do camião');
  assert(await truckLines.locator(`[data-money-invoice-new="${truckCost.id}"]`).count(), 'Sem "+ Fatura"');
  assert(!(await visible(lines(page, 'Hotel'))), 'Hotel abriu sem clique');

  // (g) "Ver todas as linhas" não abre janela nenhuma; (c) abre todas, com "Outras despesas" a 120 €.
  await sec.locator('#fairFinanceDetail').click();
  assert((await page.locator('#modal').count()) === 0, '#fairFinanceDetail ainda abre uma janela');
  const all = sec.locator('[data-money-lines]');
  const n = await all.count();
  assert(n === 9, `Rubricas: ${n}`);
  for (let i = 0; i < n; i++) assert(await visible(all.nth(i)), `Rubrica ${i} fechada depois de "Ver todas"`);
  const other = sec.locator('[data-money-rubric="Outras despesas"]');
  assert(norm(await other.innerText()).includes(euro(120)), 'Outras despesas sem os 120 €');
  assert((await other.locator('input').count()) === 0, 'Outras despesas não pode ter campos');
  assert(norm(await lines(page, 'Outras despesas').innerText()).includes('Seguro'), 'Linha "Seguro"');
  // Segundo clique fecha todas.
  await sec.locator('#fairFinanceDetail').click();
  assert(!(await visible(lines(page, 'Camiões'))), '"Ver todas" não voltou a fechar');

  // (d) Editar o Orçamentado de Hotel com Hotel aberto: depois do redesenho continua aberto e com o valor novo.
  await sec.locator('[data-money-toggle="Hotel"]').click();
  await markSection(page);
  await sec.locator('[data-rubric-budget="Hotel"]').fill('3500');
  await sec.locator('[data-rubric-budget="Hotel"]').press('Tab');
  await waitRedraw(page);
  assert(await visible(lines(page, 'Hotel')), 'Hotel fechou depois de gravar');
  assert(!(await visible(lines(page, 'Camiões'))), 'Camiões abriu depois de gravar');
  const hv = await page.locator('[data-rubric-budget="Hotel"]').inputValue();
  assert(Number(hv) === 3500, `Orçamentado de Hotel: ${hv}`);
  const budgets = (await api.call(`/records/budget?fairId=${fairId}`)).items.filter((b) => !b.archived);
  const hotel = budgets.filter((b) => b.category === 'Hotel').reduce((s, b) => s + Number(b.amount), 0);
  assert(hotel === 3500, `Orçamento de Hotel gravado: ${hotel}`);

  // (e) Adjudicado/Gasto de Camiões abaixo das linhas ligadas → aviso e linha direta a 0.
  await markSection(page);
  await page.locator('[data-rubric-cost="Camiões"]').fill('100');
  await page.locator('[data-rubric-cost="Camiões"]').press('Tab');
  const msg = `As linhas ligadas já somam ${euro(2650)}; a linha direta fica a 0 €.`;
  await page.waitForFunction(
    (m) =>
      document
        .getElementById('toast')
        ?.textContent.replace(/[\s  ]+/g, ' ')
        .trim() === m,
    msg,
  );
  await waitRedraw(page);
  const cv = await page.locator('[data-rubric-cost="Camiões"]').inputValue();
  assert(Number(cv) === 2650, `Adjudicado/Gasto de Camiões depois do aviso: ${cv}`);

  // O fornecedor de uma linha abre o perfil do fornecedor.
  await page.locator('[data-money-toggle="Camiões"]').click();
  await lines(page, 'Camiões').locator('[data-fin-supplier]').first().click();
  await page.locator('#modal h3', { hasText: 'Transportes Ribeirão' }).waitFor();
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Apuramento de Custos de uma feira vazia', async ({ api, open }) => {
  // (f) Sem orçamento nem custos: 8 rubricas a "—", sem "Outras despesas", sem erros.
  const fair = await createFair(api);
  const { page, consoleErrors } = await open();
  await openFair(page, fair.id);
  const rows = page.locator('#fairSecFinance [data-money-rubric]');
  assert((await rows.count()) === 8, `Rubricas: ${await rows.count()}`);
  assert((await page.locator('[data-money-rubric="Outras despesas"]').count()) === 0, 'Outras despesas');
  // textContent: a secção pode estar fora do ecrã (content-visibility) e aí o innerText vem vazio.
  const saldos = await page.locator('#fairSecFinance [data-money-saldo]').allTextContents();
  assert(saldos.length === 8 && saldos.every((s) => s.trim() === '—'), `Saldos: ${saldos.join(' | ')}`);
  await page.locator('#fairFinanceDetail').click();
  const empty = norm(await page.locator('[data-money-lines="Hotel"]').textContent());
  assert(/Sem custos/.test(empty), `Rubrica vazia aberta: ${empty}`);
  assert((await page.locator('#modal').count()) === 0, '#fairFinanceDetail abriu uma janela');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
