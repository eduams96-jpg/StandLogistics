// Controlo › Pagamentos Pendentes: caixa renomeada com ajuda, totais por estado, vencimentos e mapa sem cabeçalho de afixação.
import { e2e, goPage, assert } from './helpers/session.mjs';
import { createFair, isoInDays } from './helpers/fixtures.mjs';

e2e('Controlo: Pagamentos Pendentes mais claros e mapa sem afixação', async ({ api, open }) => {
  const fair = await createFair(api);
  const pay = (service, amount, dueDate) =>
    api.call('/control/payments', {
      method: 'POST',
      json: { fairId: fair.id, service, amount, dueDate, status: 'Pendente' },
    });
  await pay('Serviço Atrasado', 100, isoInDays(-5));
  await pay('Serviço Próximo', 200, isoInDays(2));
  await pay('Serviço Distante', 400, isoInDays(40));
  await pay('Serviço Sem Data', 50, '');
  await api.call('/control/payments', {
    method: 'POST',
    json: {
      fairId: fair.id,
      service: 'Serviço Cancelado',
      amount: 900,
      dueDate: isoInDays(-9),
      status: 'Cancelado',
    },
  });
  await api.call('/records/worker', {
    method: 'POST',
    json: { id: 'w-ctrl', name: 'Ana Montadora', role: 'Montadora' },
  });
  await api.call('/records/travel', {
    method: 'POST',
    json: {
      fairId: fair.id,
      type: 'Voo Ida',
      date: isoInDays(10),
      time: '09:00',
      flightNumber: 'TP824',
      origin: 'OPO',
      destination: 'MXP',
      workerIds: ['w-ctrl'],
    },
  });

  const { page, context, consoleErrors } = await open();
  await goPage(page, 'control');
  await page.locator('[data-ctrl-tab="payments"]').click();
  await page.locator('#controlTableHost').getByText('Serviço Atrasado').waitFor();

  const label = page.locator('label.ctrl-check', { has: page.locator('#controlAppPayments') });
  const labelText = (await label.innerText()).trim();
  assert(labelText === 'Mostrar também faturas e adjudicações da app', `Etiqueta: ${labelText}`);
  const help = page.locator('#controlAppPaymentsHelp');
  assert(await help.isVisible(), 'Ajuda não visível');
  assert(
    (await help.innerText()).trim() ===
      'Junta à lista os pagamentos que a app já conhece (faturas por pagar e adjudicações sem fatura), além dos que escreves à mão.',
    'Texto da ajuda',
  );

  const states = page.locator('#controlPayStates');
  await states.waitFor();
  const st = await states.innerText();
  assert(/Vencidos\s*1/.test(st), `Vencidos: ${st}`);
  assert(/Próximos 3 dias\s*1/.test(st), `Próximos 3 dias: ${st}`);
  assert(/Mais tarde\s*1/.test(st), `Mais tarde: ${st}`);
  assert(/Sem data\s*1/.test(st), `Sem data: ${st}`);
  assert(/Vencidos\s*1 · 100,00/.test(st), `Cancelado contado como vencido: ${st}`);
  const cls = (name) =>
    page
      .locator('#controlTableHost tr', { hasText: name })
      .locator('.ctrl-due')
      .evaluate((e) => e.className);
  assert((await cls('Serviço Atrasado')).includes('imp-late'), 'Atrasado sem imp-late');
  assert((await cls('Serviço Próximo')).includes('imp-soon'), 'Próximo sem imp-soon');
  assert(!/imp-(late|soon)/.test(await cls('Serviço Distante')), 'Distante com cor');

  const popupPromise = context.waitForEvent('page');
  await page.locator('#controlPrintBtn').click();
  const popup = await popupPromise;
  await popup.locator('.wall-head').waitFor();
  const html = await popup.content();
  assert(!html.includes('Stand Logistics · Todas as Feiras'), 'Mapa com «Todas as Feiras»');
  assert(!html.includes('MAPA PARA AFIXAÇÃO'), 'Mapa com «MAPA PARA AFIXAÇÃO»');
  const h1 = await popup.locator('.wall-head h1').innerText();
  assert(
    h1.includes('Pagamentos pendentes · ') && /\d{1,2}\/\d{1,2}\/\d{4}/.test(h1),
    `Título do mapa: ${h1}`,
  );

  // Impressão nítida: em media print o texto do mapa tem contraste >= 7:1, opacidade 1 e letra >= 11px.
  await popup.emulateMedia({ media: 'print' });
  const crisp = await popup.evaluate(() => {
    const parse = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = ([r, g, b]) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const bgOf = (el) => {
      for (let n = el; n; n = n.parentElement) {
        const c = parse(getComputedStyle(n).backgroundColor);
        if ((c[3] ?? 1) > 0.5) return c;
      }
      return [255, 255, 255];
    };
    const bad = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const cs = getComputedStyle(el);
      if (!el.getClientRects().length || cs.visibility === 'hidden') continue;
      let op = 1;
      for (let n = el; n; n = n.parentElement) op *= Number(getComputedStyle(n).opacity);
      const l1 = lum(parse(cs.color));
      const l2 = lum(bgOf(el));
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const size = parseFloat(cs.fontSize);
      if (ratio < 7 || op !== 1 || size < 11)
        bad.push(
          `${el.tagName}.${el.className} «${el.textContent.trim().slice(0, 20)}» ratio=${ratio.toFixed(2)} op=${op} size=${size}`,
        );
    }
    return {
      bad,
      adjust:
        getComputedStyle(document.body).webkitPrintColorAdjust ||
        getComputedStyle(document.body).printColorAdjust,
      cardAdjust: getComputedStyle(document.querySelector('.ctrl-table-card')).webkitPrintColorAdjust,
    };
  });
  assert(crisp.bad.length === 0, `Texto do mapa sem nitidez: ${crisp.bad.join(' | ')}`);
  assert(
    crisp.adjust === 'exact' && crisp.cardAdjust === 'exact',
    `print-color-adjust: ${JSON.stringify(crisp)}`,
  );
  await popup.close();

  // «Guardar PDF» só existe no Desktop (window.standDesktop.savePdf) e envia o HTML do mapa.
  assert((await page.locator('#controlSavePdfBtn').count()) === 0, 'Guardar PDF fora do Desktop');
  await page.evaluate(() => {
    window.standDesktop = {
      savePdf: async (html, name) => {
        window.__savedPdf = { html, name };
        return { ok: true, path: '/tmp/' + name };
      },
    };
  });
  await goPage(page, 'today');
  await goPage(page, 'control');
  await page.locator('[data-ctrl-tab="payments"]').click();
  await page.locator('#controlTableHost').getByText('Serviço Atrasado').waitFor();
  await page.locator('#controlSavePdfBtn').click();
  await page.waitForFunction(() => window.__savedPdf);
  const saved = await page.evaluate(() => window.__savedPdf);
  assert(/^Pagamentos Pendentes \d{2}-\d{2}-\d{4}\.pdf$/.test(saved.name), `Nome do PDF: ${saved.name}`);
  assert(
    saved.html.includes('Pagamentos pendentes · ') && saved.html.includes('Serviço Atrasado'),
    'HTML do PDF sem o mapa',
  );
  await page.evaluate(() => delete window.standDesktop);

  // Agenda mantém o cabeçalho de afixação.
  await page.locator('[data-ctrl-tab="agenda"]').click();
  await page.locator('#controlTableHost').getByText('Ana Montadora').first().waitFor();
  const popup2Promise = context.waitForEvent('page');
  await page.locator('#controlPrintBtn').click();
  const popup2 = await popup2Promise;
  await popup2.locator('.wall-head').waitFor();
  assert((await popup2.content()).includes('MAPA PARA AFIXAÇÃO'), 'Agenda sem cabeçalho de afixação');
  await popup2.close();
  assert(consoleErrors.length === 0, `Erros na consola: ${consoleErrors.join(' | ')}`);
});
