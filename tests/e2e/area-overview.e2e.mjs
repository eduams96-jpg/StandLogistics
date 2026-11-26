// v0.59: blocos "Por feira" nas Viagens e nos Transportes (GET /api/areas/overview) e saltos para a ficha.
import { e2e, assert, goPage } from './helpers/session.mjs';
import { createFair, createWorker, assignToFair, isoInDays } from './helpers/fixtures.mjs';
import { addDays, localDay } from '../../public/modules/fair-status/text.js';

const today = localDay();
const norm = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();

async function until(page, fn, tries = 60) {
  for (let i = 0; i < tries; i++) {
    if (await fn()) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

const inViewport = (page, sel) =>
  until(page, () =>
    page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el || !el.getClientRects().length) return false;
      const r = el.getBoundingClientRect();
      return r.top < innerHeight && r.bottom > 0;
    }, sel),
  );

async function openArea(page, name) {
  await goPage(page, name);
  // A tabela da página anterior pode ainda estar no ecrã: esperar pela página pedida.
  await until(page, () => page.evaluate((n) => document.body.dataset.page === n, name));
  await page
    .locator(`body[data-page="${name}"] #areaOverviewHost .area-overview`)
    .waitFor({ state: 'attached' });
}

const cell = (page, fairId, col) =>
  page.locator(`.area-overview [data-area-fair="${fairId}"] [data-col="${col}"]`);

async function seed(api) {
  const fairA = await createFair(api, {
    name: 'Feira Árvore',
    eventStart: isoInDays(30),
    eventEnd: isoInDays(33),
  });
  const w = await createWorker(api);
  const w2 = await createWorker(api);
  await assignToFair(api, fairA.id, w.id);
  await api.call('/records/project', {
    method: 'POST',
    json: { id: 'ao_proj', fairId: fairA.id, projectName: 'Stand Alfa' },
  });
  await api.call('/records/travel', {
    method: 'POST',
    json: {
      fairId: fairA.id,
      projectId: 'ao_proj',
      type: 'Voo Ida',
      date: isoInDays(29),
      workerIds: [w.id],
      passengerStatus: { [w.id]: 'Confirmada / Emitida' },
    },
  });
  const ex = {
    id: 'ao_ex',
    name: 'Exporiva',
    buildStart: addDays(today, 40),
    eventStart: addDays(today, 42),
    eventEnd: addDays(today, 45),
    dismantleEnd: addDays(today, 46),
  };
  for (const [type, json] of [
    ['fair', ex],
    [
      'fair_transport_doc',
      {
        id: 'ao_q1',
        fairId: 'ao_ex',
        docType: 'freight_quote',
        carrier: 'teste',
        status: 'Adjudicada',
        exportPrice: 1750,
        importPrice: 0,
        route: 'Riva (Exportação e Importação)',
      },
    ],
    ['truck', { id: 'ao_t', fairId: 'ao_ex', company: '', status: 'Em Cotação' }],
  ])
    await api.call(`/records/${type}`, { method: 'POST', json });
  // Feira só com avisos (equipa sem viagens): tem de aparecer como grupo vazio.
  await assignToFair(api, 'ao_ex', w2.id);
  return { fairA };
}

