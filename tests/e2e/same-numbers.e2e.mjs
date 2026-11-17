// O mesmo modelo "O que falta" em todo o lado: Hoje (command-center) e resumo semanal
// mostram o mesmo semáforo e as mesmas pendências que fairStatus calcula para a ficha.
import { e2e, assert, goPage, showFairTab } from './helpers/session.mjs';
import { seedDemoFair } from './helpers/demo-fair.mjs';
import { fairStatus } from '../../public/modules/fair-status/index.js';
import { localDay } from '../../public/modules/fair-status/text.js';
import { derive } from '../../public/modules/fair-status/derive.js';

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

// v0.56 (Dinheiro): Comprometido e Saldo da feira iguais na ficha, no Financeiro › Por feira e no modelo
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

  await goPage(page, 'finance');
  await page.locator('[data-fin-tab="fairs"]').click();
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
  await page.locator('[data-fin-tab="fairs"]').click();
  const filtered = await readRow();
  assert(JSON.stringify(filtered) === JSON.stringify(row), `Com filtro Gasto: ${JSON.stringify(filtered)}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
