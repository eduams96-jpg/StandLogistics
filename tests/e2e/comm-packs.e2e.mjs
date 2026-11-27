// v0.93 (2C): Comunicação › «Pacotes por pessoa» — cada pessoa recebe a sua documentação (PDF + WhatsApp/e-mail)
// e, ao carregar um anexo num voo/hotel/feira, a app pergunta o «Tipo» e a «Pessoa».
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { createFair, createWorker, assignToFair, isoInDays } from './helpers/fixtures.mjs';

// PNG 1×1 válido.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
async function onePagePdf(text) {
  const doc = await PDFDocument.create();
  doc.addPage([300, 200]).drawText(text, { x: 20, y: 100, size: 14 });
  return Buffer.from(await doc.save());
}

async function upload(server, api, bytes, meta) {
  const q = new URLSearchParams(meta);
  const r = await fetch(`${server.apiUrl}/attachments/raw?${q}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${api.token}`, 'Content-Type': meta.mimeType },
    body: bytes,
  });
  assert(r.ok, `upload ${meta.fileName}: ${r.status} ${await r.text()}`);
}

async function setup(server, api) {
  const fair = await createFair(api, {
    name: 'Feira Pacotes',
    buildStart: isoInDays(28),
    eventStart: isoInDays(30),
    eventEnd: isoInDays(33),
  });
  const ana = await createWorker(api, { name: 'Ana Simões', phone: '912 345 678', email: 'ana@exemplo.pt' });
  const bruno = await createWorker(api, { name: 'Bruno Lopes', phone: '', email: '' });
  for (const w of [ana, bruno]) await assignToFair(api, fair.id, w.id);
  const ids = [ana.id, bruno.id];
  const travel = (
    await api.call('/records/travel', {
      method: 'POST',
      json: {
        fairId: fair.id,
        type: 'Voo Ida',
        date: isoInDays(27),
        flightNumber: 'TP432',
        origin: 'Porto',
        destination: 'Paris Orly',
        workerIds: ids,
      },
    })
  ).item;
  const stay = (
    await api.call('/records/accommodation', {
      method: 'POST',
      json: {
        fairId: fair.id,
        hotel: 'Hotel Lumière',
        checkin: isoInDays(27),
        checkout: isoInDays(34),
        workerIds: ids,
      },
    })
  ).item;
  await upload(server, api, await onePagePdf('Embarque TP432'), {
    entityType: 'travel',
    entityId: travel.id,
    fairId: fair.id,
    category: 'Cartão de embarque',
    fileName: 'embarque.pdf',
    mimeType: 'application/pdf',
  });
  await upload(server, api, PNG, {
    entityType: 'accommodation',
    entityId: stay.id,
    fairId: fair.id,
    category: 'Voucher hotel',
    fileName: 'voucher.png',
    mimeType: 'image/png',
  });
  return { fair, ana, bruno, travel, stay };
}

const row = (page, w) => page.locator(`#cpPeople [data-cp-person="${w.id}"]`);
const chips = async (r, cls) =>
  (await r.locator(`.cpk-chip.${cls}`).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());

