// Varrimento dos ecrãs a 1366 e 1024 px: todas as páginas do menu e as janelas da ficha da Feira.
// Falha com erro de consola, scroll horizontal, texto "undefined"/"NaN"/"(s)" ou botão com o rótulo cortado.
import { e2e, goPage, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';

const WIDTHS = [1366, 1024];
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

await e2e('Varrimento dos ecrãs', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const failures = [];
  const seen = new Set();
  let checked = 0;

  for (const width of WIDTHS) {
    const { page, context, consoleErrors } = await open({ width, height: 768 });
    page.on('dialog', (d) => d.dismiss());
    context.on('page', (p) => p.close().catch(() => {}));
    const check = async (where) => {
      checked++;
      await page.waitForTimeout(250);
      const found = [
        ...(await page.evaluate(inspect)),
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

    // Fecha janelas abertas como o utilizador: botão Fechar/Cancelar; Escape como último recurso.
    const closeModals = async () => {
      for (let i = 0; i < 4 && (await page.locator('#modal').count()); i++) {
        const close = page.locator('#modal [data-close]:visible').first();
        if (await close.count()) await close.click();
        else await page.keyboard.press('Escape');
        await page.waitForTimeout(150);
      }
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
    const buttons = await page.locator('#view button[id]').evaluateAll((els) => els.map((e) => e.id));
    for (const id of buttons.filter((id) => !SKIP.test(id))) {
      await openFair();
      const btn = page.locator(`#${id}`);
      if (!(await btn.isVisible())) {
        const more = page.locator('summary', { hasText: 'Mais' });
        if (await more.isVisible()) await more.click();
        if (!(await btn.isVisible())) continue;
      }
      await btn.click();
      await check(`ficha › #${id}`);
      await closeModals();
    }
  }

  console.log(`Verificados ${checked} ecrãs/janelas em ${WIDTHS.length} larguras.`);
  if (checked < 60) throw Error(`Varrimento incompleto: só ${checked} verificações`);
  if (failures.length) throw Error(`${failures.length} problema(s):\n${failures.join('\n')}`);
});
