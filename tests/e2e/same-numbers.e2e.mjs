// O mesmo modelo "O que falta" em todo o lado: Hoje (command-center) e resumo semanal
// mostram o mesmo semáforo e as mesmas pendências que fairStatus calcula para a ficha.
import { e2e, assert, goPage, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';
import { createFair, createWorker, assignToFair, isoInDays } from './helpers/fixtures.mjs';
import { fairPeople } from '../../public/modules/people/fair-people.js';
import { fairStatus } from '../../public/modules/fair-status/index.js';
import { localDay } from '../../public/modules/fair-status/text.js';
import { derive } from '../../public/modules/fair-status/derive.js';
import { fairTransport } from '../../public/modules/transport/fair-transport.js';
import { legSummaryText } from '../../public/modules/transport/leg-text.js';

const today = localDay();
const relevant = (s) => s.pendencias.filter((p) => p.gravidade !== 'info');

await e2e('Mesmos números: Hoje e resumo semanal', async ({ api }) => {
  const { fairId } = await seedDemoFair(api);
  // Uma tarefa "Não aplicável" não pode contar como aberta em lado nenhum (revisão final v0.53).
  await api.call('/records/task', {
    method: 'POST',
    json: { fairId, title: 'Rigging', state: 'Não aplicável' },
  });
  const ws = await api.call(`/fairs/${fairId}/workspace`);
  for (const type of ['fair_attendance', 'fair_checklist', 'fair_closeout', 'fair_transport_doc']) {
    assert(Array.isArray(ws[type]), `O workspace da feira não traz ${type}`);
  }
  const status = fairStatus(ws, { today });

  const row = (await api.call('/operations/command-center')).fairs.find(
    (f) => String(f.fairId) === String(fairId),
  );
  assert(row?.status, 'A linha do Hoje não traz status');
  assert(row.status.semaforo.estado === status.semaforo.estado, `Semáforo: ${row.status.semaforo.estado}`);
  assert(row.status.pendencias === relevant(status).length, `Pendências: ${row.status.pendencias}`);
  assert(row.score === status.preparacao.pct, `Preparação no Hoje: ${row.score} ≠ ${status.preparacao.pct}`);
  // Contagens que o cartão do Hoje mostra: as do modelo (1 tarefa aberta, 2 bilhetes, Capa sem as N/A).
  assert(row.openPoints === 1, `Tarefas abertas no Hoje: ${row.openPoints}`);
  assert(row.pendingTravel === 2, `Bilhetes no Hoje: ${row.pendingTravel}`);
  const capaOpen = status.pendencias.filter(
    (p) => p.area === 'capa' && String(p.ref).startsWith('def:'),
  ).length;
  assert(row.capaTotal - row.capaDone === capaOpen, `Capa no Hoje: ${row.capaDone}/${row.capaTotal}`);

  const weekly = (await api.call('/automations/weekly-preview')).text;
  const block = weekly.slice(weekly.indexOf('Feira Demonstração Ação'));
  for (const p of relevant(status).slice(0, 6)) {
    assert(block.includes(p.texto), `Resumo semanal sem "${p.texto}":\n${block.slice(0, 600)}`);
  }
  if (relevant(status).length > 6) assert(/e mais \d+/.test(block), 'Resumo sem "e mais N"');
});

// v0.56 (Dinheiro): Comprometido e Saldo da feira iguais na ficha, no Dinheiro › Por feira e no modelo
// do "O que falta" (fairStatus/derive), com um custo fora das rubricas e uma fatura; o filtro de estado
// do Financeiro não mexe na linha "Por feira".
const FMT = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const norm = (s) =>
  String(s ?? '')
    .replace(/[\s  ]+/g, ' ')
    .trim();
const euro = (n) => norm(FMT.format(n));

await e2e('Mesmos números: ficha, Financeiro e fairStatus', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const post = (type, json) => api.call(`/records/${type}`, { method: 'POST', json: { fairId, ...json } });
  await post('cost', { category: 'Outros', costStage: 'Gasto', amount: 120, description: 'Seguro' });
  await post('budget', { category: 'Camiões', amount: 4000, description: 'Camiões' });
  const truckCost = (await api.call(`/records/cost?fairId=${fairId}`)).items.find(
    (c) => c.category === 'Camiões',
  );
  await post('invoice', { costId: truckCost.id, number: 'FT 1', amount: 1000, status: 'Recebida' });

  const ws = await api.call(`/fairs/${fairId}/workspace`);
  const T = derive(ws, { today }).money.totais;
  assert(T.comprometido === 2650 + 120, `Comprometido no fairStatus: ${T.comprometido}`);
  assert(T.faturado === 1000, `Faturado no fairStatus: ${T.faturado}`);

  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await showFairTab(page, 'tudo');
  const sec = page.locator('#fairSecFinance');
  await sec.waitFor();
  const ficha = {};
  for (const k of ['comprometido', 'saldo'])
    ficha[k] = norm(await sec.locator(`[data-money-total="${k}"]`).innerText());
  assert(ficha.comprometido === euro(T.comprometido), `Ficha comprometido: ${ficha.comprometido}`);
  assert(ficha.saldo === euro(T.saldo), `Ficha saldo: ${ficha.saldo}`);

  await goPage(page, 'money');
  await page.locator('[data-money-tab="fairs"]').click();
  const readRow = async () => {
    const tr = page.locator(`#finFairsOverview [data-fin-fair-row="${fairId}"]`);
    await tr.waitFor();
    return {
      comprometido: euro(Number(await tr.getAttribute('data-fin-committed'))),
      saldo: norm(await tr.locator('[data-fin-saldo]').innerText()),
      faturado: norm(await tr.locator('[data-fin-invoiced]').innerText()),
    };
  };
  const row = await readRow();
  assert(
    row.comprometido === ficha.comprometido,
    `Por feira comprometido: ${row.comprometido} ≠ ${ficha.comprometido}`,
  );
  assert(row.saldo === ficha.saldo, `Por feira saldo: ${row.saldo} ≠ ${ficha.saldo}`);
  assert(row.faturado === euro(1000), `Por feira faturado: ${row.faturado}`);

  // Filtro de estado "Gasto" ativo: a linha da feira fica igual.
  await page.locator('#finStage').selectOption('Gasto');
  await page.locator('[data-money-tab="fairs"]').click();
  const filtered = await readRow();
  assert(JSON.stringify(filtered) === JSON.stringify(row), `Com filtro Gasto: ${JSON.stringify(filtered)}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

// v0.57 (Pessoas): o resumo do Quadro da equipa, o modelo de pessoas e as pendências do "O que falta"
// dão os mesmos números (passes por emitir, sem alojamento, bilhetes por confirmar).
await e2e('Mesmos números: Quadro da equipa, fairPeople e fairStatus', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  // Uma pessoa sem alojamento, para o número não ser 0 dos dois lados por acaso.
  const extra = await createWorker(api, { name: 'Rui Sem Hotel' });
  await assignToFair(api, fairId, extra.id);
  const ws = await api.call(`/fairs/${fairId}/workspace`);
  const status = fairStatus(ws, { today });
  const totais = fairPeople(ws, { today }).totais;
  const count = (re) => {
    const m = status.pendencias.map((p) => String(p.texto).match(re)).find(Boolean);
    return m ? Number(m[1]) : 0;
  };
  const passes = count(/^(\d+) passes? por emitir/);
  const semAloj = count(/^(\d+) pessoas? sem alojamento/);
  const bilhetes = count(/^(\d+) bilhetes? por confirmar/);
  assert(passes > 0 && semAloj > 0 && bilhetes > 0, `Pendências sem dados: ${passes}/${semAloj}/${bilhetes}`);
  assert(totais.passesPorEmitir === passes, `fairPeople passes: ${totais.passesPorEmitir} ≠ ${passes}`);
  assert(totais.semAlojamento === semAloj, `fairPeople sem alojamento: ${totais.semAlojamento} ≠ ${semAloj}`);
  assert(
    totais.bilhetesPorConfirmar === bilhetes,
    `fairPeople bilhetes: ${totais.bilhetesPorConfirmar} ≠ ${bilhetes}`,
  );

  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await showFairTab(page, 'tudo');
  const summary = await page.locator('[data-people-summary]').innerText();
  const statusText = await page.locator('#fairStatusPanel').innerText();
  const num = (re) => Number(summary.match(re)?.[1] ?? 0);
  const statusNum = (re) => Number(statusText.match(re)?.[1] ?? 0);
  assert(
    statusNum(/(\d+) passes? por emitir/) === passes,
    `O que falta passes: "${statusText}" (esperado ${passes})`,
  );
  assert(
    num(/(\d+) sem alojamento/) === semAloj,
    `Resumo sem alojamento: "${summary}" (esperado ${semAloj})`,
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

// v0.58 (Transporte): o "Adjudicado" da rubrica Camiões no Apuramento de Custos e os "camiões sem
// matrícula" do "O que falta" dão os mesmos números que o modelo fairTransport, na feira de
// demonstração (adjudicação no camião) e numa feira com cotação adjudicada e um camião ligado.
async function checkTransportNumbers(api, open, fairId, expectedTotal) {
  const ws = await api.call(`/fairs/${fairId}/workspace`);
  const t = fairTransport(ws, { today });
  const total = (t.pernas.ida.adjudicacao?.valor ?? 0) + (t.pernas.volta.adjudicacao?.valor ?? 0);
  assert(total === expectedTotal, `Soma das adjudicações por perna: ${total} (esperado ${expectedTotal})`);
  const status = fairStatus(ws, { today });
  const m = status.pendencias
    .map((p) => String(p.texto).match(/^(\d+) cami(?:ão|ões) sem matrícula/))
    .find(Boolean);
  const semMatricula = m ? Number(m[1]) : 0;
  assert(t.totais.semMatricula > 0, 'Sem camiões sem matrícula: o teste não prova nada');
  assert(
    t.totais.semMatricula === semMatricula,
    `Sem matrícula: fairTransport ${t.totais.semMatricula} ≠ O que falta ${semMatricula}`,
  );

  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await showFairTab(page, 'tudo');
  const sec = page.locator('#fairSecFinance');
  await sec.waitFor();
  const cell = sec.locator('[data-rubric-cost="Camiões"]');
  await cell.waitFor();
  const ui = Number(await cell.inputValue());
  assert(ui === total, `Camiões no Apuramento de Custos: ${ui} ≠ ${total}`);
  const panelText = await page.locator('#fairStatusPanel').innerText();
  assert(
    new RegExp(`${semMatricula} cami(?:ão|ões) sem matrícula`).test(panelText),
    `Painel "O que falta" sem "${semMatricula} sem matrícula":
${panelText.slice(0, 500)}`,
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
}

await e2e('Mesmos números: Camiões (demonstração), fairTransport e O que falta', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  await checkTransportNumbers(api, open, fairId, 2650);
});

await e2e('Mesmos números: cotação adjudicada com camião ligado', async ({ api, open }) => {
  const fair = await createFair(api, { name: 'Feira Cotação Adjudicada', buildStart: isoInDays(27) });
  const post = (type, json) =>
    api.call(`/records/${type}`, { method: 'POST', json: { fairId: fair.id, ...json } });
  const quote = await post('fair_transport_doc', {
    docType: 'freight_quote',
    carrier: 'Transportes Ribeirão',
    vehicleType: '1 FTL (13.6 LDM)',
    exportPrice: 1000,
    importPrice: 750,
    priceBase: 1750,
    status: 'Adjudicada',
  });
  await post('cost', {
    category: 'Camiões',
    costStage: 'Adjudicado',
    amount: 1750,
    description: 'Frete Transportes Ribeirão',
    linkedEntityType: 'freight_quote',
    linkedEntityId: String(quote.id),
  });
  await post('truck', {
    company: 'Transportes Ribeirão',
    quoteId: quote.id,
    date: isoInDays(26),
    status: 'Previsto',
  });
  await checkTransportNumbers(api, open, fair.id, 1750);
});

// v0.59 (Navegação): a página Dinheiro e os blocos "Por feira" das Viagens e dos Transportes dão os mesmos
// números que a ficha e o "O que falta" (uma só feira com dados: os KPIs são os da ficha).
await e2e('Mesmos números: Dinheiro, Viagens e Transportes = ficha', async ({ api, open }) => {
  const { fairId } = await seedDemoFair(api);
  const post = (type, json) => api.call(`/records/${type}`, { method: 'POST', json: { fairId, ...json } });
  const cost = (await post('cost', { category: 'Outros', costStage: 'Gasto', amount: 300 })).item;
  await post('invoice', { costId: cost.id, number: 'FT 9', amount: 300, status: 'Paga' });
  await post('budget', { category: 'Camiões', amount: 4000 });
  const ws = await api.call(`/fairs/${fairId}/workspace`);
  const T = derive(ws, { today }).money.totais;
  assert(T.pago === 300 && T.faturado === 300, `Modelo sem fatura paga: ${T.faturado}/${T.pago}`);

  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fairId}"]`).click();
  await showFairTab(page, 'tudo');
  const sec = page.locator('#fairSecFinance');
  await sec.waitFor();
  const ficha = {};
  for (const k of ['orcamentado', 'comprometido', 'faturado', 'porPagar', 'saldo'])
    ficha[k] = norm(await sec.locator(`[data-money-total="${k}"]`).innerText());

  // Dinheiro › Por feira: a linha da feira = Comprometido, Faturado e Pago da ficha.
  await goPage(page, 'money');
  await page.locator('[data-money-tab="fairs"]').click();
  const tr = page.locator(`#finFairsOverview [data-fin-fair-row="${fairId}"]`);
  await tr.waitFor();
  assert(
    euro(Number(await tr.getAttribute('data-fin-committed'))) === ficha.comprometido,
    'Por feira: comprometido',
  );
  assert(norm(await tr.locator('[data-fin-invoiced]').innerText()) === ficha.faturado, 'Por feira: faturado');
  assert(norm(await tr.locator('[data-fin-paid]').innerText()) === euro(T.pago), 'Por feira: pago');
  // Com uma só feira com dados, os KPIs são os da ficha.
  const kpi = async (id) => norm(await page.locator(`#${id}`).innerText());
  for (const [id, k] of [
    ['moneyKpiBudget', 'orcamentado'],
    ['moneyKpiCommitted', 'comprometido'],
    ['moneyKpiInvoiced', 'faturado'],
    ['moneyKpiDue', 'porPagar'],
    ['moneyKpiBalance', 'saldo'],
  ])
    assert((await kpi(id)) === ficha[k], `KPI ${id}: ${await kpi(id)} ≠ ficha ${ficha[k]}`);
  assert((await kpi('moneyKpiPaid')) === euro(T.pago), `KPI Pago: ${await kpi('moneyKpiPaid')}`);

  // Viagens: "sem volta" do cabeçalho do grupo = a pendência "sem voo de volta" do "O que falta".
  const m = fairStatus(ws, { today })
    .pendencias.map((p) => String(p.texto).match(/^(\d+) pessoas? sem voo de volta/))
    .find(Boolean);
  const semVolta = m ? Number(m[1]) : 0;
  assert(semVolta > 0, 'Sem pendência "sem voo de volta": o teste não prova nada');
  await goPage(page, 'travel');
  const badge = page.locator(`[data-travel-group="${fairId}"] .fair-group-badge`, { hasText: 'sem volta' });
  await badge.waitFor();
  const cellText = await badge.innerText();
  assert(norm(cellText) === `${semVolta} sem volta`, `Sem volta no grupo: "${norm(cellText)}" ≠ ${semVolta}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Mesmos números: texto da Ida nos Transportes = ficha', async ({ api, open }) => {
  const fair = await createFair(api, { name: 'Feira Ida Adjudicada', buildStart: isoInDays(27) });
  await api.call('/records/fair_transport_doc', {
    method: 'POST',
    json: {
      fairId: fair.id,
      docType: 'freight_quote',
      carrier: 'Transportes Ribeirão',
      exportPrice: 1750,
      importPrice: 0,
      priceBase: 1750,
      status: 'Adjudicada',
      route: 'Riva (Exportação e Importação)',
    },
  });
  const ws = await api.call(`/fairs/${fair.id}/workspace`);
  const ida = norm(legSummaryText(fairTransport(ws, { today }).pernas.ida, { euro }));
  assert(ida.startsWith('✓ Transportes Ribeirão'), `Texto da ida no modelo: ${ida}`);
  const { page, consoleErrors } = await open();
  await goPage(page, 'fleet');
  const cell = page.locator(`[data-fleet-group="${fair.id}"] [data-col="ida"]`);
  await cell.waitFor();
  const text = norm(await cell.innerText());
  assert(text.startsWith(ida), `Ida no bloco: "${text}" ≠ "${ida}"`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
