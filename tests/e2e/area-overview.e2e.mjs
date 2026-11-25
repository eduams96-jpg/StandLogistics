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
  await assignToFair(api, fairA.id, w.id);
  await api.call('/records/travel', {
    method: 'POST',
    json: {
      fairId: fairA.id,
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
  return { fairA };
}

await e2e('Blocos Por feira nas Viagens e nos Transportes', async ({ server, api, open }) => {
  const { page, consoleErrors } = await open();

  // Base sem feiras ativas: o host fica vazio, sem erros.
  for (const name of ['travel', 'fleet']) {
    await goPage(page, name);
    await page.locator('#areaOverviewHost').waitFor({ state: 'attached' });
    await page.waitForTimeout(300);
    const html = await page.locator('#areaOverviewHost').innerHTML();
    assert(html === '', `${name}: host não está vazio: ${html}`);
  }
  assert(consoleErrors.length === 0, `Erros de consola (base vazia): ${consoleErrors.join(' | ')}`);

  const { fairA } = await seed(api);
  // Os dados entram pela API: recarregar para a cache de registos do browser os ver (seletor dos Transportes).
  await page.reload();
  await page.locator('#nav').waitFor({ state: 'visible' });

  // Viagens: 2 linhas, "Sem volta" 1 na feira A; zeros como "·".
  await openArea(page, 'travel');
  assert((await page.locator('.area-overview [data-area-fair]').count()) === 2, 'Viagens: não há 2 linhas');
  assert(norm(await cell(page, fairA.id, 'semVolta').innerText()) === '1', 'Feira A: Sem volta ≠ 1');
  assert(norm(await cell(page, fairA.id, 'semIda').innerText()) === '·', 'Feira A: Sem ida devia ser "·"');
  assert(norm(await cell(page, 'ao_ex', 'pessoas').innerText()) === '·', 'Exporiva: Pessoas devia ser "·"');

  // Filtro da tabela destaca a linha, sem novo pedido.
  let overviewRequests = 0;
  page.on('request', (r) => r.url().includes('/api/areas/overview') && overviewRequests++);
  await page.locator('#travelFair').selectOption(fairA.id);
  assert(
    await until(page, () =>
      page.locator(`.area-overview tr.is-selected[data-area-fair="${fairA.id}"]`).count(),
    ),
    'Viagens: filtro não destaca a linha',
  );
  assert(overviewRequests === 0, `Filtro fez ${overviewRequests} pedido(s) novo(s)`);
  await page.locator('#travelFair').selectOption('');

  // Clicar na célula → ficha da feira A no separador Preparar com o Quadro da equipa à vista.
  await cell(page, fairA.id, 'semVolta').locator('button').click();
  await page.locator('.fair-page[data-tab="preparar"]').waitFor({ state: 'attached' });
  assert(await inViewport(page, '#fairSecTeam'), '#fairSecTeam não está à vista');
  const panelText = norm(await page.locator('#fairStatusPanel').textContent());
  assert(
    panelText.includes('1 pessoa sem voo de volta'),
    `"O que falta" sem "1 pessoa sem voo de volta": ${panelText}`,
  );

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
  await openArea(page, 'travel');
  const toggle = page.locator('#areaOverviewHost [data-area-toggle]');
  assert((await toggle.getAttribute('aria-expanded')) === 'true', 'Bloco devia começar aberto');
  await toggle.click();
  assert((await toggle.getAttribute('aria-expanded')) === 'false', 'Recolher não mudou aria-expanded');
  await page.reload();
  await page.locator('#nav').waitFor({ state: 'visible' });
  await openArea(page, 'travel');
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
  for (const name of ['travel', 'fleet']) {
    await openArea(viewer.page, name);
    assert(
      await until(
        viewer.page,
        async () => (await viewer.page.locator('.area-overview [data-area-fair]').count()) === 2,
      ),
      `Viewer ${name}: sem 2 linhas`,
    );
  }
  assert(viewer.consoleErrors.length === 0, `Erros de consola (viewer): ${viewer.consoleErrors.join(' | ')}`);
});
