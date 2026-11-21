// v0.59 (Dinheiro): a página "money" junta o Financeiro e as Compras & Faturas. KPIs de /api/money/overview,
// 6 separadores com teclado (WAI-ARIA), "Por feira" igual à ficha, aliases finance/procurement e viewer.
import { e2e, assert, goPage } from './helpers/session.mjs';
import { createFair, isoInDays } from './helpers/fixtures.mjs';
import { fairMoney } from '../../public/modules/money/fair-money.js';
import { localDay } from '../../public/modules/fair-status/text.js';

const FMT = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const norm = (s) =>
  String(s ?? '')
    .replace(/[\s  ]+/g, ' ')
    .trim();
const euro = (n) => norm(FMT.format(n));
const today = localDay();
const TABS = ['fairs', 'budget', 'cost', 'rfq', 'inv', 'history'];

async function openMoney(page) {
  await page.locator('#nav [data-page="money"]').click();
  await page.locator('#moneyTabHost > *').first().waitFor();
  await page.waitForLoadState('networkidle');
}
const activeTab = (page) =>
  page.locator('[data-money-tab][aria-selected="true"]').getAttribute('data-money-tab');
async function waitTab(page, tab) {
  await page.locator(`[data-money-tab="${tab}"][aria-selected="true"]`).waitFor();
  await page.locator('#moneyTabHost[aria-busy="false"]').waitFor();
  await page.waitForLoadState('networkidle');
}

async function seed(api) {
  const a = await createFair(api, {
    name: 'Feira Dinheiro Alfa',
    eventStart: isoInDays(20),
    eventEnd: isoInDays(23),
  });
  const b = await createFair(api, {
    name: 'Feira Dinheiro Beta',
    eventStart: isoInDays(40),
    eventEnd: isoInDays(43),
  });
  const post = async (type, json) => (await api.call(`/records/${type}`, { method: 'POST', json })).item;
  for (const [f, k] of [
    [a, 1],
    [b, 2],
  ]) {
    await post('budget', { fairId: f.id, category: 'Hotel', amount: 3000 * k });
    await post('budget', { fairId: f.id, category: 'Camiões', amount: 2000 * k });
    const c1 = await post('cost', { fairId: f.id, category: 'Hotel', costStage: 'Gasto', amount: 1200 * k });
    const c2 = await post('cost', {
      fairId: f.id,
      category: 'Camiões',
      costStage: 'Adjudicado',
      amount: 900 * k,
    });
    await post('invoice', {
      fairId: f.id,
      costId: c1.id,
      number: `FT ${k}/1`,
      amount: 1200 * k,
      status: 'Paga',
    });
    await post('invoice', {
      fairId: f.id,
      costId: c2.id,
      number: `FT ${k}/2`,
      amount: 400 * k,
      status: 'Recebida',
    });
  }
  return { a, b };
}