await e2e('Blocos Por feira nas Viagens e nos Transportes', async ({ server, api, open }) => {
  const { page, consoleErrors } = await open();

  // Base sem feiras ativas: o host dos Transportes fica vazio, sem erros (Viagens já não tem bloco «Por feira»).
  await goPage(page, 'fleet');
  await page.locator('#areaOverviewHost').waitFor({ state: 'attached' });
  await page.waitForTimeout(300);
  const emptyHtml = await page.locator('#areaOverviewHost').innerHTML();
  assert(emptyHtml === '', `fleet: host não está vazio: ${emptyHtml}`);
  assert(consoleErrors.length === 0, `Erros de consola (base vazia): ${consoleErrors.join(' | ')}`);

  const { fairA } = await seed(api);
  // Os dados entram pela API: recarregar para a cache de registos do browser os ver (seletor dos Transportes).
  await page.reload();
  await page.locator('#nav').waitFor({ state: 'visible' });

  // Viagens (v0.93): lista agrupada por feira; sem tabela «Por feira» nem cartões de números.
  await goPage(page, 'travel');
  await page.locator('body[data-page="travel"] [data-travel-group]').first().waitFor({ state: 'attached' });
  assert((await page.locator('#travelKpis').count()) === 0, 'Viagens: ainda há cartões #travelKpis');
  assert((await page.locator('.area-overview').count()) === 0, 'Viagens: ainda há a tabela «Por feira»');
  const summary = norm(await page.locator('#travelSummary').innerText());
  assert(summary === '1 viagem · 0 por tratar · 1 confirmada', `Viagens: resumo: ${summary}`);
  // Uma só barra com pesquisa, feira, estado e chips Todos/Ida/Volta/Carro.
  assert((await page.locator('.travel-toolbar').count()) === 1, 'Viagens: não há exatamente uma barra');
  for (const sel of ['#travelQ', '#travelFair', '#travelStatus', '[data-travel-type-chip]'])
    assert(await page.locator(`.travel-toolbar ${sel}`).count(), `Viagens: barra sem ${sel}`);
  const chips = (await page.locator('.travel-toolbar [data-travel-type-chip]').allInnerTexts()).map(norm);
  assert(
    ['Todos', 'Ida', 'Volta', 'Carro'].every((w, i) => chips[i]?.includes(w)),
    `Viagens: chips: ${chips.join('|')}`,
  );
  // Grupo da feira com nome e aviso; a feira sem viagens não aparece.
  const group = page.locator(`[data-travel-group="${fairA.id}"]`);
  assert((await page.locator('[data-travel-group]').count()) === 2, 'Viagens: devia haver 2 grupos');
  // Feira com avisos mas sem viagens: grupo só com cabeçalho, avisos e contagens.
  const empty = page.locator('[data-travel-group="ao_ex"]');
  const emptyHead = norm(await empty.locator('.fair-group-head').innerText());
  assert(emptyHead.includes('Exporiva') && emptyHead.includes('0 viagens'), `Grupo vazio: ${emptyHead}`);
  assert(emptyHead.includes('1 pessoa'), `Grupo vazio sem pessoas: ${emptyHead}`);
  assert(
    (await empty.locator('.fair-group-badge', { hasText: '1 sem ida' }).count()) === 1,
    'Grupo vazio sem «1 sem ida»',
  );
  assert((await empty.locator('.travel-row').count()) === 0, 'Grupo vazio com linhas');
  // Só há uma linha de cabeçalhos de colunas na lista.
  assert((await page.locator('.travel-row.head:visible').count()) === 1, 'Cabeçalhos de colunas repetidos');
  // O projeto da viagem continua à vista dentro do grupo.
  assert(norm(await group.innerText()).includes('Stand Alfa'), 'Projeto da viagem não aparece no grupo');
  assert(
    norm(await group.locator('.fair-group-head').innerText()).includes('Feira Árvore'),
    'Grupo sem nome',
  );
  assert(
    (await group.locator('.fair-group-badge', { hasText: '1 sem volta' }).count()) === 1,
    'Grupo sem «1 sem volta»',
  );
  assert(
    (await group.locator('.fair-group-badge', { hasText: 'sem ida' }).count()) === 0,
    'Aviso «sem ida» a mais',
  );
  // Dentro do grupo a coluna Feira não se repete.
  assert(
    (await group.locator('.travel-row:not(.head) [data-col="fair"]').count()) === 0,
    'Coluna Feira visível dentro do grupo',
  );

  // Menu «⋯»: Colunas, CSV, Excel, vistas; o CSV mantém a coluna da feira.
  await page.locator('#travelMore > summary').click();
  for (const t of ['Colunas', 'CSV', 'Excel', 'Vista'])
    assert(await page.locator('#travelMore', { hasText: t }).count(), `Menu «⋯» sem ${t}`);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#travelMore [data-table-export="csv"]').click(),
  ]);
  const csv = (await import('node:fs')).readFileSync(await download.path(), 'utf8');
  const csvHead = csv.replace(/^﻿/, '').split(/\r?\n/)[0].split(';');
  assert(csvHead.includes('Feira / Projeto'), `CSV sem coluna da feira: ${csvHead.join('|')}`);
  assert(csv.includes('Feira Árvore'), 'CSV sem o nome da feira');
  await page.locator('#travelMore > summary').click();

  // Filtros e chips não fazem pedidos novos de resumo.
  let overviewRequests = 0;
  page.on('request', (r) => r.url().includes('/api/areas/overview') && overviewRequests++);
  await page.locator('#travelFair').selectOption(fairA.id);
  assert(
    await until(page, async () => (await page.locator('[data-travel-group]').count()) === 1),
    'Filtro de feira devia deixar 1 grupo',
  );
  await page.locator('[data-travel-type-chip="volta"]').click();
  assert(
    await until(page, async () => (await page.locator('[data-travel-group]').count()) === 0),
    'Chip Volta devia esvaziar a lista',
  );
  await page.locator('[data-travel-type-chip=""]').click();
  await page.locator('#travelFair').selectOption('');
  assert(overviewRequests === 0, `Filtro fez ${overviewRequests} pedido(s) novo(s)`);

  // «Por pessoa» continua disponível.
  await page.locator('[data-travel-view="people"]').click();
  assert(
    await until(page, () => page.locator('#travelTable [data-pm-open-fair]').count()),
    'Vista Por pessoa não abriu',
  );
  await page.locator('[data-travel-view="list"]').click();
  await page.locator('[data-travel-group]').first().waitFor({ state: 'attached' });

  // Clicar no aviso → ficha da feira A no separador Preparar com o Quadro da equipa à vista.
  await page.locator(`[data-travel-group="${fairA.id}"] .fair-group-badge`).first().click();
  await page.locator('.fair-page[data-tab="preparar"]').waitFor({ state: 'attached' });
  assert(await inViewport(page, '#fairSecTeam'), '#fairSecTeam não está à vista');
  const panelText = norm(await page.locator('#fairStatusPanel').textContent());
  assert(
    panelText.includes('1 pessoa sem voo de volta'),
    `"O que falta" sem "1 pessoa sem voo de volta": ${panelText}`,
  );
  // O aviso do grupo vazio também abre a ficha dessa feira na equipa.
  await goPage(page, 'travel');
  await page.locator('[data-travel-group="ao_ex"] .fair-group-badge').first().click();
  await page.locator('.fair-page[data-tab="preparar"]').waitFor({ state: 'attached' });
  assert(await inViewport(page, '#fairSecTeam'), 'Grupo vazio: #fairSecTeam não está à vista');

  // Transportes: Exporiva com Ida "✓ teste" e Sem matrícula 1; a Volta abre o separador Preparar.
  await openArea(page, 'fleet');
  const ida = norm(await cell(page, 'ao_ex', 'ida').innerText());
  assert(ida.includes('✓ teste'), `Ida da Exporiva: ${ida}`);
  const exIda = (await api.call('/areas/overview')).fairs.find((f) => f.id === 'ao_ex').transport.ida;
  const carga = exIda.data ? ` · carga ${exIda.data.slice(8, 10)}/${exIda.data.slice(5, 7)}` : '';
  assert(ida === norm(exIda.texto + carga), `Ida: "${ida}" ≠ "${norm(exIda.texto + carga)}"`);
  assert(norm(await cell(page, 'ao_ex', 'semMatricula').innerText()) === '1', 'Exporiva: Sem matrícula ≠ 1');
  await page.locator('#transportFairSelect').selectOption('ao_ex');
  assert(
    await until(page, () => page.locator('.area-overview tr.is-selected[data-area-fair="ao_ex"]').count()),
    'Transportes: seletor não destaca a linha',
  );
  await cell(page, 'ao_ex', 'volta').locator('button').click();
  await page.locator('.fair-page[data-tab="preparar"]').waitFor({ state: 'attached' });
  assert(await inViewport(page, '#fairSecTransport'), '#fairSecTransport não está à vista');

  // Recolher, recarregar → continua recolhido.
  await openArea(page, 'fleet');
  const toggle = page.locator('#areaOverviewHost [data-area-toggle]');
  assert((await toggle.getAttribute('aria-expanded')) === 'true', 'Bloco devia começar aberto');
  await toggle.click();
  assert((await toggle.getAttribute('aria-expanded')) === 'false', 'Recolher não mudou aria-expanded');
  await page.reload();
  await page.locator('#nav').waitFor({ state: 'visible' });
  await openArea(page, 'fleet');
  assert(
    (await page.locator('#areaOverviewHost [data-area-toggle]').getAttribute('aria-expanded')) === 'false',
    'Depois de recarregar, o bloco não está recolhido',
  );
  assert(
    !(await page.locator('#areaOverviewHost table.area-overview').isVisible()),
    'Tabela visível com o bloco recolhido',
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);

  // Viewer: os blocos aparecem e não há erros.
  const login = { email: 'leitor.areas@exemplo.pt', password: `Leitura-${Date.now()}` };
  await api.call('/users', {
    method: 'POST',
    json: { ...login, displayName: 'Leitor Áreas', role: 'viewer' },
  });
  const r = await fetch(server.apiUrl + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(login),
  });
  const { token } = await r.json();
  assert(token, 'Sem token do viewer');
  const viewer = await open({ token });
  await openArea(viewer.page, 'fleet');
  assert(
    await until(
      viewer.page,
      async () => (await viewer.page.locator('.area-overview [data-area-fair]').count()) === 2,
    ),
    'Viewer fleet: sem 2 linhas',
  );
  await goPage(viewer.page, 'travel');
  assert(
    await until(viewer.page, async () => (await viewer.page.locator('[data-travel-group]').count()) === 2),
    'Viewer travel: sem grupos',
  );
  assert(viewer.consoleErrors.length === 0, `Erros de consola (viewer): ${viewer.consoleErrors.join(' | ')}`);
});
