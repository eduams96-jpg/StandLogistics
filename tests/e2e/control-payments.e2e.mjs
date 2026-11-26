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
  await popup.close();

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