await e2e('Pacotes por pessoa: chips, filtro, Preparar e Histórico', async ({ server, api, open }) => {
  const { fair, ana, bruno } = await setup(server, api);
  const { page, consoleErrors } = await open();
  await goPage(page, 'communications');
  const tabs = page.locator('#view [role="tablist"] [role="tab"]');
  const names = (await tabs.allInnerTexts()).map((t) => t.trim());
  assert(
    JSON.stringify(names) === JSON.stringify(['Pacotes por pessoa', 'Mensagem livre']),
    `Separadores: ${JSON.stringify(names)}`,
  );
  // A «Mensagem livre» continua lá.
  await page.getByRole('tab', { name: 'Mensagem livre' }).click();
  await page.locator('#commBody').waitFor({ state: 'visible' });
  await page.getByRole('tab', { name: 'Pacotes por pessoa' }).click();
  await page.locator('#cpFair').selectOption(fair.id);
  await row(page, bruno).waitFor();
  assert((await page.locator('#cpPeople [data-cp-person]').count()) === 2, 'Deviam ser 2 pessoas');

  const kinds = (await page.locator('#cpKinds label').allInnerTexts()).map((t) => t.trim());
  assert(
    JSON.stringify(kinds) ===
      JSON.stringify([
        'Cartão de embarque',
        'Voucher hotel',
        'Passe de feira',
        'Info da feira',
        'Planta do stand',
        'Outros',
      ]),
    `Incluir para todos: ${JSON.stringify(kinds)}`,
  );
  for (const w of [ana, bruno]) {
    const r = row(page, w);
    const found = (await chips(r, 'found')).join(' | ');
    for (const k of ['Cartão de embarque', 'Voucher hotel', 'Info da feira'])
      assert(found.includes(k), `${w.name}: sem chip verde «${k}» (${found})`);
    const missing = (await chips(r, 'missing')).join(' | ');
    assert(
      missing.includes('Passe de feira'),
      `${w.name}: «Passe de feira» devia estar em falta (${missing})`,
    );
    assert(!missing.includes('Cartão de embarque'), `${w.name}: embarque em falta (${missing})`);
  }

  // Desligar «Voucher hotel» para todos: sai das duas linhas (nem verde nem laranja).
  await page.locator('#cpKinds [data-cp-kind="voucher"]').uncheck();
  for (const w of [ana, bruno]) {
    const all = (await row(page, w).locator('.cpk-chip').allInnerTexts()).join(' | ');
    assert(!all.includes('Voucher'), `${w.name}: voucher continua (${all})`);
  }

  // Sem telefone / e-mail na ficha: botões desligados com o motivo.
  const bWa = row(page, bruno).locator('[data-cp-prepare]');
  assert(await bWa.isDisabled(), 'WhatsApp do Bruno devia estar desligado');
  assert(
    (await bWa.getAttribute('title')) === 'Sem telefone na ficha',
    `title: ${await bWa.getAttribute('title')}`,
  );
  const bMail = row(page, bruno).locator('[data-cp-email]');
  assert(await bMail.isDisabled(), 'E-mail do Bruno devia estar desligado');
  assert(
    (await bMail.getAttribute('title')) === 'Sem e-mail na ficha',
    `title: ${await bMail.getAttribute('title')}`,
  );

  // «Preparar» (fora do Desktop): descarrega o PDF e abre o wa.me com o texto.
  await page.evaluate(() => {
    window.__opened = [];
    window.open = (u) => {
      const w = { location: { href: u || '' }, closed: false, close: () => (w.closed = true) };
      window.__opened.push(w);
      return w;
    };
  });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    row(page, ana).locator('[data-cp-prepare]').click(),
  ]);
  assert(download.suggestedFilename() === 'Ana Simões.pdf', `PDF: ${download.suggestedFilename()}`);
  const file = await download.path();
  const pdf = await PDFDocument.load(fs.readFileSync(file));
  // Info da feira + cartão de embarque (o voucher foi desligado).
  assert(pdf.getPageCount() === 2, `Páginas do PDF: ${pdf.getPageCount()}`);
  let href = '';
  for (let i = 0; i < 50 && !href.startsWith('https://'); i++) {
    href = await page.evaluate(
      () => window.__opened.map((w) => w.location.href).find((h) => h.startsWith('https')) || '',
    );
    if (!href) await page.waitForTimeout(100);
  }
  assert(href.startsWith('https://wa.me/351912345678?text='), `WhatsApp: ${href}`);
  const text = decodeURIComponent(href.split('?text=')[1]);
  assert(/Olá Ana Simões/.test(text) && /Feira Pacotes/.test(text), `Texto: ${text}`);
  assert(/Segue em anexo: .*Info da feira.*Cartão de embarque/.test(text), `Texto sem a lista: ${text}`);
  assert(!/Voucher/.test(text), `Texto com o voucher desligado: ${text}`);

  // Histórico: uma entrada com os documentos.
  const hist = page.locator('#communicationHistory');
  await hist.getByText('Ana Simões').first().waitFor();
  assert(
    /Cartão de embarque/.test(await hist.innerText()),
    `Histórico sem os documentos: ${await hist.innerText()}`,
  );
  const logs = (await api.call('/records/communication_log')).items;
  assert(logs.length === 1, `Registos no Histórico: ${logs.length}`);
  assert(logs[0].channel === 'whatsapp', `Canal: ${logs[0].channel}`);
  assert(
    JSON.stringify(logs[0].docs) === JSON.stringify(['Info da feira', 'Cartão de embarque: embarque.pdf']),
    `docs: ${JSON.stringify(logs[0].docs)}`,
  );

  // Tirar um documento só de uma pessoa e voltar a pô-lo.
  const anaRow = row(page, ana);
  await anaRow.locator('.cpk-chip.found [data-cp-remove]').first().click();
  assert((await chips(anaRow, 'removed')).length === 1, 'Documento tirado devia aparecer como retirado');
  assert((await chips(row(page, bruno), 'removed')).length === 0, 'Tirar da Ana não mexe no Bruno');
  await anaRow.locator('.cpk-chip.removed [data-cp-add]').click();
  assert((await chips(anaRow, 'removed')).length === 0, 'Documento devia voltar');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Pacotes por pessoa: erros do servidor aparecem em português', async ({ server, api, open }) => {
  const { fair, ana } = await setup(server, api);
  const { page, consoleErrors } = await open();
  // SMTP «configurado» só para este ecrã (o servidor de teste não tem SMTP).
  await page.route('**/api/ui/workspace/communications**', async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    await route.fulfill({ response: res, json: { ...body, smtp: { configured: true } } });
  });
  let reply = { error: 'worker_not_found' };
  await page.route('**/api/comm/packs/*/*', (route) =>
    route.fulfill({ status: 400, contentType: 'application/json', json: { ok: false, ...reply } }),
  );
  await goPage(page, 'communications');
  await page.getByRole('tab', { name: 'Pacotes por pessoa' }).click();
  await page.locator('#cpFair').selectOption(fair.id);
  await row(page, ana).waitFor();
  const toast = page.locator('#toast');
  await row(page, ana).locator('[data-cp-email]').click();
  await toast.getByText('Esta pessoa já não existe na lista de pessoas.').waitFor();
  assert(!/worker_not_found/.test(await toast.innerText()), `Código em inglês: ${await toast.innerText()}`);
  reply = { error: 'Invalid login: 535 5.7.8 Authentication failed' };
  await row(page, ana).locator('[data-cp-email]').click();
  await toast
    .getByText('Não foi possível enviar o e-mail: Invalid login: 535 5.7.8 Authentication failed')
    .waitFor();
  // Os 400 forçados acima aparecem na consola do browser; qualquer outro erro conta.
  const other = consoleErrors.filter((m) => !/status of 400/.test(m));
  assert(other.length === 0, `Erros de consola: ${other.join(' | ')}`);
});

