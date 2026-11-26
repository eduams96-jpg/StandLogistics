// Varrimento dos ecrãs a 1366 e 1024 px: todas as páginas do menu e as janelas da ficha da Feira.
// Falha com erro de consola, scroll horizontal, texto "undefined"/"NaN"/"(s)" ou botão com o rótulo cortado.
import { e2e, goPage, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';

const WIDTHS = [1366, 1024];
const MONEY_TABS = ['fairs', 'budget', 'cost', 'rfq', 'inv', 'history'];
const FAIR_TABS = ['orcamentar', 'preparar', 'montar', 'feira', 'fechar', 'tudo'];
// Botões da ficha que gravam, apagam ou mudam o estado da Feira: não se clicam no varrimento.
const SKIP = /delete|remove|close|encerr|reopen|clone|bulk|archive|save|template|adjudicat|award|logout/i;
// Achados reais já conhecidos, à espera de decisão do utilizador (alteram texto visível).
// Retirar daqui quando corrigidos.
const KNOWN = [];

// Corre no browser: devolve a lista de problemas do ecrã atual.
function inspect() {
  const problems = [];
  const vw = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > vw + 1) {
    problems.push(`scroll horizontal (${document.documentElement.scrollWidth} > ${vw})`);
  }
  const text = document.body.innerText;
  for (const bad of ['undefined', 'NaN', '(s)']) {
    const i = text.indexOf(bad);
    if (i >= 0)
      problems.push(`texto "${bad}": …${text.slice(Math.max(0, i - 40), i + 20).replace(/\s+/g, ' ')}…`);
  }
  for (const b of document.querySelectorAll('button')) {
    const r = b.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') continue;
    if (b.scrollWidth > b.clientWidth + 1) {
      problems.push(
        `botão cortado: "${b.innerText.trim().slice(0, 40)}" (${b.scrollWidth} > ${b.clientWidth})`,
      );
    }
  }
  // v0.54: janelas em painel lateral; as grelhas grandes em largura total com "Voltar à ficha".
  const m = document.getElementById('modal');
  if (m) {
    if (!m.classList.contains('side')) problems.push('janela não abriu em painel lateral');
    const wideIds = [
      '#cpTruckSelect',
      '#credMatrixHost',
      '#adjEmailPreview',
      '#tamHost',
      '#addQuoteBtn',
      '#rlModalHost',
    ];
    if (wideIds.some((s) => m.querySelector(s))) {
      if (!m.classList.contains('wide')) problems.push('grelha grande não abriu em largura total');
      if (!m.querySelector('[data-side-back-main]')) problems.push('grelha grande sem "Voltar à ficha"');
    }
    m.getAnimations().forEach((x) => x.finish()); // medir depois da animação de entrada
    const r = m.getBoundingClientRect();
    if (r.right > window.innerWidth + 1) problems.push(`painel sai do ecrã (${Math.round(r.right)})`);
  }
  return problems;
}

// Corre no browser: separadores da ficha e barra(s) de ações da fase `tab`. Faz scroll até os separadores
// ficarem presos no topo (como quem desce da ficha para as secções) e mede ali: tudo dentro do ecrã e por tapar.
function inspectFairTab(tab) {
  const problems = [];
  const nav = document.querySelector('nav.fair-tabs');
  if (!nav) return ['sem separadores (.fair-tabs)'];
  const stickyTop = parseFloat(getComputedStyle(nav).top) || 0;
  // html tem scroll-behavior: smooth; aqui o scroll tem de ser imediato para medir logo a seguir.
  window.scrollTo({ top: nav.getBoundingClientRect().top + window.scrollY - stickyTop, behavior: 'instant' });
  const name = (el) => (el ? `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}` : 'nada');
  const inside = (el, label, { vertical = true } = {}) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return problems.push(`${label} escondido`);
    if (r.left < -1 || r.right > window.innerWidth + 1) problems.push(`${label} sai do ecrã na horizontal`);
    if (!vertical) return;
    if (r.top < -1 || r.bottom > window.innerHeight + 1)
      return problems.push(`${label} fora do ecrã (${Math.round(r.top)}–${Math.round(r.bottom)})`);
    const hit = document.elementFromPoint(r.left + 4, r.top + r.height / 2);
    if (!el.contains(hit)) problems.push(`${label} tapado por ${name(hit)}`);
  };
  inside(nav, 'separadores');
  // Cabeçalho compacto: ações na mesma linha do nome; cabeçalho + separadores fixos até 140 px.
  const head = document.querySelector('.fair-detail-head');
  const actions = head?.querySelector('.fair-head-actions')?.getBoundingClientRect();
  const h3 = head?.querySelector('h3')?.getBoundingClientRect();
  if (actions && h3 && actions.top >= h3.bottom)
    problems.push(
      `ações do cabeçalho numa linha própria (${Math.round(actions.top)} ≥ ${Math.round(h3.bottom)})`,
    );
  const appBottom = document.querySelector('main > header')?.getBoundingClientRect().bottom || 0;
  // Separador curto (sem scroll até ao topo): mede pelas alturas do cabeçalho e dos separadores.
  const pinned = Math.abs(nav.getBoundingClientRect().top - stickyTop) < 2;
  const stuck = pinned
    ? nav.getBoundingClientRect().bottom - appBottom
    : (head?.offsetHeight || 0) + nav.offsetHeight;
  if (stuck > 140) problems.push(`topo fixo da ficha alto demais (${Math.round(stuck)} px > 140)`);
  if (nav.scrollWidth > nav.clientWidth + 1)
    problems.push(`separadores cortados (${nav.scrollWidth} > ${nav.clientWidth})`);
  const bars = [...document.querySelectorAll('.fair-phase-bar')];
  const want = tab === 'tudo' ? bars : bars.filter((b) => b.dataset.phases === tab);
  if (!want.length) problems.push(`sem barra de ações para "${tab}"`);
  want.forEach((b, i) => inside(b, `barra de ações "${b.dataset.phases}"`, { vertical: i === 0 }));
  for (const b of bars) {
    if (!want.includes(b) && b.getClientRects().length)
      problems.push(`barra "${b.dataset.phases}" à vista em "${tab}"`);
  }
  return problems;
}

