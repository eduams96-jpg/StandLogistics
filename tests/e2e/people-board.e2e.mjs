// Quadro da equipa na ficha: as ações (passe, deslocação, alojamento, adicionar à equipa).
import { e2e, goPage, assert, showFairTab } from './helpers/session.mjs';
import { createFair, createWorker, assignToFair, isoInDays } from './helpers/fixtures.mjs';

let seq = 0;
const mk = (api, type, json) =>
  api.call(`/records/${type}`, {
    method: 'POST',
    json: { id: `${type}_pb_${Date.now().toString(36)}_${++seq}`, ...json },
  });

async function openBoard(api, open, setup, { tab = 'tudo', ...view } = {}) {
  const fair = await createFair(api);
  const ana = await createWorker(api, { name: 'Ana Simões' });
  const rui = await createWorker(api, { name: 'Rui Teste' });
  const pedro = await createWorker(api, { name: 'Pedro Fora' });
  const anaTeam = await assignToFair(api, fair.id, ana.id);
  await assignToFair(api, fair.id, rui.id);
  await setup?.({ fair, ana, rui, pedro });
  const { page, consoleErrors } = await open(view);
  await goPage(page, 'fairs');
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await showFairTab(page, tab);
  if (tab === 'tudo' || tab === 'preparar') {
    await page.locator('#fairSecTeam [data-people-row]').first().waitFor();
  } else {
    await page.locator('.fair-page').waitFor();
  }
  return { fair, ana, rui, pedro, anaTeam, page, consoleErrors };
}

await e2e('Quadro: passe gravado no cartão de Credenciação', async ({ api, open }) => {
  const { fair, ana, anaTeam, page, consoleErrors } = await openBoard(api, open);
  const sel = page.locator(
    `#fairSecCredentials tr[data-cred-card-team="${anaTeam.id}"] select.cred-team-status`,
  );
  await sel.selectOption('Emitido / Entregue');
  await page.locator('#fairCredSaveBtn').click();
  let rec;
  for (let i = 0; i < 50; i++) {
    rec = (await api.call(`/records/fair_team?fairId=${fair.id}`)).items.find((t) => t.workerId === ana.id);
    if (rec?.badgeStatus === 'Emitido / Entregue') break;
    await page.waitForTimeout(100);
  }
  assert(rec?.badgeStatus === 'Emitido / Entregue', `badgeStatus gravado: ${rec?.badgeStatus}`);
  const again = page.locator(
    `#fairSecCredentials tr[data-cred-card-team="${anaTeam.id}"] select.cred-team-status`,
  );
  assert((await again.inputValue()) === 'Emitido / Entregue', 'O select perdeu o valor depois do redesenho');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Quadro: + volta abre a deslocação só com a pessoa', async ({ api, open }) => {
  const { ana, rui, page, consoleErrors } = await openBoard(api, open);
  await page.locator(`#fairSecTeam [data-people-leg="volta"][data-people-worker="${rui.id}"]`).click();
  const form = page.locator('#rtForm');
  await form.waitFor();
  // v0.93: abre um cartão de volta novo só com essa pessoa marcada.
  const card = form.locator('.fc-card[data-fc-leg="ret"]').last();
  await card.waitFor();
  assert(await card.locator(`[data-fc-on="${rui.id}"]`).isChecked(), 'Rui deveria estar marcado');
  assert(!(await card.locator(`[data-fc-on="${ana.id}"]`).isChecked()), 'Ana deveria estar desmarcada');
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

await e2e('Quadro: uma linha por pessoa a 1366 e a 1024 px, sem scroll horizontal', async ({ api, open }) => {
  for (const [width, height] of [
    [1366, 768],
    [1024, 768],
  ]) {
    const { page, consoleErrors } = await openBoard(api, open, undefined, { width, height });
    const rows = await page.locator('#fairSecTeam tr[data-people-row]').count();
    assert(rows === 2, `${width}px: ${rows} linhas em vez de 2`);
    const tall = await page.evaluate(() =>
      [...document.querySelectorAll('#fairSecTeam tr[data-people-row]')].some(
        (r) => r.getBoundingClientRect().height > 90,
      ),
    );
    assert(!tall, `${width}px: há uma linha do quadro com mais de 90 px (a quebrar em várias linhas)`);
    const sw = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      inner: window.innerWidth,
    }));
    assert(sw.scroll <= sw.inner, `${width}px: scroll horizontal ${sw.scroll} > ${sw.inner}`);
    assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
  }
});

