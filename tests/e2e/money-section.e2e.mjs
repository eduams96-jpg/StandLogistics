// v0.56 (Dinheiro): a secção "Apuramento de Custos" da ficha lê o modelo fairMoney, mostra as linhas
// de cada rubrica no próprio sítio (abrir/fechar) e lembra as rubricas abertas depois de gravar.
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';
import { createFair, isoInDays } from './helpers/fixtures.mjs';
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
  // v0.56.1: rubrica com valores e sem faturas mostra Faturado 0,00 € (o "—" fica para rubricas vazias).
  const fat = norm(await sec.locator('[data-money-rubric="Camiões"] [data-money-faturado]').innerText());
  assert(fat === euro(0), `Faturado de Camiões sem faturas: "${fat}"`);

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

// Fatura gravada no formulário aberto (da ficha ou de Compras & Faturas).
async function fillInvoice(page, { number, status, due, amount } = {}) {
  const form = page.locator('#invoiceForm');
  await form.waitFor();
  if (number !== undefined) await form.locator('#iNumber').fill(number);
  if (amount !== undefined) await form.locator('#iAmount').fill(String(amount));
  if (due !== undefined) await form.locator('#iDue').fill(due);
  if (status !== undefined) await form.locator('#iStatus').selectOption(status);
  await form.locator('button.primary').click();
  await form.waitFor({ state: 'detached' });
}
const rubricFaturado = (page, rubric) =>
  page.locator(`[data-money-rubric="${rubric}"] > .money-grid > span:nth-child(4)`).textContent();
const allLinesOpen = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#fairSecFinance [data-money-lines]')].every((b) => !b.hidden),
  );

