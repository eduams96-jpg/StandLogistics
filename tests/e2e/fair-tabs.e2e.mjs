// Separadores de fase na ficha da Feira (Orçamentar · Preparar · Montar · Feira · Fechar · Ver tudo):
// abre na fase certa, cada separador mostra as secções da sua fase, o separador escolhido sobrevive a
// gravações e a sair/voltar, e todos os botões continuam na ficha em "Ver tudo".
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';
import { createFair, createWorker, isoInDays } from './helpers/fixtures.mjs';
import { fairStatus } from '../../public/modules/fair-status/index.js';
import { localDay } from '../../public/modules/fair-status/text.js';
import { PHASE_ACTIONS, SECTION_PHASES, TABS } from '../../public/modules/fair-page/phases.js';
import { buildUnifiedCapaModel } from '../../public/modules/fair-quality-impact.js';

const today = localDay();

async function openFair(page, fairId, { state } = {}) {
  await goPage(page, 'fairs');
  if (state) await page.locator('#fairState').selectOption(state);
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await page.locator('.fair-page .fair-tabs').waitFor();
}

const activeTab = (page) => page.locator('.fair-page').getAttribute('data-tab');

// { id: visível? } para as secções do mapa que existem no DOM.
const sectionVisibility = (page) =>
  page.evaluate((ids) => {
    const out = {};
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) out[id] = el.getClientRects().length > 0;
    }
    return out;
  }, Object.keys(SECTION_PHASES));

const isVisible = (page, sel) => page.locator(sel).first().isVisible();

const MORE_MENU = ['fairCloneQuick', 'fairSaveTemplate', 'fairBulk', 'fairDossier'];
const MOVED = Object.entries(PHASE_ACTIONS).flatMap(([fase, list]) =>
  list.filter((a) => a.kind === 'move').map((a) => [a.id, fase]),
);

// Ids dos botões do menu "Mais ▾".
const moreMenuIds = (page) =>
  page.locator('.fair-more-menu button').evaluateAll((els) => els.map((e) => e.id));

// Proxies visíveis cujo alvo não existe na ficha.
const brokenProxies = (page) =>
  page
    .locator('[data-phase-click]')
    .evaluateAll((els) =>
      els
        .filter((e) => e.getClientRects().length > 0 && !document.getElementById(e.dataset.phaseClick))
        .map((e) => e.dataset.phaseClick),
    );

const CATALOG = [
  'fairAddProject',
  'fairStandProposalBtn',
  'fairStaffingEdit',
  'fairCredMatrixBtn',
  'fairTeamBulk',
  'fairOpenCapaSection',
  'fairAddPoint',
  'fairCompleteBulk',
  'fairAddContact',
  'fairAddFile',
  'fairAddOccurrence',
  'fairSecAdjudicationBtn',
  'fairCargoClaimsBtn',
  'fairFleetTimelineBtn',
  'fairFreightQuotesBtn',
  'fairCargoPlannerBtn',
  'fairVenueHandlingBtn',
  'fairAddTruck',
  'fairAddTransportDoc',
  'fairSubTimesheetBtn',
  'fairRoomingList',
  'fairAddStay',
  'fairSupportVansBtn',
  'fairTravelAgencyBtn',
  'fairTripAdjMap',
  'fairAddTravel',
  'fairTravelBulk',
  'fairPrintCostsBtn',
  'fairExportCostsBtn',
  'fairFinanceDetail',
  'fairOpenFinance',
  'fairNotesBtn',
  'fairEdit',
  // Anotados na Tarefa 2 (deixaram de ter verificação por texto).
  'fairSecAttendance',
  'fairSecStaffing',
  'fairSecTransport',
  'fairSecContext',
  'fairSecTimeline',
  'fairSecData',
  'fairSecProjects',
  'fairSecContacts',
  'fairSecOccurrences',
];