await e2e('Quadro: passe no separador Preparar atualiza "O que falta" sem saltar', async ({ api, open }) => {
  const { ana, page, consoleErrors } = await openBoard(api, open, undefined, { tab: 'preparar' });
  const panel = page.locator('#fairStatusPanel');
  const passes = async () => {
    const m = (await panel.textContent()).match(/(\d+) passes? por emitir/);
    return m ? Number(m[1]) : 0;
  };
  assert((await passes()) === 2, `Antes: ${await passes()} passes por emitir`);
  await page.locator('#fairSecCredentials').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 120));
  const before = await page.evaluate(() => window.scrollY);
  assert(before > 0, 'A página não tem scroll para testar');
  await page
    .locator('#fairSecCredentials tr[data-cred-card-team] select.cred-team-status')
    .first()
    .selectOption('Emitido / Entregue');
  await page.locator('#fairCredSaveBtn').click();
  await page.waitForFunction(
    () => !/2 passes por emitir/.test(document.getElementById('fairStatusPanel')?.textContent || ''),
  );
  assert((await passes()) === 1, `Depois: ${await passes()} passes por emitir`);
  const tab = await page.locator('.fair-page').getAttribute('data-tab');
  assert(tab === 'preparar', `Separador depois de mudar o passe: ${tab}`);
  const after = await page.evaluate(() => window.scrollY);
  assert(after > 0, `window.scrollY voltou a ${after}`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Quadro: separador Montar esconde Equipa', async ({ api, open }) => {
  const { page, consoleErrors } = await openBoard(api, open, undefined, { tab: 'montar' });
  assert(!(await page.locator('#fairSecTeam').isVisible()), '#fairSecTeam devia estar escondido em Montar');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e('Quadro: menu do alojamento aguenta outra linha e fecha com Escape', async ({ api, open }) => {
  const { ana, rui, page, consoleErrors } = await openBoard(api, open, async ({ fair, ana }) => {
    await mk(api, 'accommodation', {
      fairId: fair.id,
      hotel: 'Ibis',
      workerIds: [],
      checkin: isoInDays(29),
      checkout: isoInDays(34),
      status: 'Em Cotação',
    });
  });
  const menu = page.locator('#fairSecTeam .people-menu');
  await page.locator(`[data-people-stay="${ana.id}"]`).click();
  await menu.waitFor();
  await page.locator(`[data-people-stay="${rui.id}"]`).click();
  await page.waitForTimeout(300);
  assert((await menu.count()) === 1, `Menus abertos: ${await menu.count()}`);
  const inRui = await page.locator(`tr[data-people-row="${rui.id}"] .people-menu`).count();
  assert(inRui === 1, 'O menu da segunda linha fechou-se logo');
  await page.keyboard.press('Escape');
  assert((await menu.count()) === 0, 'Escape não fechou o menu');
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});

await e2e(
  'Quadro: "sem quarto" leva à grelha do alojamento por baixo do topo fixo',
  async ({ api, open }) => {
    let stay;
    const { page, consoleErrors } = await openBoard(api, open, async ({ fair, ana }) => {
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
    await page.locator(`#fairSecTeam [data-people-room="${stay.id}"]`).click();
    const sel = `#fairRoomingGrids [data-rg-stay="${stay.id}"]`;
    let last = -1;
    for (let stable = 0, i = 0; stable < 3 && i < 30; i++) {
      await page.waitForTimeout(200);
      const y = await page.evaluate(() => window.scrollY);
      stable = y === last ? stable + 1 : 0;
      last = y;
    }
    const box = await page.evaluate((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      const tabs = document.querySelector('.fair-tabs').getBoundingClientRect();
      return { grid: r.top, tabs: tabs.bottom, viewport: window.innerHeight };
    }, sel);
    assert(
      box.grid >= box.tabs - 1 && box.grid < box.viewport,
      `Grelha de quartos fora do ecrã ou sob o topo fixo: ${JSON.stringify(box)}`,
    );
    assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
  },
);

await e2e('Ficha: o plano de cobertura calcula-se uma só vez por desenho', async ({ api, open }) => {
  const fair = await createFair(api);
  const ana = await createWorker(api, { name: 'Ana Simões' });
  await assignToFair(api, fair.id, ana.id);
  const { page, context, consoleErrors } = await open();
  // O plano lê `fair.staffingNeeds` uma vez de cada vez que é calculado: conta as leituras.
  await context.addInitScript(() => {
    window.__planReads = 0;
    Object.defineProperty(Object.prototype, 'staffingNeeds', {
      configurable: true,
      get() {
        window.__planReads += 1;
        return undefined;
      },
      set(v) {
        Object.defineProperty(this, 'staffingNeeds', {
          value: v,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      },
    });
  });
  await page.reload();
  await page.locator('#nav').waitFor();
  await goPage(page, 'fairs');
  await page.evaluate(() => (window.__planReads = 0));
  await page.locator(`#view [data-open-fair="${fair.id}"]`).click();
  await page.locator('#fairSecTeam [data-people-row]').first().waitFor();
  await page.waitForLoadState('networkidle');
  const reads = await page.evaluate(() => window.__planReads);
  assert(reads === 1, `O plano de cobertura foi calculado ${reads} vezes ao desenhar a ficha`);
  assert(consoleErrors.length === 0, `Erros de consola: ${consoleErrors.join(' | ')}`);
});