await e2e('Carregar anexo num voo pergunta Tipo e Pessoa', async ({ server, api, open }) => {
  const { fair, ana, travel } = await setup(server, api);
  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await page.locator(`[data-adj-attach="travel|${travel.id}"]`).click();
  const form = page.locator('#adjAttachForm');
  await form.waitFor();
  await form.getByText('Tipo', { exact: true }).waitFor();
  await form.getByText('Pessoa', { exact: true }).waitFor();
  const who = form.locator('#adjAttachWorker');
  const opts = (await who.locator('option').allInnerTexts()).map((t) => t.trim());
  assert(opts[0] === 'Todos neste voo', `Pessoa por omissão: ${JSON.stringify(opts)}`);
  assert(
    opts.includes('Ana Simões') && opts.includes('Bruno Lopes'),
    `Pessoas do voo: ${JSON.stringify(opts)}`,
  );
  assert((await who.inputValue()) === '', 'Por omissão: todos neste voo');
  const kind = form.locator('#adjAttachKind');
  assert((await kind.inputValue()) === 'Cartão de embarque', `Tipo por omissão: ${await kind.inputValue()}`);
  await who.selectOption(ana.id);
  await form.locator('#adjAttachFiles').setInputFiles({
    name: 'cartao-ana.pdf',
    mimeType: 'application/pdf',
    buffer: await onePagePdf('Ana'),
  });
  await form.getByRole('button', { name: 'Guardar anexo' }).click();
  await form.waitFor({ state: 'detached' });
  const atts = (await api.call(`/attachments?entityType=travel&entityId=${travel.id}`)).items;
  const att = atts.find((a) => a.file_name === 'cartao-ana.pdf');
  assert(att, `Anexo não gravado: ${JSON.stringify(atts.map((a) => a.file_name))}`);
  assert(att.worker_id === ana.id, `worker_id: ${att.worker_id}`);
  assert(att.category === 'Cartão de embarque', `category: ${att.category}`);

  // Documentos da feira: o mesmo «Tipo» e «Pessoa» (toda a equipa por omissão).
  await page.locator('#fairAddFile').first().click();
  const up = page.locator('#entityUpload');
  await up.waitFor();
  const kopts = (await up.locator('#efCat option').allInnerTexts()).map((t) => t.trim());
  assert(
    kopts.includes('Passe de feira') && kopts.includes('Planta do stand'),
    `Tipos: ${JSON.stringify(kopts)}`,
  );
  const wopts = (await up.locator('#efWorker option').allInnerTexts()).map((t) => t.trim());
  assert(wopts[0] === 'Toda a equipa' && wopts.includes('Ana Simões'), `Pessoas: ${JSON.stringify(wopts)}`);
  await up.locator('#efCat').selectOption({ label: 'Passe de feira' });
  await up.locator('#efWorker').selectOption(ana.id);
  await up.locator('#efFile').setInputFiles({ name: 'passe-ana.png', mimeType: 'image/png', buffer: PNG });
  await up.getByRole('button', { name: 'Guardar ficheiro' }).click();
  await up.waitFor({ state: 'detached' });
  const fatts = (await api.call(`/attachments?entityType=fair&entityId=${fair.id}`)).items;
  const pass = fatts.find((a) => a.file_name === 'passe-ana.png');
  assert(pass?.worker_id === ana.id && pass.category === 'Passe de feira', `Passe: ${JSON.stringify(pass)}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
