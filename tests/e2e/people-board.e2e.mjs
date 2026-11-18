// Quadro da equipa na ficha: as ações (passe, deslocação, alojamento, adicionar à equipa).
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { createFair, createWorker, assignToFair, isoInDays } from './helpers/fixtures.mjs';

let seq = 0;
const mk = (api, type, json) =>
  api.call(`/records/${type}`, {
    method: 'POST',
    json: { id: `${type}_pb_${Date.now().toString(36)}_${++seq}`, ...json },
  });

async function openBoard(api, open, setup) {
  const fair = await createFair(api);
  const ana = await createWorker(api, { name: 'Ana Simões' });
  const rui = await createWorker(api, { name: 'Rui Teste' });
  const pedro = await createWorker(api, { name: 'Pedro Fora' });
  const anaTeam = await assignToFair(api, fair.id, ana.id);
  await assignToFair(api, fair.id, rui.id);
  await setup?.({ fair, ana, rui, pedro });
  const { page, consoleErrors } = await open();
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, 'tudo');
  await page.locator('#fairSecTeam [data-people-row]').first().waitFor();
  return { fair, ana, rui, pedro, anaTeam, page, consoleErrors };
}

await e2e('Quadro: passe gravado no select', async ({ api, open }) => {
  const { fair, ana, page, consoleErrors } = await openBoard(api, open);
  const sel = page.locator(`#fairSecTeam tr[data-people-row="${ana.id}"] select[data-people-badge]`);
  await sel.selectOption('Emitido / Entregue');
  let rec;
  for (let i = 0; i < 50; i++) {
    rec = (await api.call(`/records/fair_team?fairId=${fair.id}`)).items.find((t) => t.workerId === ana.id);
    if (rec?.badgeStatus === 'Emitido / Entregue') break;
    await page.waitForTimeout(100);
  }
  assert(rec?.badgeStatus === 'Emitido / Entregue', `badgeStatus gravado: ${rec?.badgeStatus}`);
  const again = page.locator(`#fairSecTeam tr[data-people-row="${ana.id}"] select[data-people-badge]`);
  await page.waitForFunction(
    (id) =>
      document.querySelector(`#fairSecTeam tr[data-people-row="${id}"] select[data-people-badge]`)?.value ===
      'Emitido / Entregue',
    ana.id,
  );
  assert((await again.inputValue()) === 'Emitido / Entregue', 'O select perdeu o valor depois do redesenho');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Quadro: + volta abre a deslocação só com a pessoa', async ({ api, open }) => {
  const { ana, rui, page, consoleErrors } = await openBoard(api, open);
  await page.locator(`#fairSecTeam [data-people-leg="volta"][data-people-worker="${rui.id}"]`).click();
  const form = page.locator('#rtForm');
  await form.waitFor();
  assert(
    await form.locator(`tr[data-rt-worker="${rui.id}"] [data-rt-on]`).isChecked(),
    'Rui deveria estar marcado',
  );
  assert(
    !(await form.locator(`tr[data-rt-worker="${ana.id}"] [data-rt-on]`).isChecked()),
    'Ana deveria estar desmarcada',
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Quadro: juntar a um alojamento existente', async ({ api, open }) => {
  let stay;
  const { fair, rui, page, consoleErrors } = await openBoard(api, open, async ({ fair, ana }) => {
    stay = (
      await mk(api, 'accommodation', {
        fairId: fair.id,
        hotel: 'Ibis',
        workerIds: [ana.id],
        checkin: isoInDays(29),
        checkout: isoInDays(34),
        status: 'Em Cotação',
      })
    ).item;
  });
  const cell = page.locator(`#fairSecTeam tr[data-people-row="${rui.id}"]`);
  await cell.locator(`[data-people-stay="${rui.id}"]`).click();
  await cell.getByRole('menuitem', { name: /Juntar a Ibis/ }).click();
  let rec;
  for (let i = 0; i < 50; i++) {
    rec = (await api.call(`/records/accommodation?fairId=${fair.id}`)).items.find((a) => a.id === stay.id);
    if ((rec?.workerIds || []).includes(rui.id)) break;
    await page.waitForTimeout(100);
  }
  assert((rec?.workerIds || []).includes(rui.id), 'O Rui não ficou no alojamento');
  await cell.getByText('sem quarto').waitFor();
  const text = await cell.innerText();
  assert(/Ibis\s*·\s*sem quarto/.test(text), `Célula do hotel: "${text}"`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Quadro: Adicionar à equipa', async ({ api, open }) => {
  const { fair, pedro, page, consoleErrors } = await openBoard(api, open, async ({ fair, pedro }) => {
    await mk(api, 'travel', {
      fairId: fair.id,
      type: 'Voo',
      date: isoInDays(29),
      workerIds: [pedro.id],
      workerId: pedro.id,
    });
  });
  await page.locator(`#fairSecTeam [data-people-add="${pedro.id}"]`).click();
  await page.locator(`#fairSecTeam tr[data-people-row="${pedro.id}"]`).waitFor();
  const team = (await api.call(`/records/fair_team?fairId=${fair.id}`)).items;
  assert(
    team.some((t) => t.workerId === pedro.id),
    'O Pedro não ficou na equipa',
  );
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