// Corre no browser: com o painel lateral aberto, o botão Fechar do topo do painel fica por cima do cabeçalho
// fixo da ficha (o ponto central do botão é o próprio botão).
function inspectSideOverHeader() {
  const m = document.getElementById('modal');
  if (!m?.classList.contains('side')) return ['painel lateral não abriu'];
  m.getAnimations({ subtree: true }).forEach((x) => x.finish());
  // Pré-condição: o cabeçalho da ficha está mesmo preso no topo (senão o teste não prova nada).
  const head = document.querySelector('.fair-page > .fair-detail-head');
  if (!head) return ['sem cabeçalho da ficha'];
  const headTop = head.getBoundingClientRect().top;
  const stickyTop = parseFloat(getComputedStyle(head).top) || 0;
  if (Math.abs(headTop - stickyTop) > 2 || window.scrollY <= 0)
    return [`cabeçalho da ficha não está preso (top ${Math.round(headTop)}, sticky ${stickyTop})`];
  const x = m.querySelector('.modal-head [data-close]');
  if (!x) return ['painel lateral sem botão Fechar no topo'];
  const r = x.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (x.contains(hit)) return [];
  const what = hit?.closest('[id], [class]');
  return [`Fechar do painel lateral tapado por ${what ? what.id || what.className : 'nada'}`];
}

// Corre no browser: "Ver todas as linhas" do dinheiro abre todas as rubricas, sem scroll horizontal dentro delas.
function inspectMoneyLines() {
  const sec = document.getElementById('fairSecFinance');
  if (!sec) return ['sem secção do dinheiro (#fairSecFinance)'];
  const problems = [];
  const all = [...sec.querySelectorAll('[data-money-lines]')];
  const shut = all.filter((el) => !el.getBoundingClientRect().height);
  if (!all.length || shut.length)
    problems.push(`linhas fechadas depois de "Ver todas": ${shut.length}/${all.length}`);
  const r = sec.getBoundingClientRect();
  if (r.left < -1 || r.right > window.innerWidth + 1)
    problems.push('secção do dinheiro sai do ecrã na horizontal');
  for (const el of [sec, ...sec.querySelectorAll('.money-table, [data-money-lines]')]) {
    if (el.scrollWidth > el.clientWidth + 1)
      problems.push(
        `scroll horizontal no dinheiro (${el.className || el.id}: ${el.scrollWidth} > ${el.clientWidth})`,
      );
  }
  return problems;
}