await e2e('Separadores de fase na ficha', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const worker = await createWorker(api, { name: 'Rui Sem Horas' });
  await api.call('/records/fair_attendance', {
    method: 'POST',
    json: { fairId, workerId: worker.id, date: isoInDays(27) },
  });
  const status = fairStatus(await api.call(`/fairs/${fairId}/workspace`), { today });
  assert(status.fase === 'preparar', `Fase da feira de demonstração: ${status.fase}`);
  const { page, consoleErrors } = await open();
  page.on('dialog', (d) => d.dismiss());
  await openFair(page, fairId);

  // (a) Abre em Preparar, com o número de pendências dessa fase.
  assert((await activeTab(page)) === 'preparar', `Separador inicial: ${await activeTab(page)}`);
  const nPreparar = status.pendencias.filter((p) => p.fase === 'preparar').length;
  const countText = await page.locator('[data-fair-tab="preparar"] .fair-tab-count').allInnerTexts();
  assert(
    nPreparar ? countText.join('') === String(nPreparar) : countText.length === 0,
    `Número no separador Preparar: ${countText} (modelo ${nPreparar})`,
  );
  const nTudo = await page.locator('[data-fair-tab="tudo"] .fair-tab-count').innerText();
  assert(nTudo === String(status.pendencias.length), `Número em Ver tudo: ${nTudo}`);
  assert(
    (await page.locator('[data-fair-tab="preparar"]').getAttribute('aria-selected')) === 'true',
    'Preparar sem aria-selected',
  );
  for (const id of ['fairSecTeam', 'fairSecTravel', 'fairSecTasks'])
    assert(await isVisible(page, `#${id}`), `${id} devia estar visível em Preparar`);
  for (const id of ['fairSecProjects', 'fairSecContacts'])
    assert(!(await isVisible(page, `#${id}`)), `${id} devia estar escondida em Preparar`);
  assert((await page.locator('#fairSecCloseout').count()) === 0, 'Encerramento sem registo de encerramento');

  // (k) Fase atual em destaque no topo.
  const phaseTag = await page.locator('.fair-detail-head [data-fair-phase]').innerText();
  assert(phaseTag.trim() === 'Fase: Preparar', `Etiqueta da fase: ${phaseTag}`);

  // (g) O menu "Mais ▾" fica só com Duplicar, Guardar modelo, Operações em massa, Dossier e Encerrar.
  const more = await moreMenuIds(page);
  assert(
    JSON.stringify(more) === JSON.stringify([...MORE_MENU, 'fairClose']),
    `Botões do menu Mais: ${more.join(', ')}`,
  );
  for (const id of ['fairNotesBtn', 'fairEdit'])
    assert((await page.locator(`.fair-head-actions > #${id}`).count()) === 1, `${id} devia estar no topo`);
  for (const id of ['fairCapaBtn', 'fairFieldDashboardBtn', 'fairOfflineBriefcase'])
    assert((await page.locator(`.fair-head-actions #${id}`).count()) === 0, `${id} ainda no topo`);

  // (h) Cada botão movido existe uma só vez, dentro da barra da sua fase.
  for (const [id, fase] of MOVED) {
    assert((await page.locator(`[id="${id}"]`).count()) === 1, `${id} não existe uma só vez`);
    assert(
      (await page.locator(`.fair-phase-bar[data-phases="${fase}"] #${id}`).count()) === 1,
      `${id} fora da barra de ${fase}`,
    );
  }
  assert((await brokenProxies(page)).length === 0, `Proxies sem alvo: ${await brokenProxies(page)}`);

  // (i) Montar: "👷 Painel de Terreno" abre o painel; Orçamentar: o proxy das cotações abre o Comparador.
  await showFairTab(page, 'montar');
  await page
    .locator('.fair-phase-bar[data-phases="montar"] button', { hasText: '👷 Painel de Terreno' })
    .click();
  await page.locator('#modal').waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'hidden' });
  await showFairTab(page, 'orcamentar');
  await page
    .locator('.fair-phase-bar[data-phases="orcamentar"] [data-phase-click="fairFreightQuotesBtn"]')
    .click();
  await page.locator('#addQuoteBtn').waitFor({ state: 'visible' });
  assert((await activeTab(page)) === 'orcamentar', `O proxy mudou de separador: ${await activeTab(page)}`);
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'hidden' });

  // (b) Cada separador mostra exatamente as secções da sua fase; "Ver tudo" mostra todas.
  for (const tab of TABS) {
    await showFairTab(page, tab);
    const vis = await sectionVisibility(page);
    for (const [id, shown] of Object.entries(vis)) {
      const want = tab === 'tudo' || SECTION_PHASES[id].includes(tab);
      assert(shown === want, `${tab}: ${id} ${shown ? 'visível' : 'escondida'}`);
    }
    const selected = await page
      .locator('[aria-selected="true"][data-fair-tab]')
      .getAttribute('data-fair-tab');
    assert(selected === tab, `aria-selected em ${selected}, devia ser ${tab}`);
  }

  // (e) Catálogo: em "Ver tudo" todos os botões e secções continuam na ficha.
  await showFairTab(page, 'tudo');
  const missing = await page.evaluate((ids) => ids.filter((id) => !document.getElementById(id)), CATALOG);
  assert(missing.length === 0, `Ids em falta na ficha: ${missing.join(', ')}`);
  assert((await page.locator('#fairOpenAttendance').count()) === 0, 'Presenças deviam abrir o Mapa de Horas');
  assert(
    (await page.locator('#fairVenueHandlingBtn').innerText()).includes('🏗️ Empilhadores'),
    'Botão Empilhadores sem rótulo',
  );
  assert(
    !(await page.locator('#fairSecTransport').evaluate((e) => e.classList.contains('fair-secondary'))),
    'Transportes não é secundária',
  );
  for (const id of [
    'fairStandProposalBtn',
    'fairSecAdjudicationBtn',
    'fairExportCostsBtn',
    'fairPrintCostsBtn',
  ]) {
    const where =
      { fairStandProposalBtn: 'fairSecProjects', fairSecAdjudicationBtn: 'fairSecTransport' }[id] ||
      'fairSecFinance';
    assert((await page.locator(`#${where} #${id}`).count()) === 1, `${id} fora de #${where}`);
  }
  // Presença sem horas não conta como 8 h.
  const att = await page.locator('#fairSecAttendance').innerText();
  assert(att.includes('Rui Sem Horas') && /1 dia · 0h/.test(att), `Presença sem horas: ${att}`);
  assert(att.includes('Total equipa: 0h trabalhadas'), `Total de horas: ${att}`);
  assert(!/\b8h\b/.test(att), `Presença sem horas contada como 8 h: ${att}`);

  // (f) Separadores fixos ao fazer scroll até ao fim.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  const tabsBox = await page.locator('.fair-tabs').evaluate((e) => {
    const r = e.getBoundingClientRect(),
      head = document.querySelector('main > header').getBoundingClientRect(),
      fairHead = document.querySelector('.fair-detail-head').getBoundingClientRect();
    return {
      top: r.top,
      bottom: r.bottom,
      headerBottom: head.bottom,
      fairHeadTop: fairHead.top,
      fairHeadBottom: fairHead.bottom,
      scrollY: window.scrollY,
    };
  });
  assert(
    tabsBox.fairHeadTop >= tabsBox.headerBottom - 1 && tabsBox.top >= tabsBox.fairHeadBottom - 1,
    `Cabeçalho da ficha não fica fixo por cima dos separadores: ${JSON.stringify(tabsBox)}`,
  );
  assert(tabsBox.scrollY > 0, 'A ficha não tem scroll');
  assert(tabsBox.top >= 0 && tabsBox.bottom <= 768, `Separadores fora do ecrã: ${JSON.stringify(tabsBox)}`);
  assert(
    tabsBox.top >= tabsBox.headerBottom - 1,
    `Separadores por baixo do cabeçalho: ${JSON.stringify(tabsBox)}`,
  );
  assert(await isVisible(page, '.fair-tabs'), 'Separadores invisíveis depois do scroll');
  assert(await isVisible(page, '.fair-detail-head'), 'Cabeçalho da ficha invisível depois do scroll');

  // (c) Montar sobrevive a uma gravação que redesenha a ficha, e a sair e voltar.
  await page.evaluate(() => window.scrollTo(0, 0));
  await showFairTab(page, 'montar');
  await page.evaluate(() => document.getElementById('fairAddContact').click());
  await page.locator('#qcName').fill('Organização Exponor');
  await page.locator('#quickContact button.primary').click();
  await page.locator('#fairSecContacts', { hasText: 'Organização Exponor' }).waitFor({ state: 'attached' });
  assert((await activeTab(page)) === 'montar', `Depois de gravar: ${await activeTab(page)}`);
  await openFair(page, fairId);
  assert((await activeTab(page)) === 'montar', `Ao voltar à feira: ${await activeTab(page)}`);

  // Outra feira abre na sua própria fase.
  const other = await createFair(api, { name: 'Feira Sem Datas', eventStart: '', eventEnd: '' });
  await openFair(page, other.id);
  assert((await activeTab(page)) === 'orcamentar', `Outra feira: ${await activeTab(page)}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Separadores: feira sem datas e feira encerrada', async ({ api, open }) => {
  // (d) Sem datas → Orçamentar, com Projetos e "+ Projeto" à vista.
  const noDates = await createFair(api, { name: 'Feira Sem Datas', eventStart: '', eventEnd: '' });
  const past = await createFair(api, {
    name: 'Feira Encerrada',
    buildStart: isoInDays(-66),
    eventStart: isoInDays(-63),
    eventEnd: isoInDays(-60),
  });
  await api.call('/records/fair_closeout', {
    method: 'POST',
    json: { fairId: past.id, lessonsLearned: 'Chegar mais cedo à descarga.' },
  });
  const { page, consoleErrors } = await open();
  await openFair(page, noDates.id);
  assert((await activeTab(page)) === 'orcamentar', `Feira sem datas: ${await activeTab(page)}`);
  assert(await isVisible(page, '#fairSecProjects'), 'Projetos escondido em Orçamentar');
  assert(await isVisible(page, '#fairAddProject'), '+ Projeto escondido em Orçamentar');
  const timeline = await page.locator('#fairSecTimeline').innerText();
  assert(timeline.includes('Ainda não existem fases com datas definidas.'), `Timeline: ${timeline}`);
  assert((await page.locator('#fairSecCloseout').count()) === 0, 'Encerramento sem registo');
  // Sem requisitos nem tarefas, Pontos & Tarefas mostra o contador da Capa.
  await showFairTab(page, 'preparar');
  const capaTotal = buildUnifiedCapaModel({}, [], []).length;
  const tasksText = await page.locator('#fairSecTasks').innerText();
  assert(
    capaTotal > 0 && tasksText.includes(`0/${capaTotal} alíneas da Capa concluídas`),
    `Contador da Capa: ${tasksText}`,
  );

  // eventEnd há 60 dias → Fechar, com o encerramento e os custos à vista.
  await openFair(page, past.id);
  assert((await activeTab(page)) === 'fechar', `Feira encerrada: ${await activeTab(page)}`);
  for (const id of ['fairSecCloseout', 'fairSecFinance', 'fairSecTransport', 'fairCloseoutEdit'])
    assert(await isVisible(page, `#${id}`), `${id} devia estar visível em Fechar`);
  assert(!(await isVisible(page, '#fairSecTeam')), 'Equipa devia estar escondida em Fechar');

  // (j) Feira encerrada: Reabrir no Mais, sem proxy "Encerrar Feira" e sem proxies visíveis sem alvo.
  const closed = await createFair(api, { name: 'Feira Já Encerrada', state: 'Concluída', isClosed: true });
  await openFair(page, closed.id, { state: 'closed' });
  assert((await page.locator('.fair-more-menu #fairReopen').count()) === 1, 'Reabrir Feira não está no Mais');
  const moreClosed = await moreMenuIds(page);
  assert(
    JSON.stringify(moreClosed) === JSON.stringify([...MORE_MENU, 'fairReopen']),
    `Botões do menu Mais (encerrada): ${moreClosed.join(', ')}`,
  );
  assert(
    (await page.locator('[data-phase-click="fairClose"]').count()) === 0,
    'Proxy Encerrar numa feira encerrada',
  );
  await showFairTab(page, 'tudo');
  assert((await brokenProxies(page)).length === 0, `Proxies sem alvo: ${await brokenProxies(page)}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