await e2e('Faturas a partir da ficha', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const [truck] = (await api.call(`/records/truck?fairId=${fairId}`)).items;
  const truckCost = (await api.call(`/records/cost?fairId=${fairId}`)).items.find(
    (c) => c.category === 'Camiões',
  );
  await api.call(`/records/cost/${encodeURIComponent(truckCost.id)}`, {
    method: 'PATCH',
    json: { ...truckCost, linkedEntityType: 'truck', linkedEntityId: truck.id, supplierId: truck.supplierId },
  });
  const post = (type, json) => api.call(`/records/${type}`, { method: 'POST', json: { fairId, ...json } });
  const lift = (await post('cost', { category: 'Empilhador', costStage: 'Adjudicado', amount: 2650 })).item;
  // Já paga, para "Por pagar" só depender da fatura do camião.
  await post('invoice', { costId: lift.id, number: 'FT 7/2026', amount: 1000, status: 'Paga' });
  const yesterday = isoInDays(-1);

  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.dismiss());
  // A cache "ops" quente: a ficha abre pelo caminho rápido de fairData.
  let opsHits = 0;
  page.on('request', (r) => r.url().includes('/workspace?base=ops') && opsHits++);
  await goPage(page, 'planning');
  await openFair(page, fairId);
  assert(opsHits > 0, 'A ficha não abriu pelo caminho "ops"');
  const sec = page.locator('#fairSecFinance');

  // (h) "+ Fatura" na linha do camião: custo e valor já preenchidos; gravar redesenha a ficha.
  await sec.locator('[data-money-toggle="Camiões"]').click();
  await sec.locator(`[data-money-invoice-new="${truckCost.id}"]`).click();
  await page.locator('#invoiceForm').waitFor();
  assert((await page.locator('#iCost').inputValue()) === String(truckCost.id), 'Custo não selecionado');
  assert(Number(await page.locator('#iAmount').inputValue()) === 2650, 'Valor não preenchido');
  await markSection(page);
  await fillInvoice(page, { number: 'FT 1/2026', status: 'Recebida', due: yesterday });
  await waitRedraw(page);
  const truckText = norm(await lines(page, 'Camiões').innerText());
  assert(truckText.includes('FT 1/2026'), `Linha do camião sem a fatura: ${truckText}`);
  assert(norm(await rubricFaturado(page, 'Camiões')) === euro(2650), 'Faturado de Camiões');
  const panel = () => page.locator('#fairStatusPanel').textContent();
  assert(norm(await panel()).includes('1 fatura vencida por pagar'), 'Pendência de fatura vencida em falta');
  const inv = (await api.call(`/records/invoice?fairId=${fairId}`)).items.find(
    (x) => x.number === 'FT 1/2026',
  );
  assert(
    inv && String(inv.costId) === String(truckCost.id) && inv.amount === 2650,
    'Fatura gravada sem ligação',
  );

  // O "→" da pendência abre todas as linhas, e um segundo "→" não as fecha.
  for (let i = 0; i < 2; i++) {
    const row = page.locator('#fairStatusPanel .fs-item', { hasText: 'fatura vencida' });
    await row.locator('[data-status-go]').first().click();
    assert(await allLinesOpen(page), `"→" (${i + 1}.º) não deixou as linhas abertas`);
  }
  // O atalho "Faturas e custos" da barra de fases também só abre.
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => document.querySelector('[data-phase-click="fairFinanceDetail"]').click());
    assert(await allLinesOpen(page), `Atalho (${i + 1}.º) não deixou as linhas abertas`);
  }
  // O clique do utilizador no botão continua a alternar.
  await sec.locator('#fairFinanceDetail').click();
  assert(!(await visible(lines(page, 'Camiões'))), '"Ver todas as linhas" deixou de fechar');
  await sec.locator('[data-money-toggle="Camiões"]').click();

  // (i) Editar a fatura para "Paga": Por pagar volta a 0 e o custo passa a Gasto 2650 (caminho ops incluído).
  await sec.locator(`[data-money-invoice="${inv.id}"]`).click();
  assert((await page.locator('#iNumber').inputValue()) === 'FT 1/2026', 'Abriu outra fatura');
  await markSection(page);
  await fillInvoice(page, { status: 'Paga' });
  await waitRedraw(page);
  assert(
    norm(await page.locator('[data-money-total="porPagar"]').textContent()) === euro(0),
    'Por pagar ≠ 0',
  );
  const line = page.locator(`[data-money-line="${truckCost.id}"]`);
  assert(norm(await line.locator('.tag').textContent()) === 'Gasto', 'O custo não passou a Gasto');
  assert(norm(await line.locator('.money-line-val').textContent()) === euro(2650), 'Valor do custo');
  assert(!norm(await panel()).includes('fatura vencida'), 'Pendência de fatura vencida continua');

  // (j) Segunda fatura de 1000 num custo de 2650 que já tem uma de 1000 → "faturado parcialmente".
  await sec.locator('[data-money-toggle="Empilhador"]').click();
  await sec.locator(`[data-money-invoice-new="${lift.id}"]`).click();
  await markSection(page);
  await fillInvoice(page, { number: 'FT 8/2026', amount: 1000 });
  await waitRedraw(page);
  const liftText = norm(await lines(page, 'Empilhador').innerText());
  assert(/faturado parcialmente/.test(liftText) && liftText.includes('FT 8/2026'), `Empilhador: ${liftText}`);
  assert(norm(await rubricFaturado(page, 'Empilhador')) === euro(2000), 'Faturado de Empilhador ≠ 2000');

  // (k) Dinheiro > Faturas: "+ Fatura" continua a abrir #invoiceForm e grava.
  await goPage(page, 'money');
  await page.locator('[data-money-tab="inv"]').click();
  await page.locator('#newInvoice').click();
  await fillInvoice(page, { number: 'FT 9/2026', amount: 50 });
  const all = (await api.call('/records/invoice')).items;
  assert(
    all.some((x) => x.number === 'FT 9/2026' && x.amount === 50),
    'Compras & Faturas não gravou a fatura',
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Sinal e restante no mesmo custo', async ({ api, open }) => {
  // Custo de 2650 adjudicado: sinal de 1000 pago e restante de 1650, ambos pelo formulário da ficha.
  const fair = await createFair(api);
  const post = (type, json) =>
    api.call(`/records/${type}`, { method: 'POST', json: { fairId: fair.id, ...json } });
  await post('budget', { category: 'Armazenamento', amount: 4000, description: 'Armazém' });
  const cost = (await post('cost', { category: 'Armazenamento', costStage: 'Adjudicado', amount: 2650 }))
    .item;
  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.dismiss());
  await openFair(page, fair.id);
  const sec = page.locator('#fairSecFinance');
  await sec.locator('[data-money-toggle="Armazenamento"]').click();
  const line = () => page.locator(`[data-money-line="${cost.id}"]`);
  const save = async (open, fields) => {
    await markSection(page);
    await open();
    await fillInvoice(page, fields);
    await waitRedraw(page);
  };
  const newInv = () => sec.locator(`[data-money-invoice-new="${cost.id}"]`).click();
  await save(newInv, { number: 'FT S/1', amount: 1000, status: 'Paga' });
  await save(newInv, { number: 'FT S/2', amount: 1650, status: 'Aguardando' });
  const check = async (estado, parcial, step) => {
    const stored = (await api.call(`/records/cost/${encodeURIComponent(cost.id)}`)).item;
    assert(
      stored.costStage === estado && stored.amount === 2650,
      `${step}: custo ${stored.costStage} ${stored.amount}`,
    );
    assert(norm(await line().locator('.tag').textContent()) === estado, `${step}: estado da linha`);
    assert(
      norm(await line().locator('.money-line-val').textContent()) === euro(2650),
      `${step}: valor da linha`,
    );
    const text = norm(await line().textContent());
    assert(/faturado parcialmente/.test(text) === parcial, `${step}: "faturado parcialmente" em ${text}`);
    const saldo = page.locator('[data-money-rubric="Armazenamento"] [data-money-saldo]');
    assert(norm(await saldo.textContent()) === euro(4000 - 2650), `${step}: Saldo da rubrica`);
  };
  await check('Adjudicado', false, 'sinal pago + restante por pagar');
  const balance = (await api.call(`/records/invoice?fairId=${fair.id}`)).items.find(
    (x) => x.number === 'FT S/2',
  );
  const edit = () => sec.locator(`[data-money-invoice="${balance.id}"]`).click();
  await save(edit, { amount: 1000 });
  await check('Adjudicado', true, 'restante abaixo do custo');
  await save(edit, { amount: 1650, status: 'Paga' });
  await check('Gasto', false, 'as duas pagas');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