await e2e('Página Dinheiro', async ({ api, open }) => {
  const { a, b } = await seed(api);
  const fm = {};
  for (const f of [a, b]) fm[f.id] = fairMoney(await api.call(`/fairs/${f.id}/workspace`), { today }).totais;
  const ov = await api.call('/money/overview');
  const committed = fm[a.id].comprometido + fm[b.id].comprometido;
  assert(
    ov.totals.comprometido === committed,
    `Overview comprometido ${ov.totals.comprometido} ≠ ${committed}`,
  );

  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.dismiss());
  await openMoney(page);

  // (a) 6 separadores, "Por feira" ativo, KPIs do overview e linha de cada feira = fairMoney da ficha.
  const tabs = await page
    .locator('[role=tablist] [data-money-tab]')
    .evaluateAll((xs) => xs.map((x) => x.dataset.moneyTab));
  assert(JSON.stringify(tabs) === JSON.stringify(TABS), `Separadores: ${tabs}`);
  assert((await activeTab(page)) === 'fairs', `Separador inicial: ${await activeTab(page)}`);
  const kpi = async (id) => norm(await page.locator(`#${id}`).innerText());
  assert(
    (await kpi('moneyKpiCommitted')) === euro(committed),
    `KPI Comprometido: ${await kpi('moneyKpiCommitted')}`,
  );
  const T = ov.totals;
  for (const [id, v] of [
    ['moneyKpiBudget', T.orcamentado],
    ['moneyKpiInvoiced', T.faturado],
    ['moneyKpiPaid', T.pago],
    ['moneyKpiDue', T.porPagar],
    ['moneyKpiBalance', T.saldo],
  ])
    assert((await kpi(id)) === euro(v), `KPI ${id}: ${await kpi(id)} ≠ ${euro(v)}`);
  assert(await page.locator('#moneyKpiBalance.good').count(), 'Saldo positivo sem a classe good');
  for (const f of [a, b]) {
    const tr = page.locator(`#finFairsOverview [data-fin-fair-row="${f.id}"]`);
    await tr.waitFor();
    assert(
      Number(await tr.getAttribute('data-fin-committed')) === fm[f.id].comprometido,
      `${f.name}: comprometido`,
    );
    assert(
      norm(await tr.locator('[data-fin-invoiced]').innerText()) === euro(fm[f.id].faturado),
      `${f.name}: faturado`,
    );
    assert(norm(await tr.locator('[data-fin-paid]').innerText()) === euro(fm[f.id].pago), `${f.name}: pago`);
  }
  await page.locator('#moneyExtras .supplier-lifecycle-grid').waitFor();
  const extras = norm(await page.locator('#moneyExtras').innerText());
  assert(
    /Por categoria/.test(extras) && /Fornecedores/.test(extras),
    `Extras das Compras: ${extras.slice(0, 200)}`,
  );

  // (b) Teclado: setas, Home e End mudam de separador e o foco acompanha; tabindex 0 só no ativo.
  await page.locator('[data-money-tab="fairs"]').focus();
  for (const [key, tab] of [
    ['ArrowRight', 'budget'],
    ['ArrowRight', 'cost'],
    ['End', 'history'],
    ['ArrowRight', 'fairs'],
    ['ArrowLeft', 'history'],
    ['Home', 'fairs'],
  ]) {
    await page.keyboard.press(key);
    await waitTab(page, tab);
    const focused = await page.evaluate(() => document.activeElement?.dataset?.moneyTab);
    assert(focused === tab, `${key}: foco em ${focused}, esperado ${tab}`);
    const tabbable = await page
      .locator('[data-money-tab][tabindex="0"]')
      .evaluateAll((xs) => xs.map((x) => x.dataset.moneyTab));
    assert(JSON.stringify(tabbable) === JSON.stringify([tab]), `${key}: tabindex 0 em ${tabbable}`);
  }

  // (c) Clicar numa feira do "Por feira" abre Custos filtrados por essa feira.
  await page.locator(`#finFairsOverview [data-fin-fair-row="${b.id}"]`).click();
  await waitTab(page, 'cost');
  await page.locator('#costTable').waitFor();
  assert((await page.locator('#finFair').inputValue()) === String(b.id), 'Custos sem #finFair da feira');
  assert(
    await page.locator('[data-fin-stage-filter="Adjudicado"]').isVisible(),
    'Botão de estado Adjudicado em falta',
  );

  // (d) Com Faturas guardado (procTab/moneyTab), o botão Dinheiro abre em Faturas. O alias procurement é coberto em (f).
  await page.evaluate(() => {
    const f = JSON.parse(localStorage.getItem('slLiteFilters') || '{}');
    localStorage.setItem('slLiteFilters', JSON.stringify({ ...f, procTab: 'inv', moneyTab: 'inv' }));
  });
  await page.reload();
  await page.locator('#nav').waitFor({ state: 'visible' });
  await goPage(page, 'money');
  await waitTab(page, 'inv');
  await page.locator('#invoiceTable').waitFor();

  // (e) "+ Custo": depois de gravar, o KPI Comprometido muda.
  await page.locator('#newCost').click();
  await page.locator('#costForm').waitFor();
  await page.locator('#cFair').selectOption(String(a.id));
  await page.locator('#cCat').selectOption('Hotel');
  await page.locator('#cAmount').fill('500');
  await page.locator('#costForm button.primary').click();
  const want = euro(committed + 500);
  await page.waitForFunction(
    (w) => (document.getElementById('moneyKpiCommitted')?.innerText || '').replace(/\s+/g, ' ').trim() === w,
    want.replace(/\s+/g, ' '),
  );
  assert((await activeTab(page)) === 'inv', 'Depois de gravar saiu do separador Faturas');

  // (f) goScoped('procurement', fid) pelo botão "Compras" da ficha: Pedidos com #rfqFair = fid.
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${a.id}"]`).click();
  await page.locator('#fairOpenProcurement').click();
  await waitTab(page, 'rfq');
  await page.locator('#rfqTable').waitFor();
  assert((await page.locator('#rfqFair').inputValue()) === String(a.id), 'Pedidos sem #rfqFair da feira');

  // (g) Saltos por tipo de registo (pesquisa global): uma fatura abre Faturas, mesmo com Pedidos guardado.
  await page.locator('#globalSearch').click();
  await page.locator('#globalQ').fill('FT 2/2');
  await page.locator('#globalResults .global-result', { hasText: 'FT 2/2' }).first().click();
  await waitTab(page, 'inv');
  await page.locator('#invoiceTable').waitFor();
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Página Dinheiro para viewer', async ({ server, api, open }) => {
  await seed(api);
  const login = { email: 'leitor.dinheiro@exemplo.pt', password: `Leitura-${Date.now()}` };
  await api.call('/users', {
    method: 'POST',
    json: { ...login, displayName: 'Leitor Dinheiro', role: 'viewer' },
  });
  const r = await fetch(server.apiUrl + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(login),
  });
  const { token } = await r.json();
  assert(token, 'Sem token do viewer');
  const { page, consoleErrors } = await open({ token });
  await openMoney(page);
  for (const id of ['newBudget', 'newCost', 'newRfq', 'newInvoice'])
    assert((await page.locator(`#${id}`).count()) === 0, `Viewer vê #${id}`);
  assert(await page.locator('#finCompareFairsBtn').isVisible(), 'Viewer sem Comparar Feiras');
  for (const tab of TABS) {
    await page.locator(`[data-money-tab="${tab}"]`).click();
    await waitTab(page, tab);
  }
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

// Os botões do cabeçalho mostram o erro em vez de falhar calados.
await e2e('Página Dinheiro: botão do cabeçalho com erro mostra aviso', async ({ api, open }) => {
  await seed(api);
  const { page } = await open();
  await openMoney(page);
  await page.route('**/api/procurement/workspace', (route) => route.abort());
  await page.locator('#newRfq').click();
  await page.locator('#toast.show', { hasText: 'Não foi possível abrir' }).waitFor({ timeout: 5000 });
});