await e2e('Varrimento dos ecrãs', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const failures = [];
  const seen = new Set();
  let checked = 0;

  for (const width of WIDTHS) {
    const { page, context, consoleErrors } = await open({ width, height: 768 });
    // Ao fechar janelas no fim de cada verificação, aceita "Há alterações por gravar…" (senão a janela fica aberta).
    let closing = false;
    page.on('dialog', (d) => (closing ? d.accept() : d.dismiss()));
    context.on('page', (p) => p.close().catch(() => {}));
    const check = async (where, extra = null, arg = null) => {
      checked++;
      await page.waitForTimeout(250);
      const found = [
        ...(await page.evaluate(inspect)),
        ...(extra ? await page.evaluate(extra, arg) : []),
        ...consoleErrors.splice(0).map((e) => `consola: ${e}`),
      ];
      for (const p of found) {
        // Cada problema conta uma vez por largura (o texto da ficha repete-se atrás de cada janela).
        if (KNOWN.some((k) => k.test(p)) || seen.has(`${width}|${p}`)) continue;
        seen.add(`${width}|${p}`);
        failures.push(`[${width}px] ${where}: ${p}`);
      }
    };

    const pages = await page.locator('#nav [data-page]').evaluateAll((els) => els.map((e) => e.dataset.page));
    for (const name of pages) {
      await goPage(page, name);
      await check(`página ${name}`);
    }
    // v0.59: a página Dinheiro com cada um dos 6 separadores; os blocos "Por feira" (Viagens, Transportes) à vista.
    await goPage(page, 'money');
    for (const tab of MONEY_TABS) {
      await page.locator(`[data-money-tab="${tab}"]`).click();
      await page.locator(`[data-money-tab="${tab}"][aria-selected="true"]`).waitFor();
      await page.waitForLoadState('networkidle');
      await check(`página money › separador ${tab}`);
    }
    await goPage(page, 'travel');
    await page.locator('[data-travel-group] .fair-group-head').first().waitFor();
    await check('página travel › lista agrupada por feira');
    await goPage(page, 'fleet');
    await page.locator('[data-fleet-group] .fair-group-head').first().waitFor();
    await check('página fleet › lista agrupada por feira');

    // Fecha janelas abertas como o utilizador: botão Fechar/Cancelar; Escape como último recurso.
    const closeModals = async () => {
      closing = true;
      for (let i = 0; i < 8 && (await page.locator('#modal').count()); i++) {
        const close = page.locator('#modal [data-close]:visible').first();
        if (await close.count()) await close.click();
        else await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
      }
      closing = false;
      if (await page.locator('#modal').count())
        throw Error('Uma janela não fechou com Fechar/Cancelar/Escape');
      // Menu rápido "+ Criar" do Mapa de Controlo (não é uma janela #modal).
      if (await page.locator('#cmQuick:visible').count()) await page.keyboard.press('Escape');
    };
    const openFair = async () => {
      await closeModals();
      await goPage(page, 'fairs');
      await page.locator(`#view [data-open-fair="${fairId}"]`).click();
      await showFairTab(page, 'tudo');
      await page.locator('#fairSecTransport').waitFor();
    };
    await openFair();
    await check('ficha da Feira');
    // v0.55: cada separador de fase, com os separadores presos no topo.
    for (const tab of FAIR_TABS) {
      await showFairTab(page, tab);
      await check(`ficha › separador ${tab}`, inspectFairTab, tab);
    }
    // Painel lateral aberto a partir de Preparar ("+ Camião"): fica por cima do cabeçalho fixo.
    // Com a ficha descida até aos separadores, o cabeçalho da ficha está preso no topo, por baixo do painel.
    await showFairTab(page, 'preparar');
    await page.evaluate(inspectFairTab, 'preparar');
    await page.locator('#fairAddTruck').click();
    await page.locator('#modal.side').waitFor();
    await check('ficha › Preparar › #fairAddTruck (painel por cima do cabeçalho)', inspectSideOverHeader);
    await closeModals();
    // v0.56: no "Ver tudo", "Ver todas as linhas" do dinheiro e "+ Fatura" de uma linha (janela no painel lateral).
    await openFair();
    const money = page.locator('#fairSecFinance');
    await money.locator('#fairFinanceDetail').click();
    await money.locator('[data-money-lines]').first().waitFor();
    await check('ficha › Ver tudo › Ver todas as linhas', inspectMoneyLines);
    const newInvoice = money.locator('[data-money-invoice-new]:visible').first();
    if (!(await newInvoice.count())) throw Error('"Ver todas as linhas" sem nenhum "+ Fatura" visível');
    await newInvoice.click();
    await page.locator('#modal #invoiceForm').waitFor();
    await check('ficha › Dinheiro › + Fatura de uma linha');
    await closeModals();
    const buttons = await page.locator('#view button[id]').evaluateAll((els) => els.map((e) => e.id));
    for (const id of buttons.filter((id) => !SKIP.test(id))) {
      await openFair();
      const btn = page.locator(`#${id}`);
      if (!(await btn.isVisible())) {
        // O "Mais ▾" que contém o botão (cabeçalho da ficha ou secção Transportes).
        const more = btn.locator('xpath=ancestor::details[1]/summary');
        if ((await more.count()) && (await more.isVisible())) await more.click();
        if (!(await btn.isVisible())) continue;
      }
      await btn.click();
      // Janelas que carregam dados antes de abrir (ex.: Mapa de Adjudicação) chegam tarde com a máquina carregada:
      // espera por elas, senão abrem depois de closeModals e tapam o "Abrir" da Feira seguinte.
      await page
        .locator('#modal')
        .waitFor({ timeout: 3000 })
        .catch(() => {});
      await check(`ficha › #${id}`);
      await closeModals();
    }
  }

  console.log(`Verificados ${checked} ecrãs/janelas em ${WIDTHS.length} larguras.`);
  if (checked < 60) throw Error(`Varrimento incompleto: só ${checked} verificações`);
  if (failures.length) throw Error(`${failures.length} problema(s):\n${failures.join('\n')}`);
});
