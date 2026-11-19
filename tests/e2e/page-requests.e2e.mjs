// Pedidos que cada página faz ao servidor (antes verificados por texto nos antigos runtime-batch-v03929,
// runtime-workspaces-v03930, request-consolidation-v03928, ui-domain-lazy-v03924, ui-search-v03920,
// ui-memory-payload-v03931 e ui-final-performance-v03934): um espaço de trabalho por página, Hoje sem os
// pedidos antigos e com a atividade só ao abrir, pesquisa no servidor, criação rápida à vez, gravações em
// massa só com o campo alterado, apagar projetos pelo pedido seguro, e navegação rápida sem página antiga.
import { e2e, goPage, assert } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';

// Regista os pedidos à API (caminho + query, sem /api) feitos durante `fn`, e espera até a rede ficar parada
// 500 ms (waitForLoadState('networkidle') não volta a esperar depois de a página ter carregado).
async function requests(page, fn) {
  const seen = [];
  let inflight = 0;
  let last = Date.now();
  const on = (r) => {
    inflight++;
    last = Date.now();
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/'))
      seen.push({ method: r.method(), path: u.pathname.slice(4) + u.search, req: r });
  };
  const done = () => {
    inflight = Math.max(0, inflight - 1);
    last = Date.now();
  };
  page.on('request', on);
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  try {
    await fn();
    while (inflight > 0 || Date.now() - last < 500) await page.waitForTimeout(100);
  } finally {
    page.off('request', on);
    page.off('requestfinished', done);
    page.off('requestfailed', done);
  }
  return seen;
}
const paths = (list) => list.map((x) => x.path);
// Páginas fora do menu: o mesmo go() do menu, com um botão temporário em #nav (delegação de cliques).
async function goAny(page, name) {
  if (await page.locator(`#nav [data-page="${name}"]`).count()) return goPage(page, name);
  await page.evaluate((n) => {
    const b = document.createElement('button');
    b.dataset.page = n;
    document.getElementById('nav').append(b);
    b.click();
    b.remove();
  }, name);
  await page.waitForLoadState('networkidle');
  await page.locator(`body[data-page="${name}"]`).waitFor({ state: 'attached' });
}