const toastIs = (page, text) =>
  page.waitForFunction(
    (m) =>
      document
        .getElementById('toast')
        ?.textContent.replace(/[\s  ]+/g, ' ')
        .trim() === m,
    text,
  );

await e2e('Faturas sem custo e erros ao gravar', async ({ api, open }) => {
  const fair = await createFair(api);
  const other = await createFair(api, { name: 'Outra feira' });
  const post = (type, json) =>
    api.call(`/records/${type}`, { method: 'POST', json: { fairId: fair.id, ...json } });
  const loose = (
    await post('invoice', { number: 'FT L/1', amount: 300, status: 'Recebida', dueDate: isoInDays(-1) })
  ).item;
  const otherCost = (
    await post('cost', { fairId: other.id, category: 'Hotel', costStage: 'Adjudicado', amount: 800 })
  ).item;
  const cross = (
    await post('invoice', { number: 'FT L/2', amount: 80, status: 'Paga', costId: otherCost.id })
  ).item;
  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.dismiss());
  await openFair(page, fair.id);
  const sec = page.locator('#fairSecFinance');

  // O "→" da pendência leva à secção e a fatura sem custo está à vista, no bloco "Faturas sem custo".
  const row = page.locator('#fairStatusPanel .fs-item', { hasText: 'fatura vencida' });
  await row.locator('[data-status-go]').first().click();
  const chip = sec.locator(`[data-money-loose] [data-money-invoice="${loose.id}"]`);
  assert(await chip.isVisible(), 'Fatura sem custo invisível na ficha');

  // Erro ao abrir: aviso e nenhuma janela.
  const one = `**/api/records/invoice/${encodeURIComponent(loose.id)}`;
  const fail = (method) => (route) =>
    route.request().method() === method
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"falha de teste"}' })
      : route.continue();
  await page.route(one, fail('GET'));
  await chip.click();
  await toastIs(page, 'Não foi possível abrir a fatura.');
  assert((await page.locator('#invoiceForm').count()) === 0, 'Abriu o formulário apesar do erro');
  await page.unroute(one);

  // Erro ao gravar: aviso com a mensagem, botão de novo ativo; à segunda grava e o costId continua vazio.
  await chip.click();
  const form = page.locator('#invoiceForm');
  await form.waitFor();
  assert((await page.locator('#iCost').inputValue()) === '', 'Fatura sem custo abriu com custo');
  await page.route(one, fail('PATCH'));
  await form.locator('#iStatus').selectOption('Paga');
  await form.locator('button.primary').click();
  await toastIs(page, 'Não foi possível gravar a fatura: falha de teste');
  assert(await form.locator('button.primary').isEnabled(), 'Guardar ficou desativado depois do erro');
  await page.unroute(one);
  await markSection(page);
  await form.locator('button.primary').click();
  await form.waitFor({ state: 'detached' });
  await waitRedraw(page);
  const saved = (await api.call(`/records/invoice/${encodeURIComponent(loose.id)}`)).item;
  assert(
    saved.status === 'Paga' && !saved.costId,
    `Fatura sem custo gravada: ${saved.status} / ${saved.costId}`,
  );

  // Fatura desta feira ligada a um custo de outra feira: o custo continua escolhido e a feira não muda.
  await sec.locator(`[data-money-loose] [data-money-invoice="${cross.id}"]`).click();
  await form.waitFor();
  assert(
    (await page.locator('#iCost').inputValue()) === String(otherCost.id),
    'Perdeu o custo de outra feira',
  );
  await markSection(page);
  await fillInvoice(page, { number: 'FT L/2b' });
  await waitRedraw(page);
  const kept = (await api.call(`/records/invoice/${encodeURIComponent(cross.id)}`)).item;
  assert(
    kept.costId === otherCost.id && kept.fairId === fair.id,
    `Ligação perdida: ${kept.costId} / ${kept.fairId}`,
  );
  const errors = consoleErrors.filter((x) => !/status of 500/.test(x));
  assert(errors.length === 0, `Erros de consola: ${errors.join(' | ')}`);
});
