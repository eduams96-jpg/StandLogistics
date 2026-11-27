// Modo escuro (v0.93, 1.2): cada página do menu, os separadores do Dinheiro e cada fase da ficha da Feira
// em tema escuro. Falha com (1) área grande e clara (> 20 000 px², luminância > 0.85) ou
// (2) texto do corpo com contraste < 4.5:1 (amostra dos primeiros 200 nós de texto de cada ecrã).
import { writeFileSync, mkdirSync } from 'node:fs';
import { e2e, goPage, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';

// Botões da ficha que gravam, apagam ou mudam o estado da Feira: não se clicam (como no varrimento dos ecrãs).
const SKIP = /delete|remove|close|encerr|reopen|clone|bulk|archive|save|template|adjudicat|award|logout/i;
const MONEY_TABS = ['fairs', 'budget', 'cost', 'rfq', 'inv', 'history'];
const FAIR_TABS = ['orcamentar', 'preparar', 'montar', 'feira', 'fechar', 'tudo'];
// Exceções explícitas: impressões/pré-visualizações em papel (mapa de rooming, e-mail de adjudicação) e o logótipo.
const EXCEPTIONS = '.aside-brand-logo, .brand-logo, #adjEmailPreview, #rlModalHost';

// Corre no browser: devolve a lista de problemas de cor do ecrã atual.
function inspectDark(exceptions) {
  const problems = [];
  // Mede o estado final: transições (hover, entrada de painéis) acabadas.
  document.getAnimations().forEach((a) => a.finish());
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  const rgba = (css) => {
    if (cache.has(css)) return cache.get(css);
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = '#000';
    cx.fillStyle = css;
    cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    const out = [d[0], d[1], d[2], d[3] / 255];
    cache.set(css, out);
    return out;
  };
  const over = (top, under) => {
    const a = top[3] + under[3] * (1 - top[3]);
    if (!a) return [0, 0, 0, 0];
    return [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a);
  };
  const lum = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const bgOf = (el) => {
    const chain = [];
    for (let e = el; e; e = e.parentElement) chain.push(e);
    let acc = [0, 0, 0, 0];
    for (const e of chain) {
      acc = over(acc, rgba(getComputedStyle(e).backgroundColor));
      if (acc[3] >= 0.999) return acc;
    }
    return over(
      acc,
      rgba(getComputedStyle(document.documentElement).backgroundColor).map((v, i) => (i < 3 ? v : 1)),
    );
  };
  const opacityOf = (el) => {
    let o = 1;
    for (let e = el; e; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity);
    return o;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none';
  };
  const name = (el) => {
    const cls =
      typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls ? '.' + cls : ''}`;
  };
  if (!document.body.classList.contains('theme-dark')) return ['tema escuro não está ativo'];
  // (1) áreas claras grandes
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest(exceptions) || !visible(el)) continue;
    const own = rgba(getComputedStyle(el).backgroundColor);
    if (own[3] < 0.5) continue;
    const r = el.getBoundingClientRect();
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    if (w * h <= 20000) continue;
    const eff = over(own, bgOf(el.parentElement || el));
    if (lum(eff) > 0.85)
      problems.push(
        `área clara ${Math.round(w * h)} px² em ${name(el)} (${getComputedStyle(el).backgroundColor})`,
      );
  }
  // (2) contraste do texto
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n = 0;
  while (walker.nextNode() && n < 200) {
    const t = walker.currentNode;
    const el = t.parentElement;
    if (!el || !t.nodeValue.trim() || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
    if (el.closest(exceptions) || !visible(el)) continue;
    const s = getComputedStyle(el);
    if (el.closest(':disabled, [disabled], [aria-disabled="true"]')) continue;
    n++;
    const bg = bgOf(el);
    const o = opacityOf(el);
    let fg = rgba(s.color);
    fg = over([fg[0], fg[1], fg[2], fg[3] * o], bg);
    const l1 = lum(fg);
    const l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    if (ratio < 4.5)
      problems.push(
        `contraste ${ratio.toFixed(2)} em ${name(el)} «${t.nodeValue.trim().slice(0, 30)}» (${s.color} sobre ${bg.slice(0, 3).map(Math.round)})`,
      );
  }
  return problems;
}

await e2e('Modo escuro', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const failures = [];
  const seen = new Set();
  let checked = 0;
  const { page, context } = await open({ width: 1366, height: 768 });
  page.on('dialog', (d) => d.dismiss());
  context.on('page', (p) => p.close().catch(() => {}));
  // Ativa o tema como o botão «☾» do topo: slLiteTheme=dark no localStorage.
  await page.evaluate(() => localStorage.setItem('slLiteTheme', 'dark'));
  await page.reload();
  await page.locator('#nav').waitFor({ state: 'visible' });
  await page.locator('body.theme-dark').waitFor();

  const check = async (where) => {
    checked++;
    await page.waitForTimeout(250);
    for (const p of await page.evaluate(inspectDark, EXCEPTIONS)) {
      if (seen.has(`${where.split(' › ')[0]}|${p}`)) continue;
      seen.add(`${where.split(' › ')[0]}|${p}`);
      failures.push(`${where}: ${p}`);
    }
  };

  const pages = await page.locator('#nav [data-page]').evaluateAll((els) => els.map((e) => e.dataset.page));
  for (const name of pages) {
    await goPage(page, name);
    await check(`página ${name}`);
  }
  await goPage(page, 'money');
  for (const tab of MONEY_TABS) {
    await page.locator(`[data-money-tab="${tab}"]`).click();
    await page.locator(`[data-money-tab="${tab}"][aria-selected="true"]`).waitFor();
    await page.waitForLoadState('networkidle');
    await check(`página money › separador ${tab}`);
  }
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await showFairTab(page, 'tudo');
  await page.locator('#fairSecTransport').waitFor();
  for (const tab of FAIR_TABS) {
    await showFairTab(page, tab);
    await check(`ficha › separador ${tab}`);
  }

  // Janelas e painéis laterais abertos pelos botões da ficha (incluído o Quadro de Deslocações).
  const closeModals = async () => {
    for (let i = 0; i < 8 && (await page.locator('#modal').count()); i++) {
      const close = page.locator('#modal [data-close]:visible').first();
      if (await close.count()) await close.click();
      else await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
    }
    // Menu rápido "+ Criar" do Mapa de Controlo (não é uma janela #modal).
    if (await page.locator('#cmQuick:visible').count()) await page.keyboard.press('Escape');
  };
  page.removeAllListeners('dialog');
  page.on('dialog', (d) => d.accept());
  const openFair = async () => {
    await closeModals();
    await goPage(page, 'fairs');
    await page.locator('#view [data-open-fair="' + fairId + '"]').click();
    await showFairTab(page, 'tudo');
    await page.locator('#fairSecTransport').waitFor();
  };
  await openFair();
  const buttons = await page.locator('#view button[id]').evaluateAll((els) => els.map((e) => e.id));
  for (const id of buttons.filter((id) => !SKIP.test(id))) {
    await openFair();
    const btn = page.locator('#' + id);
    if (!(await btn.isVisible())) {
      const more = btn.locator('xpath=ancestor::details[1]/summary');
      if ((await more.count()) && (await more.isVisible())) await more.click();
      if (!(await btn.isVisible())) continue;
    }
    await btn.click();
    await page
      .locator('#modal')
      .waitFor({ timeout: 3000 })
      .catch(() => {});
    if (await page.locator('#modal').count()) await check('janela #' + id);
    await closeModals();
  }

  // Imprimir a página viva em modo escuro dá a mesma página clara do modo claro (@media print repõe o tema claro).
  await goPage(page, 'control');
  await page.locator('#view .card').first().waitFor();
  await page.emulateMedia({ media: 'print' });
  const printed = await page.evaluate(() => {
    const el = document.querySelector('#view .card');
    const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = (c) => {
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = c;
      cx.fillRect(0, 0, 1, 1);
      return [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const s = getComputedStyle(el);
    return {
      bg: lum(rgb(s.backgroundColor)),
      fg: lum(rgb(s.color)),
      body: lum(rgb(getComputedStyle(document.body).backgroundColor)),
    };
  });
  await page.emulateMedia({ media: 'screen' });
  if (printed.bg < 0.85 || printed.body < 0.85 || printed.fg > 0.4)
    failures.push('impressão em modo escuro não é clara: ' + JSON.stringify(printed));

  console.log(`Verificados ${checked} ecrãs em tema escuro.`);
  if (checked < 25) throw Error(`Varrimento incompleto: só ${checked} verificações`);
  if (process.env.DARK_REPORT) {
    mkdirSync('build', { recursive: true });
    writeFileSync(process.env.DARK_REPORT, failures.join('\n') + '\n');
  }
  if (failures.length) throw Error(`${failures.length} problema(s):\n${failures.join('\n')}`);
});