await e2e('Pedidos de cada página', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const post = (type, json) => api.call(`/records/${type}`, { method: 'POST', json });
  await post('project', { fairId, projectName: 'Projeto Livre' });
  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.accept());

  // Hoje: um só espaço de trabalho, sem os pedidos antigos nem /audit.
  // (Sem configuração inicial concluída a app abre em Configuração; esta é a primeira visita a Hoje.)
  const today = paths(await requests(page, () => goPage(page, 'today')));
  assert(today.includes('/operations/today?limit=50&days=7'), `Hoje sem /operations/today: ${today}`);
  for (const old of ['/operations/snapshot', '/automations/events', '/operations/command-center'])
    assert(!today.some((p) => p.startsWith(old)), `Hoje ainda pede ${old}`);
  // /automations/status é o contador do cabeçalho (app.js, com cache), não da página Hoje: no máximo uma vez.
  assert(
    today.filter((p) => p.startsWith('/automations/status')).length <= 1,
    `Hoje repete /automations/status`,
  );
  assert(!today.some((p) => p.startsWith('/audit')), 'Hoje pede /audit');
  // (O bloco ".today-secondary-shell" que pedia /audit ao abrir já não é desenhado: Hoje não pede /audit.)

  // Um espaço de trabalho por página.
  const WORKSPACES = {
    workers: '/ui/workspace/workers',
    suppliers: '/ui/workspace/suppliers',
    capacity: '/ui/workspace/capacity',
    travel: '/ui/workspace/travel',
    documents: '/ui/workspace/documents',
    templates: '/ui/workspace/templates',
    communications: '/ui/workspace/communications',
    setup: '/ui/workspace/setup',
    settings: '/ui/workspace/settings',
  };
  for (const [name, endpoint] of Object.entries(WORKSPACES)) {
    const got = paths(await requests(page, () => goAny(page, name)));
    assert(
      got.includes(endpoint),
      `${name}: sem ${endpoint} (${got}) página=${await page.locator('body').getAttribute('data-page')}`,
    );
    assert(!got.some((p) => p.startsWith('/records/')), `${name}: carrega coleções inteiras (${got})`);
  }
  const settings = paths(await requests(page, () => goAny(page, 'settings')));
  assert(!settings.includes('/network'), 'Definições ainda pede /network à parte');
  await goPage(page, 'money');
  const money = paths(await requests(page, () => page.locator('[data-money-tab="rfq"]').click()));
  assert(
    money.includes('/procurement/workspace'),
    `Pedidos do Dinheiro sem /procurement/workspace: ${money}`,
  );
  const data = paths(await requests(page, () => goPage(page, 'data')));
  assert(data.filter((p) => p === '/data/inbox').length === 1, `Dados: /data/inbox uma vez (${data})`);

  // Fichas de trabalhador e fornecedor: um pedido cada.
  await goAny(page, 'workers');
  const workerId = await page
    .locator('#view [data-worker-profile]')
    .first()
    .getAttribute('data-worker-profile');
  const wp = paths(
    await requests(page, () => page.locator(`#view [data-worker-profile="${workerId}"]`).first().click()),
  );
  assert(wp.includes(`/ui/workspace/workers/${encodeURIComponent(workerId)}`), `Ficha do trabalhador: ${wp}`);
  await page.keyboard.press('Escape');
  await goPage(page, 'suppliers');
  const supId = await page.locator('#view [data-sup-profile]').first().getAttribute('data-sup-profile');
  const sp = paths(
    await requests(page, () => page.locator(`#view [data-sup-profile="${supId}"]`).first().click()),
  );
  assert(sp.includes(`/ui/workspace/suppliers/${encodeURIComponent(supId)}`), `Ficha do fornecedor: ${sp}`);
  await page.keyboard.press('Escape');

  // Ficha da Feira: o espaço de trabalho da feira.
  await goPage(page, 'fairs');
  const fair = paths(
    await requests(page, async () => {
      await page.locator(`#view [data-open-fair="${fairId}"]`).click();
      await page.locator('.fair-page .fair-tabs').waitFor();
    }),
  );
  assert(
    fair.some((p) => p.startsWith(`/fairs/${fairId}/workspace`)),
    `Ficha da Feira: ${fair}`,
  );

  // Pesquisa global no servidor; criação rápida sem carregar dados antes da escolha.
  const search = paths(
    await requests(page, async () => {
      await page.keyboard.press('Control+k');
      await Promise.all([
        page.waitForRequest((r) => r.url().includes('/api/search?q=')),
        page.locator('#modal input').first().fill('Demonstração'),
      ]);
    }),
  );
  assert(
    search.some((p) => p.startsWith('/search?q=')),
    `Pesquisa sem /search: ${search}`,
  );
  assert(!search.some((p) => p.startsWith('/records/')), `Pesquisa carregou coleções: ${search}`);
  await page.keyboard.press('Escape');
  const quick = paths(
    await requests(page, async () => {
      await page.locator('#quickCreate').click();
      await page.locator('#modal').waitFor();
    }),
  );
  assert(
    (await page.locator('#modal').innerText()).includes(
      'Os dados necessários só são carregados depois da escolha.',
    ),
    'Criação rápida sem o aviso',
  );
  assert(
    !quick.some((p) => p.startsWith('/records/')),
    `Criação rápida carregou dados antes da escolha: ${quick}`,
  );
  await page.keyboard.press('Escape');

  // Arquivar em massa grava só o campo alterado (ui-memory-payload-v03931).
  await goAny(page, 'workers');
  await page.locator('#workerBulkHost ~ * [data-bulk-select]:not([data-bulk-select-all])').first().check();
  const bulk = await requests(page, () =>
    page.locator('#workerBulkHost [data-bulk-action="archive"]').click(),
  );
  const patch = bulk.find((x) => x.method === 'PATCH' && x.path.startsWith('/records/worker/'));
  assert(patch, `Arquivar em massa sem PATCH: ${paths(bulk)}`);
  assert(
    JSON.stringify(Object.keys(patch.req.postDataJSON())) === JSON.stringify(['archived']),
    `Arquivar em massa enviou o registo inteiro: ${patch.req.postData()}`,
  );

  // Fornecedores, Viagens e Custos: a ação em massa envia só os campos que muda (não o registo inteiro).
  const compact = async (host, action, type, open) => {
    await open();
    await page.locator(`#${host} ~ * [data-bulk-select]:not([data-bulk-select-all])`).first().check();
    const got = await requests(page, () => page.locator(`#${host} [data-bulk-action="${action}"]`).click());
    const req = got.find((x) => x.method === 'PATCH' && x.path.startsWith(`/records/${type}/`));
    assert(req, `${host}: sem PATCH (${paths(got)})`);
    const body = req.req.postDataJSON();
    assert(
      !('id' in body) && Object.keys(body).length <= 3,
      `${host}: enviou o registo inteiro: ${req.req.postData()}`,
    );
    return body;
  };
  await compact('supplierBulkHost', 'preferred', 'supplier', () => goPage(page, 'suppliers'));
  const issued = await compact('travelBulkHost', 'issued', 'travel', () => goPage(page, 'travel'));
  // "Emitida" em massa passa os passageiros "Por tratar" a "Emitida" (feedback-round4-v051).
  const statuses = Object.values(issued.passengerStatus || {});
  assert(
    statuses.length && statuses.every((x) => x === 'Emitida'),
    `Emitida em massa: ${JSON.stringify(issued)}`,
  );
  await compact('costBulkHost', 'spent', 'cost', async () => {
    await goPage(page, 'money');
    await page.locator('[data-money-tab="cost"]').click();
    await page.locator('#costBulkHost').waitFor({ state: 'attached' });
  });

  // Apagar projetos em massa usa o pedido seguro (runtime-batch-v03929).
  await goPage(page, 'projects');
  await page.locator('#projectBulkHost ~ * [data-bulk-select]:not([data-bulk-select-all])').first().check();
  const del = paths(
    await requests(page, () => page.locator('#projectBulkHost [data-bulk-action="delete"]').click()),
  );
  assert(del.includes('/projects/bulk-delete-safe'), `Apagar projetos sem o pedido seguro: ${del}`);

  // Navegação rápida com resposta atrasada: a resposta de Fornecedores chega depois de já estarmos em Viagens e
  // não pode desenhar a página antiga (ui-lifecycle-lazy-v03925, runtime-workspaces-v03930: guarda de render).
  const held = [];
  const heldWaiters = [];
  await page.route('**/api/ui/workspace/suppliers', (route) => {
    held.push(route);
    heldWaiters.shift()?.();
  });
  const nextHeld = () => new Promise((resolve) => heldWaiters.push(resolve));
  const firstRequest = page.waitForRequest('**/api/ui/workspace/suppliers');
  const firstHeld = nextHeld();
  await page.locator('#nav [data-page="suppliers"]').click();
  const firstReq = await firstRequest;
  await firstHeld;
  assert(held.length === 1, 'Fornecedores não pediu o espaço de trabalho');
  const firstDone = Promise.race([
    page.waitForEvent('requestfinished', (r) => r === firstReq),
    page.waitForEvent('requestfailed', (r) => r === firstReq),
  ]);
  await page.locator('#nav [data-page="travel"]').click();
  await page.locator('#travelTable').waitFor({ state: 'attached' });
  await held[0].continue().catch(() => {}); // o pedido pode já ter sido abortado
  await firstDone;
  // Assenta: a página continua em Viagens depois de a resposta atrasada ter chegado.
  await page.waitForFunction(
    () => document.body.dataset.page === 'travel' && !!document.querySelector('#travelTable'),
  );
  assert(
    (await page.locator('body').getAttribute('data-page')) === 'travel',
    'Navegação rápida: página errada',
  );
  assert(
    (await page.locator('#pageTitle').innerText()).includes('Viagens'),
    'Navegação rápida: título errado',
  );
  assert((await page.locator('#travelTable').count()) === 1, 'Navegação rápida: vista de Viagens em falta');
  assert(
    (await page.locator('#supplierTableTools').count()) === 0,
    'Resposta atrasada desenhou Fornecedores',
  );
  // Voltar a Fornecedores faz um pedido novo (GET com sinal de aborto não reutiliza o pedido partilhado
  // abortado — antigo ui-lifecycle-lazy-v03925: "abortable GETs bypass shared inflight pool").
  const secondRequest = page.waitForRequest('**/api/ui/workspace/suppliers');
  const secondHeld = nextHeld();
  await page.locator('#nav [data-page="suppliers"]').click();
  await secondRequest;
  await secondHeld;
  assert(held.length === 2, `Voltar a Fornecedores não fez um pedido novo (${held.length})`);
  await page.unroute('**/api/ui/workspace/suppliers');
  await held[1].continue().catch(() => {}); // o unroute pode já o ter deixado seguir
  await page.locator('#supplierTableTools').waitFor({ state: 'attached' });
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
